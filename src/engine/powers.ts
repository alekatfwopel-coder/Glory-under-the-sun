import { CONFIG as C } from "../config.ts";
import { chance } from "./hash.ts";
import { distance, parse } from "./hex.ts";
import { bring, idea, IDEAS, known, practise, replaces } from "./ideas.ts";
import * as R from "./rules.ts";
import type { CustomId, GameState, HexKey, Power, Powers, Prize, Visit } from "./types.ts";

/** The two powers beyond the map in time of peace: their envoys, what they think of everyone, and what they give. */
const P = C.powers;
export const POWERS: readonly Power[] = [0, 1];
/** Plain names until the user picks better ones. */
export const POWER_NAME = ["the West", "the East"] as const;
export const openPowers = (n: number): Powers => ({ rep: [Array(n).fill(P.rep.start), Array(n).fill(P.rep.start)], visits: [], deals: [null, null], loans: Array(n).fill(null) });

// ---------- envoys ----------
/** Whose envoy is here on a turn, if anybody's. The West comes first. */
export const envoyOn = (turn: number): Power | null => { const V = P.visits, n = (turn - V.first) / V.every; return n >= 0 && Number.isInteger(n) && turn <= V.last ? ((n % 2) as Power) : null; };
export const nextVisit = (turn: number, w?: Power): number | null => { for (let t = Math.max(1, turn); t <= P.visits.last; t++) { const e = envoyOn(t); if (e !== null && (w === undefined || e === w)) return t; } return null; };
/** How many bidders are praised, thanked, passed over and remembered badly, among this many. */
export const places = (n: number) => { const low = Math.max(1, Math.round(n / 4)), good = Math.floor(n / 2); return { good, none: n - good - low, low }; };
/** What a rank is worth in reputation. Bids too small to count always come last. */
export const standing = (rank: number, n: number, counts: boolean) => (!counts ? P.rep.bottom : rank === 1 ? P.rep.top : rank <= places(n).good ? P.rep.good : rank > n - places(n).low ? P.rep.bottom : 0);
/** Opens the bids. Equal bids share the better rank, and of two equal highest the better regarded takes the prize. */
export function judge(s: GameState, w: Power): Visit {
  const alive = s.players.filter((q) => q.alive), bids = s.players.map((q) => q.bid ?? 0), rep = s.powers!.rep[w];
  const rank = s.players.map((q) => (q.alive ? 1 + alive.filter((o) => bids[o.id] > bids[q.id]).length : 0));
  const change = s.players.map((q) => (q.alive ? standing(rank[q.id], alive.length, bids[q.id] >= P.least) : 0));
  const best = alive.filter((q) => rank[q.id] === 1 && bids[q.id] >= P.least).sort((a, b) => rep[b.id] - rep[a.id] || chance(s.seed, "envoy", s.turn, a.id) - chance(s.seed, "envoy", s.turn, b.id))[0];
  return { turn: s.turn, power: w, bids, rank, change, winner: best?.id ?? null };
}
export const reputation = (s: GameState, w: Power, p: number) => s.powers?.rep[w][p] ?? P.rep.start;
/** Where a reputation drifts by itself each turn. */
export const drift = (rep: number) => (rep > P.rep.start ? Math.max(P.rep.start, rep - P.rep.drift) : Math.min(P.rep.start, rep + P.rep.drift));

// ---------- the prize ----------
/** The visit whose winner still has to choose. */
export const waiting = (s: GameState, p: number) => s.powers?.visits.find((v) => v.winner === p && !v.prize);
/** Ideas a power has that it has taught nobody yet and this player doesn't know. */
export const teaches = (s: GameState, w: Power, p: number): CustomId[] => { const has = known(s, p); return IDEAS.filter((id) => idea(id).power === w && !s.invented?.some((v) => v.id === id) && !has.includes(id)); };
export const prizes = (s: GameState, w: Power, p: number): Prize[] => ["trade", "soldiers", ...teaches(s, w, p)];
/** The place that learns an Idea: the leading one of the tier it belongs to, or the leading one of all. */
export const pupil = (s: GameState, p: number, id: CustomId) => {
  const tier = ({ extraction: "settlement", unity: "community", luxury: "city" } as const)[idea(id).bar], mine = R.sitesOf(s, p).filter((x) => !x.wreck).sort((a, b) => b.bar - a.bar);
  return mine.find((x) => x.tier === tier) ?? mine.find((x) => x.tier !== "settlement") ?? mine[0];
};
/** Changes the state it is given. Returns where an Idea was taught. */
export function award(s: GameState, v: Visit, prize: Prize) {
  v.prize = prize;
  if (prize === "trade" || prize === "soldiers") { s.powers!.deals[v.power] = { by: v.winner!, kind: prize, hired: 0 }; return; }
  const x = pupil(s, v.winner!, prize);
  if (!x) return;
  bring(s, x, prize, v.power);
  if (!replaces(s, v.winner!, prize)) practise(s, v.winner!, prize);
  return x;
}
export function whyNotHire(s: GameState, p: number, w: Power, k: HexKey): string | null {
  const d = R.dealOf(s, p, w), x = s.sites[k];
  if (d?.kind !== "soldiers") return "You have no leave to hire there.";
  if (d.hired >= P.hire.most) return `You have hired all ${P.hire.most}.`;
  if (x?.owner !== p) return "Not your site.";
  if (x.wreck) return "In ruins.";
  if (R.armyAt(s, k)) return "Another army is standing here.";
  return s.players[p].goods.gold + 1e-9 < P.hire.gold ? `Costs ${P.hire.gold} gold.` : null;
}

// ---------- whom they dislike ----------
/** How far into the land a hex is from a power's edge: 0 at the edge, 1 in the middle. */
export function depth(s: GameState, w: Power, k: HexKey): number {
  const [q, r] = parse(k), half = s.map.wide?.w ?? s.map.radius, x = q + r / 2;
  return Math.max(0, (w === 0 ? x + half : half - x) / half);
}
export const inHalf = (s: GameState, w: Power, p: number) => s.map.sides?.[p] === w;
/** Luxury standing in a player's Cities. */
export const splendour = (s: GameState, p: number) => R.sitesOf(s, p).reduce((t, x) => t + (x.tier === "city" && !x.wreck ? x.bar : 0), 0);
export interface Grudge { player: number; total: number; rep: number; rich: number; near: number }
/** How much a power dislikes each living player, most disliked first, with the parts that make it up. */
export function grudges(s: GameState, w: Power): Grudge[] {
  const D = P.dislike, alive = s.players.filter((q) => q.alive), most = Math.max(1, ...alive.map((q) => splendour(s, q.id)));
  return alive.map((q) => {
    const rep = D.rep * (100 - reputation(s, w, q.id)), rich = (D.rich * splendour(s, q.id)) / most;
    const near = inHalf(s, w, q.id) ? D.near * (1 - Math.min(1, ...R.sitesOf(s, q.id).map((x) => depth(s, w, x.key)))) : D.far;
    return { player: q.id, total: rep + rich + near, rep, rich, near };
  }).sort((a, b) => b.total - a.total || a.player - b.player);
}
/** Whom a power would come for if it landed now. The main army never leaves its own half. */
export function marked(s: GameState, w: Power): { main: number | null; second: number | null } {
  const g = grudges(s, w), far = (i: number, j: number) => g[i].total - (g[j]?.total ?? 0) >= P.dislike.clear - 1e-9;
  if (g.length < 3) return { main: g.find((x) => inHalf(s, w, x.player))?.player ?? null, second: g.find((x) => !inHalf(s, w, x.player))?.player ?? null };
  if (far(0, 2) && far(1, 2)) {
    const [a, b] = [g[0].player, g[1].player];
    if (inHalf(s, w, a)) return { main: a, second: b };
    if (inHalf(s, w, b)) return { main: b, second: a };
    return { main: null, second: a };
  }
  if (far(0, 1)) return inHalf(s, w, g[0].player) ? { main: g[0].player, second: null } : { main: null, second: g[0].player };
  return { main: null, second: null };
}
/** The strength of an average people's armies in the half a power lands in. */
export const musterOf = (s: GameState, w: Power) => { const here = s.players.filter((q) => q.alive && inHalf(s, w, q.id)); return here.length ? here.reduce((t, q) => t + R.armiesOf(s, q.id).reduce((n, a) => n + R.strengthOf(s, a), 0), 0) / here.length : 0; };
/** The power that would rather lend to this player. */
export const lender = (s: GameState, p: number): Power => (reputation(s, 1, p) > reputation(s, 0, p) ? 1 : 0);
export const near = (a: HexKey, b: HexKey) => distance(a, b) === 1;
