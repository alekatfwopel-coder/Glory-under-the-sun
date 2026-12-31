import { CONFIG as C } from "../config.ts";
import * as F from "./formulas.ts";
import { pollutionCut, seepInto, turnsToFlood } from "./rules.ts";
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
  /** The site at the start of each turn, for showing the working. */
  bars: number[];
  debts: number[];
  outputs: number[];
}
const HORIZON = 80;

export function advanced(x: Site): Site {
  return { ...x, tier: x.tier === "settlement" ? "community" : "city", debt: x.bar, bar: 0, trouble: 0, unpaid: false, buildings: [], defunded: false };
}

export function project(s: GameState, k: HexKey, advanceIn: number): Path {
  let x: Site = { ...s.sites[k] };
  const from = x.tier, cut = pollutionCut(s, k), seep = seepInto(s, k);
  const p: Path = { advanceIn, barAtAdvance: 0, debtClear: null, firstArmy: null, nextGate: null, output: 0, troubleCost: 0, culture: 0, goldBill: 0, bills: [], cultures: [], bars: [], debts: [], outputs: [] };
  for (let t = 0; t < HORIZON; t++) {
    if (t === advanceIn) { p.barAtAdvance = x.bar; x = advanced(x); }
    p.bars.push(x.bar); p.debts.push(x.debt); p.outputs.push(F.siteOutput(x, cut));
    if (t < C.forecast.outputWindow) { p.output += F.siteOutput(x, cut); p.troubleCost += F.troubleCost(x.trouble); }
    if (t < C.forecast.cityWindow) {
      const bill = x.tier === "city" ? F.luxuryBill(x.bar) : 0, cul = F.cityCulture(x, cut);
      p.goldBill += bill; p.culture += cul; p.bills.push(bill); p.cultures.push(cul);
    }
    const flood = x.type === "floodplain" && turnsToFlood(s.turn + t) === 0 ? C.flood.strengths[1] : 0;
    x = F.stepBars(x, { seep, flood });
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
  const seep = seepInto(s, k);
  let first = 0;
  while (x.bar < C.advance.minimumBar && first < HORIZON / 2) {
    const flood = x.type === "floodplain" && turnsToFlood(s.turn + first) === 0 ? C.flood.strengths[1] : 0;
    x = F.stepBars(x, { seep, flood });
    first++;
  }
  return { now: project(s, k, first), wait: project(s, k, first + C.forecast.wait) };
}

/** A standing City's own future bill and Culture. */
export function cityOutlook(s: GameState, k: HexKey, turns = C.forecast.cityWindow) {
  let x: Site = { ...s.sites[k] };
  const bills: number[] = [], cultures: number[] = [], cut = pollutionCut(s, k);
  for (let t = 0; t < turns; t++) {
    bills.push(x.wreck ? 0 : F.luxuryBill(x.bar)); cultures.push(F.cityCulture(x, cut));
    x = F.stepBars(x, { seep: 0, flood: 0 });
  }
  return { bills, cultures, gold: bills.reduce((a, b) => a + b, 0), culture: cultures.reduce((a, b) => a + b, 0) };
}
