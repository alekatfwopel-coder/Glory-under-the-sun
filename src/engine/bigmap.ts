import { CONFIG as C } from "../config.ts";
import { centre, distance, key, neighbours, parse } from "./hex.ts";
import { nameTheLand } from "./map.ts";
import { next, pick, shuffle } from "./rng.ts";
import type { GameMap, HexKey, Spot, Terrain } from "./types.ts";

/**
 * Land for four, six or eight: two rivers running north to south, with homes on both banks of each.
 * Every home starts with the same things. What lies between them is random, so each is scored, and land
 * that favours anybody too much is thrown away.
 */
type Dice = { rng: number };
interface Home { at: HexKey; river: number; /** 1 if its canal runs east, -1 if it runs west. */ way: 1 | -1; side: 0 | 1; starts: HexKey[]; canal: HexKey[]; spots: Map<HexKey, Spot> }

/** How good a spot is to have, for comparing homes. */
const TYPE_WORTH = { mine: 1, floodplain: 1.15, canal: 1.05, oasis: 0.95 };
const worthOf = (x: Spot) => (x.poor ? 0.3 : TYPE_WORTH[x.type]) + (x.traits ?? []).reduce((t, id) => t + C.land.traits[id].worth * 0.08, 0);
/** What the land offers somebody living in each home: near spots count most, and less where others live as near. */
export function homeScores(map: GameMap): number[] {
  const near = (k: HexKey, h: HexKey[]) => { const d = h.reduce((t, x) => t + distance(k, x), 0) / h.length; return Math.max(0, 1 - d / 10) ** 2; };
  const out = map.starts.map(() => 0);
  for (const [k, h] of Object.entries(map.hexes)) if (h.spot) {
    const pull = map.starts.map((xs) => near(k, xs)), all = pull.reduce((a, b) => a + b, 0);
    if (all > 0) pull.forEach((p, i) => { out[i] += worthOf(h.spot!) * p * (p / all); });
  }
  return out;
}

export function bigMap(rng: Dice, players: number, canals: number): GameMap {
  const B = C.map.big, land = { rng: rng.rng ^ 0x5eed };
  let best: GameMap | null = null, gap = Infinity;
  for (let i = 0; i < B.tries; i++) {
    const m = attempt(rng, players, land, canals);
    if (!m) continue;
    const g = level(m, land);
    if (g < gap) { gap = g; best = m; }
    if (gap <= B.uneven) break;
  }
  if (!best) throw new Error("map generation failed");
  return best;
}

const unevenness = (v: number[]) => Math.max(...v) / Math.min(...v) - 1;
/** Moves outlying mines from the best served home towards the worst until they are close. Changes the map. */
function level(m: GameMap, rng: Dice): number {
  let v = homeScores(m), gap = unevenness(v);
  const starts = new Set(m.starts.flat());
  for (let i = 0; i < C.map.big.moves && gap > C.map.big.uneven; i++) {
    const rich = m.starts[v.indexOf(Math.max(...v))][2], needy = m.starts[v.indexOf(Math.min(...v))][2], keys = Object.keys(m.hexes);
    const from = shuffle(rng, keys.filter((k) => m.hexes[k].spot?.type === "mine" && !m.hexes[k].spot!.poor && !starts.has(k) && distance(k, rich) <= 7 && distance(k, needy) > distance(k, rich)));
    const to = shuffle(rng, keys.filter((k) => m.hexes[k].terrain === "sand" && !m.hexes[k].spot && distance(k, needy) <= 6 && distance(k, needy) > 2));
    let best: { a: HexKey; b: HexKey; gap: number; v: number[] } | null = null;
    const swap = (a: HexKey, b: HexKey) => { const x = m.hexes[a], y = m.hexes[b]; y.spot = x.spot; y.terrain = "hills"; delete x.spot; x.terrain = "sand"; };
    for (let n = 0; n < 8 && from.length && to.length; n++) {
      const a = from[n % from.length], b = to[n % to.length];
      swap(a, b);
      const w = homeScores(m), g = unevenness(w);
      swap(b, a);
      if (g < (best?.gap ?? gap)) best = { a, b, gap: g, v: w };
    }
    if (!best) break;
    swap(best.a, best.b); v = best.v; gap = best.gap;
  }
  return gap;
}

function attempt(rng: Dice, players: number, land: Dice, canals: number): GameMap | null {
  const B = C.map.big, cols = players === 4 ? 2 : 4, W = (cols * B.home) / 2, H = B.rows, x = (k: HexKey) => parse(k)[0] + parse(k)[1] / 2;
  const at = (px: number, r: number) => key(Math.round(px - r / 2), r), all: HexKey[] = [];
  for (let r = -H; r <= H; r++) for (let q = -40; q <= 40; q++) if (Math.abs(q + r / 2) <= W - 0.25) all.push(key(q, r));
  const inside = new Set(all);
  // Two rivers, each wandering a little around its own line.
  const lines = players === 4 ? [-W / 2, W / 2] : [-W / 2, W / 2], rivers = lines.map((line) => {
    const path = [at(line, -H)];
    for (let r = -H + 1; r <= H; r++) {
      const [q] = parse(path[path.length - 1]), left = key(q - 1, r), right = key(q, r), lean = x(path[path.length - 1]) - line;
      path.push(lean > 0.9 ? left : lean < -0.9 ? right : next(rng) < 0.5 ? left : right);
    }
    return path;
  });
  const wet = new Set(rivers.flat()), free = new Set(all.filter((k) => !wet.has(k)));
  const terrain = new Map<HexKey, Terrain>();
  const homes: Home[] = [];
  for (const river of [0, 1]) for (const way of players === 4 ? ([river ? -1 : 1] as const) : ([-1, 1] as const)) for (const ns of [-1, 1]) {
    const r = ns * B.north;
    const bank = rivers[river].find((k) => parse(k)[1] === r)!;
    homes.push({ at: key(parse(bank)[0] + way * 4, r), river, way, side: river as 0 | 1, starts: [], canal: [], spots: new Map() });
  }
  const put = (h: Home, k: HexKey, t: Terrain, spot?: Spot) => { free.delete(k); terrain.set(k, t); if (spot) h.spots.set(k, spot); };
  const mineOf = (k: HexKey) => homes.reduce((a, b) => (distance(b.at, k) < distance(a.at, k) ? b : a));
  const cluster = (h: Home, min: number, max: number, n: number, spread: number): HexKey[] | null => {
    const pool = shuffle(rng, [...free].filter((k) => distance(k, h.at) >= min && distance(k, h.at) <= max && mineOf(k) === h));
    for (const first of pool) {
      const got = [first];
      for (const k of pool) { if (got.length === n) break; if (!got.includes(k) && got.every((g) => distance(g, k) <= spread) && got.some((g) => distance(g, k) === 1 || spread > 2)) got.push(k); }
      if (got.length === n) return got;
    }
    return null;
  };
  // What every home starts with comes first, so that no neighbour's far land takes its place.
  for (const [i, h] of homes.entries()) {
    const r = parse(h.at)[1] - Math.sign(parse(h.at)[1]) * 2, mouth = rivers[h.river].find((k) => parse(k)[1] === r)!;
    h.canal = [mouth];
    for (let n = 0; n < 3; n++) {
      const [q, cr] = parse(h.canal[h.canal.length - 1]), step = next(rng) < 0.8 ? key(q + h.way, cr) : h.way > 0 ? key(q, cr + 1) : key(q, cr - 1);
      if (!free.has(step)) return null;
      h.canal.push(step);
      put(h, step, "sand", { type: "canal", canal: i, order: n });
    }
    const wells = cluster(h, 0, 2, 3, 2);
    if (!wells) return null;
    wells.forEach((k) => put(h, k, "sand", { type: "oasis", aquifer: i * 2 }));
    const mines = cluster(h, 1, 3, 2, 1);
    if (!mines) return null;
    mines.forEach((k) => put(h, k, "hills", { type: "mine" }));
    const close = (ks: HexKey[]) => [...ks].sort((a, b) => distance(a, h.at) - distance(b, h.at))[0];
    h.starts = [close(mines), h.canal[1], close(wells)];
  }
  for (const [i, h] of homes.entries()) {
    const mines = cluster(h, 3, 6, 3, 2);
    if (!mines) return null;
    mines.forEach((k) => put(h, k, "hills", { type: "mine" }));
    const wells = cluster(h, 3, 6, 2, 2);
    if (!wells) return null;
    wells.forEach((k) => put(h, k, "sand", { type: "oasis", aquifer: i * 2 + 1 }));
    shuffle(rng, [...free].filter((k) => mineOf(k) === h && homes.every((o) => distance(k, o.at) > 1))).slice(0, 3).forEach((k) => put(h, k, "mountain"));
  }
  // Floodplains: the same number for each home, spread along its own stretch of river.
  const plains = new Set<HexKey>();
  for (const river of [0, 1]) for (const ns of [-1, 1]) {
    const here = homes.filter((h) => h.river === river && Math.sign(parse(h.at)[1]) === ns), stretch = rivers[river].filter((k) => parse(k)[1] * ns > 0 && !here.some((h) => h.canal[0] === k));
    for (const h of here) {
      const fit = shuffle(rng, stretch.filter((k) => !plains.has(k))).sort((a, b) => Number(neighbours(a).some((n) => plains.has(n))) - Number(neighbours(b).some((n) => plains.has(n))));
      for (const k of fit.slice(0, players === 4 ? 3 : 2)) { plains.add(k); h.spots.set(k, { type: "floodplain" }); }
    }
  }
  for (const h of homes) {
    for (const k of h.canal.splice(canals + 1)) h.spots.delete(k);
    nameTheLand(land, h.spots, h.starts, (k) => -distance(k, h.at));
    const rough = shuffle(land, [...free].filter((k) => mineOf(k) === h && distance(k, h.at) > 2));
    C.hardGround.spots.forEach((type, i) => { if (rough[i]) { h.spots.set(rough[i], { type, poor: true }); free.delete(rough[i]); } });
  }
  // Who lives where is a matter of luck. With six, one home in each half stays open.
  const empty = players === 6 ? [0, 1].map((side) => pick(rng, homes.filter((h) => h.side === side))) : [];
  const lived = shuffle(rng, homes.filter((h) => !empty.includes(h)));
  const map: GameMap = { radius: Math.ceil(W), wide: { w: W, h: H }, hexes: {}, rivers, canals: homes.map((h) => h.canal), canalStart: canals, starts: lived.map((h) => h.starts), sides: lived.map((h) => h.side), ...(empty.length ? { open: empty.map((h) => h.starts[2]) } : {}) };
  for (const k of all) { const [q, r] = parse(k); map.hexes[k] = { q, r, terrain: wet.has(k) ? "river" : terrain.get(k) ?? "sand" }; }
  for (const h of homes) for (const [k, s] of h.spots) map.hexes[k].spot = s;
  const first = rivers[0][0], seen = new Set<HexKey>([first]), queue = [first];
  while (queue.length) for (const n of neighbours(queue.pop()!)) if (inside.has(n) && map.hexes[n].terrain !== "mountain" && !seen.has(n)) { seen.add(n); queue.push(n); }
  return all.some((k) => map.hexes[k].terrain !== "mountain" && !seen.has(k)) ? null : map;
}
/** How far a hex lies from the western edge, in hexes. */
export const fromWest = (m: GameMap, k: HexKey) => centre(k)[0] / Math.sqrt(3) + (m.wide?.w ?? m.radius);
