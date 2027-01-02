import { CONFIG as C } from "../config.ts";
import { centre, distance, key, neighbours, rotate } from "./hex.ts";
import { bigMap } from "./bigmap.ts";
import { int, next, pick, shuffle } from "./rng.ts";
import type { GameMap, HexKey, SiteType, Spot, Terrain, TraitId } from "./types.ts";

/**
 * Builds one player's sector and rotates it, so every player has identical land.
 * River arms run from the centre to the edge between sectors and share one flood.
 */
export function generateMap(rng: { rng: number }, players: number, canals: number = C.digging.start): GameMap {
  if (players > 3) return bigMap(rng, players, canals);
  const land = { rng: rng.rng ^ 0x5eed };
  for (let attempt = 0; attempt < 500; attempt++) {
    const m = tryGenerate(rng, players, land, canals);
    if (m) return m;
  }
  throw new Error("map generation failed");
}

function tryGenerate(rng: { rng: number }, players: number, land: { rng: number }, canals: number): GameMap | null {
  const R = C.map.radius + (players === 3 ? 1 : 0);
  const steps = 6 / players;
  const all: HexKey[] = [];
  for (let q = -R; q <= R; q++) for (let r = -R; r <= R; r++) if (Math.abs(q + r) <= R) all.push(key(q, r));

  // River arm: from the centre upwards, wobbling left and right.
  const arm: HexKey[] = ["0,0"];
  let q = 0, r = 0, lean = 0;
  while (r > -R) {
    const right = lean < 0 ? true : lean > 0 ? false : next(rng) < 0.5;
    r -= 1; if (right) q += 1;
    lean += right ? 1 : -1;
    arm.push(key(q, r));
  }
  const arms = Array.from({ length: players }, (_, i) => arm.map((k) => rotate(k, i * steps)));
  const river = new Set(arms.flat());

  // Sector 0 is everything clockwise of arm 0, up to the next arm.
  const span = (Math.PI * 2) / players;
  const angle = (k: HexKey) => {
    const [x, y] = centre(k);
    return (Math.atan2(x, -y) + Math.PI * 2) % (Math.PI * 2);
  };
  const free = new Set(all.filter((k) => !river.has(k) && angle(k) > 0.02 && angle(k) < span - 0.02));
  const home = players === 2 ? key(4, 0) : key(4, -2);

  const terrain = new Map<HexKey, Terrain>();
  const spots = new Map<HexKey, Spot>();
  const take = (k: HexKey, t: Terrain, spot?: Spot) => { free.delete(k); terrain.set(k, t); if (spot) spots.set(k, spot); };

  // A canal leaves the river and runs into the sector; order grows downstream.
  const canal: HexKey[] = [arm[3]];
  for (let i = 0; i < 3; i++) {
    const [cq, cr] = canal[canal.length - 1].split(",").map(Number);
    const step = next(rng) < 0.65 ? key(cq + 1, cr) : key(cq, cr + 1);
    if (!free.has(step)) return null;
    canal.push(step);
    take(step, "sand", { type: "canal", canal: 0, order: i });
  }

  const cluster = (near: HexKey, min: number, max: number, n: number, spread: number): HexKey[] | null => {
    const pool = shuffle(rng, [...free].filter((k) => distance(k, near) >= min && distance(k, near) <= max));
    for (const first of pool) {
      const got = [first];
      for (const k of pool) {
        if (got.length === n) break;
        if (!got.includes(k) && got.every((g) => distance(g, k) <= spread) && got.some((g) => distance(g, k) === 1 || spread > 2)) got.push(k);
      }
      if (got.length === n) return got;
    }
    return null;
  };

  const homeOases = cluster(home, 0, 2, 3, 2);
  if (!homeOases) return null;
  homeOases.forEach((k) => take(k, "sand", { type: "oasis", aquifer: 0 }));
  const homeMines = cluster(home, 1, 3, 2, 1);
  if (!homeMines) return null;
  homeMines.forEach((k) => take(k, "hills", { type: "mine" }));
  const farMines = cluster(home, 3, 6, 3, 2);
  if (!farMines) return null;
  farMines.forEach((k) => take(k, "hills", { type: "mine" }));
  const farOases = cluster(home, 3, 6, 2, 2);
  if (!farOases) return null;
  farOases.forEach((k) => take(k, "sand", { type: "oasis", aquifer: 1 }));
  shuffle(rng, [...free].filter((k) => distance(k, home) > 1)).slice(0, 3 + int(rng, 2)).forEach((k) => take(k, "mountain"));

  const floodplains = [2, pick(rng, [4, 5]), R - 0];
  floodplains.forEach((i) => spots.set(arm[i], { type: "floodplain" }));

  const near = (ks: HexKey[]) => [...ks].sort((a, b) => distance(a, home) - distance(b, home))[0];
  const starts = [near(homeMines), canal[1], near(homeOases)];
  // The canal is laid out in full, so the rest of the land never depends on how much of it is dug.
  for (const k of canal.splice(canals + 1)) spots.delete(k);
  nameTheLand(land, spots, starts);
  // Hard ground: poor spots away from home.
  const rough = shuffle(land, [...free].filter((k) => distance(k, home) > 1 && distance(k, "0,0") > 2));
  C.hardGround.spots.forEach((type, i) => { if (rough[i]) spots.set(rough[i], { type, poor: true }); });

  const map: GameMap = { radius: R, hexes: {}, rivers: arms, canals: [], canalStart: canals, starts: [] };
  for (const k of all) {
    const [hq, hr] = k.split(",").map(Number);
    map.hexes[k] = { q: hq, r: hr, terrain: river.has(k) ? "river" : "sand" };
  }
  for (let p = 0; p < players; p++) {
    const turn = (k: HexKey) => rotate(k, p * steps);
    for (const [k, t] of terrain) map.hexes[turn(k)].terrain = t;
    for (const [k, s] of spots) {
      map.hexes[turn(k)].spot = {
        ...s,
        ...(s.aquifer !== undefined ? { aquifer: s.aquifer + p * 2 } : {}),
        ...(s.canal !== undefined ? { canal: p } : {}),
      };
    }
    map.canals.push(canal.map(turn));
    map.starts.push(starts.map(turn));
  }

  // Every passable hex must be reachable.
  const seen = new Set<HexKey>(["0,0"]);
  const queue = ["0,0"];
  while (queue.length) for (const n of neighbours(queue.pop()!)) {
    if (map.hexes[n] && map.hexes[n].terrain !== "mountain" && !seen.has(n)) { seen.add(n); queue.push(n); }
  }
  if (all.some((k) => map.hexes[k].terrain !== "mountain" && !seen.has(k))) return null;
  return map;
}

/**
 * Shares traits out over one player's land, which is then copied for the others. Every mine gets a vein
 * and some other sites get a trait, the better ones nearer the middle. Uses its own dice, so the shape of
 * a numbered map doesn't depend on it.
 */
export function nameTheLand(rng: { rng: number }, spots: Map<HexKey, Spot>, starts: HexKey[], from = (k: HexKey) => distance(k, "0,0")) {
  const T = C.land.traits, ids = Object.keys(T) as TraitId[], worth = (t: TraitId) => T[t].worth;
  const grows = (t: TraitId, type: SiteType) => (T[t].found as readonly SiteType[]).includes(type);
  const give = (k: HexKey, t: TraitId) => { const s = spots.get(k)!; s.traits = [...(s.traits ?? []), t]; };
  const mines = [...spots.keys()].filter((k) => spots.get(k)!.type === "mine").sort((a, b) => from(b) - from(a));
  const veins = ids.filter((t) => T[t].found.length === 1 && grows(t, "mine")), common = ids.filter((t) => T[t].found.length === 4);
  shuffle(rng, veins).slice(0, mines.length).sort((a, b) => worth(a) - worth(b)).forEach((t, i) => give(mines[i], t));
  const rest = [...spots.keys()].filter((k) => spots.get(k)!.type !== "mine" && !starts.includes(k));
  let best: [HexKey, TraitId][] = [], top = -Infinity;
  for (let i = 0; i < 8; i++) {
    const deal: [HexKey, TraitId][] = [], used = new Set<TraitId>();
    for (const k of shuffle(rng, rest).slice(0, C.land.others)) {
      const fit = ids.filter((t) => !used.has(t) && !veins.includes(t) && grows(t, spots.get(k)!.type));
      const t = pick(rng, fit);
      used.add(t); deal.push([k, t]);
    }
    const score = deal.reduce((v, [k, t]) => v - worth(t) * from(k), 0) / deal.reduce((v, [, t]) => v + worth(t), 0);
    if (score > top) { top = score; best = deal; }
  }
  best.forEach(([k, t]) => give(k, t));
  shuffle(rng, mines.filter((k) => !starts.includes(k))).slice(0, C.land.doubleMines).forEach((k) => give(k, pick(rng, common)));
}
