import { CONFIG as C } from "../config.ts";
import { habitsOf } from "./effects.ts";
import * as F from "./formulas.ts";
import { landYield, ledger, pollutionCut, seepInto, turnsToFlood } from "./rules.ts";
import type { GameState, HexKey, Site } from "./types.ts";

/** One future for one site, with its surroundings held as they are today and every flood a normal one. */
export interface Path {
  /** Turns from now until the site advances. */
  advanceIn: number;
  barAtAdvance: number;
  /** All turn counts are from now, or null if not within the horizon. */
  debtClear: number | null;
  firstArmy: number | null;
  nextGate: number | null;
  /** Goods produced over the output window, less the cost of trouble at 100%. */
  output: number;
  troubleCost: number;
  /** Over the City window. */
  culture: number;
  goldBill: number;
  bills: number[];
  cultures: number[];
  /** Grain its people eat each turn. */
  meals: number[];
  /** The site at the start of each turn, for showing the working. */
  bars: number[];
  debts: number[];
  outputs: number[];
  /** What the land adds: a second good from a vein, a stand of trees or a crossing. */
  sides: number[];
}
const HORIZON = 80;

export function advanced(x: Site): Site {
  return { ...x, tier: x.tier === "settlement" ? "community" : "city", debt: x.bar, bar: 0, trouble: 0, unpaid: false, buildings: [], defunded: false };
}

export function project(s: GameState, k: HexKey, advanceIn: number): Path {
  let x: Site = { ...s.sites[k] };
  const habits = habitsOf(s, x.owner), from = x.tier, cut = pollutionCut(s, k), seep = seepInto(s, k);
  const p: Path = { advanceIn, barAtAdvance: 0, debtClear: null, firstArmy: null, nextGate: null, output: 0, troubleCost: 0, culture: 0, goldBill: 0, bills: [], cultures: [], meals: [], bars: [], debts: [], outputs: [], sides: [] };
  for (let t = 0; t < HORIZON; t++) {
    if (t === advanceIn) { p.barAtAdvance = x.bar; x = advanced(x); }
    p.bars.push(x.bar); p.debts.push(x.debt); const out = F.siteOutput(x, cut, habits);
    p.outputs.push(out); p.sides.push(landYield(s, x, out).reduce((a, y) => a + y.amount, 0)); p.meals.push(F.appetite(x, habits));
    if (t < C.forecast.outputWindow) { p.output += F.siteOutput(x, cut, habits); p.troubleCost += F.troubleCost(x.trouble, F.bite(x, habits)); }
    if (t < C.forecast.cityWindow) {
      const bill = x.tier === "city" ? F.bill(x, habits) : 0, cul = F.cityCulture(x, cut, habits);
      p.goldBill += bill; p.culture += cul; p.bills.push(bill); p.cultures.push(cul);
    }
    const flood = x.type === "floodplain" && turnsToFlood(s.turn + t) === 0 ? C.flood.strengths[1] : 0;
    x = F.stepBars(x, { seep, flood, habits });
    if (x.tier !== from) {
      if (p.debtClear === null && x.debt <= 0) p.debtClear = t + 1;
      if (x.tier === "community") {
        if (p.firstArmy === null && x.bar >= C.unity.armyUnlock) p.firstArmy = t + 1;
        if (p.nextGate === null && x.bar >= C.advance.minimumBar) p.nextGate = t + 1;
      }
    }
  }
  return p;
}

/** "Advance now" (or as soon as the minimum bar allows) against "wait 5 more turns". */
export function compare(s: GameState, k: HexKey): { now: Path; wait: Path } | null {
  let x = s.sites[k];
  if (x.tier === "city") return null;
  const seep = seepInto(s, k), habits = habitsOf(s, x.owner);
  let first = 0;
  while (x.bar < C.advance.minimumBar && first < HORIZON / 2) {
    const flood = x.type === "floodplain" && turnsToFlood(s.turn + first) === 0 ? C.flood.strengths[1] : 0;
    x = F.stepBars(x, { seep, flood, habits });
    first++;
  }
  return { now: project(s, k, first), wait: project(s, k, first + C.forecast.wait) };
}

/** A standing City's own future bill and Culture. */
export function cityOutlook(s: GameState, k: HexKey, turns = C.forecast.cityWindow) {
  let x: Site = { ...s.sites[k] };
  const bills: number[] = [], cultures: number[] = [], cut = pollutionCut(s, k), habits = habitsOf(s, x.owner);
  for (let t = 0; t < turns; t++) {
    bills.push(x.wreck ? 0 : F.bill(x, habits)); cultures.push(F.cityCulture(x, cut, habits));
    x = F.stepBars(x, { seep: 0, flood: 0, habits });
  }
  return { bills, cultures, gold: bills.reduce((a, b) => a + b, 0), culture: cultures.reduce((a, b) => a + b, 0) };
}

/** Where a store is heading if the player changes nothing and trades nothing. Turns are turn numbers, or null if it doesn't happen. */
export interface Outlook {
  /** The first turn that costs more than it brings in. */
  behind: number | null;
  /** The first turn the store can't cover. */
  dry: number | null;
  turns: number[]; income: number[]; costs: number[]; stores: number[];
}
export function treasury(s: GameState, p: number, good: "gold" | "grain"): Outlook {
  const o: Outlook = { behind: null, dry: null, turns: [], income: [], costs: [], stores: [] };
  let now: GameState = { ...s, sites: { ...s.sites }, players: s.players.map((q) => ({ ...q })) };
  for (let turn = s.turn; turn <= C.match.turns; turn++) {
    const L = ledger(now, p), sum = (ls: { good: string; amount: number; label: string }[]) => ls.reduce((t, l) => t + (l.good === good && l.label !== "Spoiled in store" ? l.amount : 0), 0);
    const short = good === "gold" ? L.unpaidArmies.length > 0 || Object.values(L.cityPay).some((v) => v === "forced" || v === "unpaid") : L.hungry.length + L.unfedArmies.length > 0;
    const costs = good === "gold" && short ? o.costs[o.costs.length - 1] ?? sum(L.expenses) : sum(L.expenses), income = sum(L.income);
    o.turns.push(turn); o.income.push(income); o.costs.push(costs); o.stores.push(now.players[p].goods[good]);
    if (o.behind === null && (costs > income + 1e-9 || short)) o.behind = turn;
    if (short) { o.dry = turn; break; }
    const flood = turnsToFlood(turn) === 0 ? C.flood.strengths[1] : 0;
    const sites: GameState["sites"] = {};
    for (const [k, x] of Object.entries(now.sites)) sites[k] = x.owner < 0 ? x : F.stepBars(x, { seep: seepInto(now, k), flood: x.type === "floodplain" ? flood : 0, habits: habitsOf(now, x.owner) });
    now = { ...now, turn: turn + 1, sites, players: now.players.map((q) => (q.id === p ? { ...q, goods: { ...L.after } } : q)) };
  }
  // Falling behind only counts if it is still so at the end: one bad turn that mends itself isn't a warning.
  if (o.dry === null && o.behind !== null) { let i = o.turns.length; while (i > 0 && o.costs[i - 1] > o.income[i - 1] + 1e-9) i--; o.behind = i < o.turns.length ? o.turns[i] : null; }
  return o;
}
