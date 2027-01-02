import { CONFIG as C } from "../config.ts";
import { keepsGod } from "./effects.ts";
import { chance } from "./hash.ts";
import { heardBy } from "./links.ts";
import { zealOf } from "./rules.ts";
import type { GameState, Site } from "./types.ts";

/** Faith and creeds: what they cost, how a creed is founded and how it spreads. */
const K = C.faith.creed;
/** Invented, and chosen by the map number so that a match always has the same ones. */
const NAMES = ["the Quiet Road", "the One Flame", "the Even Measure", "the Open Hand", "the Long Fast", "the White Banner", "the Seventh Door", "the Unwritten Book", "the Kept Promise", "the Single Star"];
export const creedName = (s: GameState) => { const left = NAMES.filter((n) => !s.creeds?.some((c) => c.name === n)); return left[Math.floor(chance(s.seed, "creed", s.creeds?.length ?? 0) * left.length)]; };
/** The creed a people founded, by its place in the list, or -1. */
export const ownCreed = (s: GameState, p: number) => s.creeds?.findIndex((c) => c.by === p) ?? -1;
export const creedPrice = (s: GameState, x: Site) => (C.faith.found.cost + C.faith.found.more * (s.creeds?.length ?? 0)) * (x.traits?.includes("holyhill") ? C.faith.found.holyhill : 1);
export const pilgrimPrice = (s: GameState, p: number) => C.faith.pilgrimage.cost + C.faith.pilgrimage.more * (s.players[p].pilgrimages ?? 0);

export interface Preaching { creed: number; from: Site; zeal: number; foreign: boolean; settled: boolean; preacher: boolean; rate: number }
/** The creeds reaching a place and how fast each wins it over. The most fervent neighbour counts, not the number of them. */
export function preaching(s: GameState, x: Site): Preaching[] {
  if (!s.creeds?.length || x.owner < 0 || x.wreck || x.tier === "settlement" || (x.tier === "city" && x.bar >= K.emptyAt) || (x.steadfast && x.creed === undefined)) return [];
  const best = new Map<number, Preaching>(), settled = x.creed !== undefined;
  for (const y of heardBy(s, x)) {
    if (y.creed === undefined || y.creed === x.creed) continue;
    const foreign = y.owner !== x.owner, zeal = zealOf(y), preacher = !!x.preached && x.preached.creed === y.creed;
    const rate = K.perTurn * zeal * (foreign ? K.foreign : 1) * (settled ? K.settled : 1) * (preacher ? C.faith.preach.times : 1), was = best.get(y.creed);
    if (rate > 0 && (!was || rate > was.rate)) best.set(y.creed, { creed: y.creed, from: y, zeal, foreign, settled, preacher, rate });
  }
  return [...best.values()];
}
/** Takes up a creed. Changes the state it is given, and returns the Culture its founder earns. */
export function convert(s: GameState, x: Site, creed: number): number {
  const c = s.creeds![creed];
  x.creed = creed;
  delete x.belief; delete x.temple; delete x.steadfast; delete x.preached;
  if (x.owner === c.by || x.owner < 0 || c.won.includes(x.key) || !s.players[c.by].alive) return 0;
  c.won.push(x.key);
  return K.convert;
}
/** One turn of preaching, everywhere at once. Returns who converts, and to what. */
export function preach(s: GameState): { x: Site; creed: number; from: Site }[] {
  const all = Object.values(s.sites).flatMap((x) => preaching(s, x).map((r) => ({ x, r }))), out = new Map<Site, { creed: number; from: Site; v: number }>();
  for (const { x, r } of all) {
    const v = ((x.belief ??= {})[r.creed] ?? 0) + r.rate;
    x.belief[r.creed] = Math.min(100, v);
    if (v >= 100 - 1e-9 && v > (out.get(x)?.v ?? 0)) out.set(x, { creed: r.creed, from: r.from, v });
  }
  for (const x of Object.values(s.sites)) {
    if (x.steadfast && !--x.steadfast) delete x.steadfast;
    if (x.preached && !--x.preached.left) delete x.preached;
  }
  return [...out].map(([x, o]) => ({ x, creed: o.creed, from: o.from }));
}
export { keepsGod };
