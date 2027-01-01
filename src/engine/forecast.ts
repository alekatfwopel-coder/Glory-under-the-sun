import { CONFIG as C } from "../config.ts";
import { habitsOf } from "./effects.ts";
import * as F from "./formulas.ts";
import { advanced, work } from "./build.ts";
import { clearing, gives, landYield, ledger, liftOf, pollutionCut, seepInto, spread, turnsToFlood } from "./rules.ts";
import type { GameState, Good, HexKey, Site } from "./types.ts";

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
  /** What the land, its buildings and its past add each turn, good by good. */
  sides: Record<Good, number>[];
}
const HORIZON = 80;

export function project(s: GameState, k: HexKey, advanceIn: number): Path {
  let x: Site = { ...s.sites[k] };
  const habits = habitsOf(s, x.owner), from = x.tier, cut = pollutionCut(s, k), seep = seepInto(s, k), lift = liftOf(s, x), quick = clearing(s, { ...x, tier: "community", debt: 1 }), passed = spread(s, x).share;
  const p: Path = { advanceIn, barAtAdvance: 0, debtClear: null, firstArmy: null, nextGate: null, output: 0, troubleCost: 0, culture: 0, goldBill: 0, bills: [], cultures: [], meals: [], bars: [], debts: [], outputs: [], sides: [] };
  for (let t = 0; t < HORIZON; t++) {
    if (t === advanceIn) { p.barAtAdvance = x.bar; x = advanced(x); x.debt *= 1 - passed; }
    p.bars.push(x.bar); p.debts.push(x.debt); const out = F.siteOutput(x, cut, habits);
    p.outputs.push(out); p.meals.push(F.appetite(x, habits));
    const more = gives(s, x, s.turn + t), side: Record<Good, number> = { grain: 0, materials: 0, gold: 0 };
    for (const y of [...landYield(s, x, out), ...more]) if (y.good === "grain" || y.good === "materials" || y.good === "gold") side[y.good] += y.amount;
    p.sides.push(side);
    if (t < C.forecast.outputWindow) { p.output += F.siteOutput(x, cut, habits); p.troubleCost += F.troubleCost(x.trouble, F.bite(x, habits)); }
    if (t < C.forecast.cityWindow) {
      const bill = x.tier === "city" ? F.bill(x, habits) : 0, cul = F.cityCulture(x, cut, habits) + F.kinCulture(x, habits) + more.reduce((a, y) => a + (y.good === "culture" ? y.amount : 0), 0);
      p.goldBill += bill; p.culture += cul; p.bills.push(bill); p.cultures.push(cul);
    }
    const flood = x.type === "floodplain" && turnsToFlood(s.turn + t) === 0 ? C.flood.strengths[1] : 0;
    x = work(F.stepBars(x, { seep, flood, habits, lift, quick }), (x.works ?? []).map((w) => w.id)).site;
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

/** "Advance now" (or as soon as it is allowed) against "wait 5 more turns". */
export function compare(s: GameState, k: HexKey): { now: Path; wait: Path } | null {
  let x = s.sites[k];
  if (x.tier === "city") return null;
  const seep = seepInto(s, k), habits = habitsOf(s, x.owner);
  let first = 0;
  while ((x.bar < C.advance.minimumBar || s.turn + first < (x.rooted ?? 0)) && first < HORIZON / 2) {
    const flood = x.type === "floodplain" && turnsToFlood(s.turn + first) === 0 ? C.flood.strengths[1] : 0;
    x = F.stepBars(x, { seep, flood, habits, lift: liftOf(s, x), quick: clearing(s, x) });
    first++;
  }
  return { now: project(s, k, first), wait: project(s, k, first + C.forecast.wait) };
}

/** A standing City's own future bill and Culture. */
export function cityOutlook(s: GameState, k: HexKey, turns = C.forecast.cityWindow) {
  let x: Site = { ...s.sites[k] };
  const bills: number[] = [], cultures: number[] = [], cut = pollutionCut(s, k), habits = habitsOf(s, x.owner);
  for (let t = 0; t < turns; t++) {
    bills.push(x.wreck ? 0 : F.bill(x, habits)); cultures.push(F.cityCulture(x, cut, habits) + gives(s, x, s.turn + t).reduce((a, y) => a + (y.good === "culture" ? y.amount : 0), 0));
    x = work(F.stepBars(x, { seep: 0, flood: 0, habits }), (x.works ?? []).map((w) => w.id)).site;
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
    for (const [k, x] of Object.entries(now.sites)) sites[k] = x.owner < 0 ? x : work(F.stepBars(x, { seep: seepInto(now, k), flood: x.type === "floodplain" ? flood : 0, habits: habitsOf(now, x.owner), lift: liftOf(now, x), quick: clearing(now, x) }), L.building[k] ?? []).site;
    for (const k of L.repaid) if (sites[k].loan) sites[k] = { ...sites[k], loan: { ...sites[k].loan!, left: sites[k].loan!.left - 1 } };
    now = { ...now, turn: turn + 1, sites, players: now.players.map((q) => (q.id === p ? { ...q, goods: { ...L.after } } : q)) };
  }
  // Falling behind only counts if it is still so at the end: one bad turn that mends itself isn't a warning.
  if (o.dry === null && o.behind !== null) { let i = o.turns.length; while (i > 0 && o.costs[i - 1] > o.income[i - 1] + 1e-9) i--; o.behind = i < o.turns.length ? o.turns[i] : null; }
  return o;
}
