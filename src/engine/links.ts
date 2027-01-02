import { CONFIG as C } from "../config.ts";
import { distance } from "./hex.ts";
import type { GameMap, GameState, HexKey, Site } from "./types.ts";

/** Digging a canal makes a new list of canals, so the distances are worked out afresh. */
/** Which places hear from which: Ideas and creeds travel the same roads. */
const WATER = new WeakMap<GameMap["canals"], Map<HexKey, Map<HexKey, number>>>();
/** Hexes along the river and its canals from one place to everywhere they reach. */
function along(m: GameMap, k: HexKey): Map<HexKey, number> {
  let all = WATER.get(m.canals);
  if (!all) WATER.set(m.canals, (all = new Map()));
  const known = all.get(k);
  if (known) return known;
  const next = new Map<HexKey, HexKey[]>(), join = (a: HexKey, b: HexKey) => next.set(a, [...(next.get(a) ?? []), b]);
  for (const path of [...m.rivers, ...m.canals]) for (let i = 1; i < path.length; i++) { join(path[i - 1], path[i]); join(path[i], path[i - 1]); }
  const far = new Map<HexKey, number>([[k, 0]]);
  let edge = next.has(k) ? [k] : [];
  while (edge.length) { const more: HexKey[] = []; for (const a of edge) for (const b of next.get(a)!) if (!far.has(b)) { far.set(b, far.get(a)! + 1); more.push(b); } edge = more; }
  all.set(k, far);
  return far;
}
/** How far over land a place hears and is heard. */
export const reachOf = (x: Site) => C.customs.reach + (x.tier === "city" ? Math.floor(x.bar / C.customs.luxuryPerHex) : 0) + (x.traits?.includes("crossing") ? C.customs.crossing : 0);
export const linked = (s: GameState, a: Site, b: Site) => distance(a.key, b.key) <= Math.max(reachOf(a), reachOf(b)) || (along(s.map, a.key).get(b.key) ?? Infinity) <= C.customs.water;
/** Every other place it hears from, free Cities and ruins aside. */
export const heardBy = (s: GameState, x: Site) => Object.values(s.sites).filter((y) => y.key !== x.key && y.owner >= 0 && !y.wreck && linked(s, x, y));
