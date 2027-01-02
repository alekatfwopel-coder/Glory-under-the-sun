import { CONFIG as C } from "../config.ts";
import { extra, habitsOf, wide } from "./effects.ts";
import { heardBy } from "./links.ts";
import { sitesOf } from "./rules.ts";
import type { CustomBar, CustomId, GameState, HexKey, PeopleId, Power, Site, Tier } from "./types.ts";

/** Ideas: who can think of them, who knows them, who lives by them, and how they travel. */
export interface Idea { name: string; bar: CustomBar; born?: readonly string[]; people?: PeopleId; power?: Power; want: readonly [number, number, number] }
export const IDEAS = Object.keys(C.customs.list) as CustomId[];
export const idea = (id: CustomId): Idea => C.customs.list[id];
export const barOf = (id: CustomId): CustomBar => C.customs.list[id].bar;
export const BAR_OF: Record<Tier, CustomBar> = { settlement: "extraction", community: "unity", city: "luxury" };
/** The half of the map a people started in. Small maps are all one. */
export const sideOf = (s: GameState, p: number): 0 | 1 => s.map.sides?.[p] ?? 0;
/** Where an Idea comes from, as far as a people knows: themselves, then their own half, then the other. */
export const invention = (s: GameState, id: CustomId, p = -1) => { const all = (s.invented ?? []).filter((v) => v.id === id); return all.find((v) => v.by === p) ?? all.find((v) => p >= 0 && (v.side ?? 0) === sideOf(s, p)) ?? all[0]; };
/** Whether somebody in a people's own half has had this thought. Each half can think of a thing once. */
export const taken = (s: GameState, id: CustomId, p: number) => !!s.invented?.some((v) => v.id === id && (v.side ?? 0) === sideOf(s, p));

// ---------- knowing and living by ----------
/** The Ideas a people lives by. */
export const held = (s: GameState, p: number): CustomId[] => s.players[p].customs ?? [];
/** The Ideas a people knows, because at least one of its places does. */
export const known = (s: GameState, p: number): CustomId[] => { const has = new Set(sitesOf(s, p).flatMap((x) => x.knows ?? [])); return IDEAS.filter((id) => has.has(id)); };
export const knownAt = (s: GameState, p: number, id: CustomId) => sitesOf(s, p).filter((x) => x.knows?.includes(id));
const learns = (s: GameState, p: number) => { const id = s.players[p]?.people; return id ? (C.peoples[id] as { learns?: { hears: number; tells: number; lives: number } }).learns : undefined; };
/** How many Ideas a people can live by. */
export const room = (s: GameState, p: number) => learns(s, p)?.lives ?? 3;
/** The Idea this one would push out, if there is no room for both. One bar can hold two, for a people with room for a fourth. */
export function replaces(s: GameState, p: number, id: CustomId): CustomId | undefined {
  const mine = held(s, p).filter((h) => h !== id), same = mine.filter((h) => barOf(h) === barOf(id));
  const bars = new Set(mine.map(barOf)).size, spare = room(s, p) - 3 - (mine.length - bars);
  return same.length > 0 && spare <= 0 ? same[0] : undefined;
}
export const practiseCost = (s: GameState, p: number, id: CustomId) => (replaces(s, p, id) ? C.customs.swapCost : 0);
export function whyNotPractise(s: GameState, p: number, id: CustomId): string | null {
  if (!C.customs.list[id]) return "No such Idea.";
  if (held(s, p).includes(id)) return "Your people live by it already.";
  if (!known(s, p).includes(id)) return "Nobody among your people knows it.";
  const cost = practiseCost(s, p, id);
  return s.players[p].ideas + 1e-9 < cost ? `Costs ${cost} Learning.` : null;
}
/** Changes the state it is given. */
export function practise(s: GameState, p: number, id: CustomId): CustomId | undefined {
  const old = replaces(s, p, id), me = s.players[p], v = invention(s, id, p);
  me.ideas = Math.max(0, me.ideas - practiseCost(s, p, id));
  me.customs = [...held(s, p).filter((h) => h !== old), id];
  if (v && v.by !== p && !v.takers.includes(p)) v.takers.push(p);
  return old;
}
export const copyCost = (s: GameState, p: number) => (wide("freeCopies", habitsOf(s, p)) ? 0 : C.customs.copyCost);
export function whyNotCopy(s: GameState, p: number, k: HexKey, id: CustomId): string | null {
  const x = s.sites[k];
  if (x?.owner !== p) return "Not your site.";
  if (!known(s, p).includes(id)) return "Nobody among your people knows it.";
  if (x.knows?.includes(id)) return "It is known there already.";
  if (x.wreck) return "In ruins.";
  const cost = copyCost(s, p);
  return s.players[p].ideas + 1e-9 < cost ? `Costs ${cost} Learning.` : null;
}
/** What nobody in a people knows any more, nobody lives by. What nobody anywhere knows is gone for the match. */
export function forget(s: GameState): { gone: [number, CustomId][]; lost: CustomId[] } {
  const gone: [number, CustomId][] = [], lost: CustomId[] = [];
  for (const q of s.players) if (q.customs?.length) {
    const now = known(s, q.id), keep = q.customs.filter((id) => now.includes(id));
    if (keep.length < q.customs.length) { gone.push(...q.customs.filter((id) => !now.includes(id)).map((id) => [q.id, id] as [number, CustomId])); q.customs = keep; }
  }
  const all = new Set(Object.values(s.sites).flatMap((x) => x.knows ?? []));
  for (const v of s.invented ?? []) if (!v.lost && !all.has(v.id)) { v.lost = true; lost.push(v.id); }
  return { gone, lost };
}

// ---------- great thoughts ----------
export const thinksAt = (x: Site) => C.customs.thinkAt[BAR_OF[x.tier]];
const suits = (x: Site, id: CustomId) => !!idea(id).born?.some((b) => b === x.type || x.traits?.includes(b as "ford") || (b === "besieged" && x.besieged));
/** What is left of a people's thoughts: whether it can still have one for this bar, and its own. */
export function thoughtsLeft(s: GameState, p: number, bar: CustomBar): { any: boolean; own: CustomId | null } {
  const mine = (s.invented ?? []).filter((v) => v.by === p && v.from === undefined), common = mine.filter((v) => !idea(v.id).people), here = common.filter((v) => barOf(v.id) === bar).length;
  const more = sitesOf(s, p).some((x) => x.buildings.length > 0 && !x.idle && extra("thought", x) > 0) && common.length === new Set(common.map((v) => barOf(v.id))).size;
  const own = IDEAS.find((id) => idea(id).people && idea(id).people === s.players[p].people && barOf(id) === bar);
  return { any: here === 0 || more, own: own && !invention(s, own) ? own : null };
}
/** What a place could think of right now. Empty when its bar is too low, it has had its thought, or its people have none left. */
export function thoughts(s: GameState, x: Site): CustomId[] {
  if (x.owner < 0 || x.wreck || x.thought || x.bar < thinksAt(x)) return [];
  const bar = BAR_OF[x.tier], left = thoughtsLeft(s, x.owner, bar), free = left.any ? IDEAS.filter((id) => barOf(id) === bar && !idea(id).people && idea(id).power === undefined && !taken(s, id, x.owner)) : [];
  const fit = free.filter((id) => suits(x, id));
  return [...(left.own ? [left.own] : []), ...(fit.length ? fit : free)];
}
/** An Idea's first home, whether it was thought of there or taught by a power. */
export function bring(s: GameState, x: Site, id: CustomId, from?: Power) {
  if (!x.knows?.includes(id)) (x.knows ??= []).push(id);
  (s.invented ??= []).push({ id, by: x.owner, site: x.key, turn: s.turn, takers: [], ...(s.map.sides ? { side: sideOf(s, x.owner) } : {}), ...(from !== undefined ? { from } : {}) });
}
/** Changes the state it is given. The first Idea on a bar is taken up at once. */
export function think(s: GameState, x: Site, id: CustomId): void {
  x.thought = true;
  bring(s, x, id);
  for (const y of Object.values(s.sites)) if (y.owner === x.owner && y.hears) delete y.hears[id];
  if (!replaces(s, x.owner, id)) practise(s, x.owner, id);
}

// ---------- travelling ----------
/** How ready a place is to hear something new: all of it at no Unity, none at 100. */
export const openness = (x: Site) => 1 - Math.min(100, x.tier === "city" ? x.debt : x.bar) / 100;
export interface Hearing { id: CustomId; rate: number; from: Site[]; open: number; links: number; tells: number; hears: number }
/** The Ideas reaching a place, from neighbours of another people who live by them, and how fast. */
export function hearings(s: GameState, x: Site, mine = x.owner < 0 ? [] : known(s, x.owner)): Hearing[] {
  if (x.owner < 0 || x.wreck || x.tier === "settlement") return [];
  const by = new Map<CustomId, Site[]>();
  for (const y of heardBy(s, x)) if (y.owner !== x.owner) for (const id of held(s, y.owner)) if (!mine.includes(id)) by.set(id, [...(by.get(id) ?? []), y]);
  const open = openness(x), hears = learns(s, x.owner)?.hears ?? 1;
  return [...by].map(([id, from]) => {
    const links = Math.min(C.customs.links, from.length), tells = Math.max(...from.map((y) => learns(s, y.owner)?.tells ?? 1));
    return { id, from, open, links, tells, hears, rate: C.customs.perTurn * open * links * tells * hears };
  });
}
/** One turn of it, everywhere at once. Returns what was learned, and where. */
export function travel(s: GameState): { x: Site; id: CustomId; from: Site }[] {
  const mine = s.players.map((q) => known(s, q.id)), all = Object.values(s.sites).flatMap((x) => hearings(s, x, mine[x.owner] ?? []).map((h) => ({ x, h }))), out: { x: Site; id: CustomId; from: Site }[] = [];
  for (const { x, h } of all) {
    const v = ((x.hears ??= {})[h.id] ?? 0) + h.rate;
    x.hears[h.id] = Math.min(100, v);
    if (v < 100 - 1e-9 || known(s, x.owner).includes(h.id)) continue;
    (x.knows ??= []).push(h.id);
    out.push({ x, id: h.id, from: h.from[0] });
  }
  for (const x of Object.values(s.sites)) if (x.hears && x.owner >= 0) { const k = known(s, x.owner); for (const id of Object.keys(x.hears) as CustomId[]) if (k.includes(id)) delete x.hears[id]; }
  return out;
}
