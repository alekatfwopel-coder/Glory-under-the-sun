import { CONFIG as C } from "../config.ts";
import type { Count, Gives } from "../buildings.ts";
import { again, giftsAt, installment, plan, upkeepRate } from "./build.ts";
import { causes, extra, GODS, habitsOf, has, keepsGod, mod, steps, wide, type Cause, type Effect, type EffectKey, type Habits } from "./effects.ts";
import * as F from "./formulas.ts";
import { chance } from "./hash.ts";
import { distance, neighbours } from "./hex.ts";
import type { Army, BuildingId, GameState, Good, Goods, HexKey, Power, Site, TraitId, Way } from "./types.ts";

// ---------- lookups ----------
export const sitesOf = (s: GameState, p: number) => Object.values(s.sites).filter((x) => x.owner === p);
export const armiesOf = (s: GameState, p: number) => s.armies.filter((a) => a.owner === p);
export const armyAt = (s: GameState, k: HexKey) => s.armies.find((a) => a.hex === k);
export const armyHomedAt = (s: GameState, k: HexKey) => s.armies.find((a) => a.home === k && a.hired === undefined);
/** The Extraction present in the ground: a Settlement's own bar or a Community's debt. */
export const extractionIn = (x: Site) => (x.tier === "settlement" ? x.bar : x.tier === "community" ? x.debt : 0);

/** An effect felt by a whole people, added up over their sites. */
export const realm = (s: GameState, p: number, on: EffectKey) => { let t = 0; if (p >= 0) for (const k in s.sites) { const x = s.sites[k]; if (x.owner === p && (x.buildings.length || x.legacies)) t += extra(on, x); } return t; };

// ---------- neighbour effects ----------
/** `wall` is a rival keeping the water, `garden` a City's gardens drinking it, and `fumes` a trade that stinks whatever the bar. */
export interface PollutionSource { from: HexKey; cut: number; via: "neighbour" | "canal" | "aquifer" | "wall" | "garden" | "fumes" }

/** How much of its fouling reaches the other sites of its own people: 1 unless a custom eases it. */
export const easing = (s: GameState, x: Site) => causes("foul", x, habitsOf(s, x.owner), extractionIn(x) / 100).filter((c) => c.kind === "custom").reduce((m, c) => m * c.times, 1);

export function pollutionSources(s: GameState, k: HexKey): PollutionSource[] {
  const out: PollutionSource[] = [];
  const spot = s.map.hexes[k].spot!, at = s.sites[k] as Site | undefined;
  for (const src of Object.values(s.sites)) {
    if (src.key === k) continue;
    if (src.buildings.length && !src.wreck) {
      if (at && at.tier !== "city" && spot.aquifer !== undefined && s.map.hexes[src.key].spot!.aquifer === spot.aquifer) {
        if (src.owner !== at.owner) { const w = -extra("rivalWells", src); if (w > 0) out.push({ from: src.key, cut: w, via: "wall" }); }
        const d = extra("drinks", src); if (d > 0) out.push({ from: src.key, cut: d, via: "garden" });
      }
      const f = extra("fumes", src); if (f > 0 && distance(src.key, k) === 1) out.push({ from: src.key, cut: f, via: "fumes" });
    }
    // Whether it can reach at all comes first: this runs for every pair of sites, many times a turn.
    const other = s.map.hexes[src.key].spot!;
    if (src.type === "oasis" ? other.aquifer !== spot.aquifer : src.type === "canal" ? other.canal !== spot.canal : distance(src.key, k) !== 1) continue;
    const dirt = extractionIn(src);
    if (dirt < 40 && src.type !== "oasis") continue; // nothing fouls this early, whatever its vein or buildings
    const over = dirt - F.foulsFrom(src, habitsOf(s, src.owner));
    if (src.type === "oasis" ? s.sites[k]?.tier !== "city" : over <= 0) continue;
    // A people's own customs can soften what its sites do to each other.
    const soft = src.owner >= 0 && s.sites[k]?.owner === src.owner ? easing(s, src) : 1;
    if (src.type === "oasis") {
      if (s.sites[k]?.tier === "city" && other.aquifer === spot.aquifer && spot.aquifer !== undefined) {
        const cut = extractionIn(src) * C.aquifer.cityCultureCutPerPoint * soft;
        if (cut > 0) out.push({ from: src.key, cut, via: "aquifer" });
      }
    } else {
      const per = C.pollution.cutPerPoint * mod("foul", src) * soft;
      if (src.type === "canal") {
        const gap = (spot.order ?? -1) - other.order!;
        if (spot.canal === other.canal && gap > 0 && gap <= C.pollution.canalReach + extra("canalReach", src)) out.push({ from: src.key, cut: over * per, via: "canal" });
      } else if (distance(src.key, k) === 1) {
        out.push({ from: src.key, cut: over * per, via: "neighbour" });
      }
    }
  }
  return out;
}
/** What is left of it once a site's own defences have done their work. */
export const shielded = (s: GameState, k: HexKey) => { const x = s.sites[k]; return x ? mod("fouledBy", x) * Math.max(0, 1 + realm(s, x.owner, "cleanAll")) : 1; };
export function pollutionCut(s: GameState, k: HexKey): number {
  const all = pollutionSources(s, k).reduce((a, x) => a + x.cut, 0);
  return all > 0 ? Math.min(C.pollution.maxCut, all) * shielded(s, k) : 0;
}

export const seepFrom = (x: Site) => extractionIn(x) * C.aquifer.seepPerPoint * mod("draws", x);
/** Extraction pushed into an oasis each turn by the others on its aquifer. */
export function seepInto(s: GameState, k: HexKey): number {
  const a = s.map.hexes[k].spot?.aquifer;
  if (a === undefined) return 0;
  return Object.values(s.sites)
    .filter((x) => x.key !== k && s.map.hexes[x.key].spot!.aquifer === a)
    .reduce((t, x) => t + seepFrom(x), 0);
}
/** Turns until the river next floods; 0 means at the end of this turn. */
export const turnsToFlood = (turn: number) => (C.flood.period - (turn % C.flood.period)) % C.flood.period;

/** The flood that is coming, as a place in the list of strengths. Settled in advance, so an oracle can see it. */
export function floodLevel(s: GameState, turn: number): number {
  const r = chance(s.seed, "flood", turn);
  let i = 0, acc = C.flood.chances[0] as number;
  while (r > acc && i < C.flood.strengths.length - 1) acc += C.flood.chances[++i];
  return i;
}
const nearest = (s: GameState, x: Site) => sitesOf(s, x.owner).filter((y) => y.key !== x.key && y.tier === "community").sort((a, b) => distance(a.key, x.key) - distance(b.key, x.key) || (a.key < b.key ? -1 : 1))[0];
/** Unity a turn that a Community gets from others, and why. */
export function lifts(s: GameState, x: Site): { label: string; amount: number }[] {
  if (x.tier !== "community" || x.owner < 0) return [];
  const out = causes("lift", x, []).map((c) => ({ label: c.label, amount: counted(s, x, c).amount }));
  for (const y of sitesOf(s, x.owner)) if (y.buildings.length && y.key !== x.key) { const m = extra("matchmaking", y); if (m > 0 && nearest(s, y)?.key === x.key) out.push({ label: `Marriage fairs in ${y.name}`, amount: m }); }
  return out.filter((l) => l.amount > 0);
}
/** What your other places do for a Community's old Extraction, and how much faster it drains for it. */
export const clearers = (s: GameState, x: Site) => (x.tier !== "community" || x.owner < 0 || !x.debt ? [] : sitesOf(s, x.owner).filter((y) => y.buildings.length && distance(y.key, x.key) <= C.peoples.farhavid.spreads.within).flatMap((y) => causes("clears", y, []).map((c) => ({ label: `${c.label} in ${y.name}`, by: c.by * c.at }))).slice(0, 1));
export const clearing = (s: GameState, x: Site) => clearers(s, x).reduce((t, c) => t * (1 + c.by), 1);
export const liftOf = (s: GameState, x: Site) => lifts(s, x).reduce((t, l) => t + l.amount, 0);

// ---------- what buildings and memories give ----------
export function count(s: GameState, x: Site, c: Count): number {
  const near = (k: HexKey) => !c.within || distance(k, x.key) <= c.within;
  switch (c.of) {
    case "sites": return sitesOf(s, x.owner).filter((y) => y.key !== x.key && near(y.key)).length;
    case "cities": return sitesOf(s, x.owner).filter((y) => y.key !== x.key && y.tier === "city" && near(y.key)).length;
    case "communities": return sitesOf(s, x.owner).filter((y) => y.key !== x.key && y.tier === "community" && near(y.key)).length;
    case "kinds": return new Set(sitesOf(s, x.owner).map((y) => y.type)).size;
    case "gifts": return giftsAt(x);
    case "sacked": return s.stats.conquests.filter((q) => q.owner === x.owner && q.kind === "sack").length;
    case "downstream": { const at = s.map.hexes[x.key].spot!; return at.canal === undefined ? 0 : Object.keys(s.sites).filter((k) => { const o = s.map.hexes[k].spot!; return o.canal === at.canal && o.order! > at.order!; }).length; }
    case "rivalArmies": return s.armies.filter((a) => a.owner !== x.owner && near(a.hex)).length;
    case "chronicle": return chronicle(s, x).length;
  }
}
const TOLD = new Set(["advance", "found", "occupy", "sack", "secede", "build", "card", "song", "repair"]);
/** The written history of a place: what was founded, finished, suffered and taken there. */
export const chronicle = (s: GameState, x: Site) => s.events.filter((e) => e.hex === x.key && TOLD.has(e.kind));
/** An amount, times whatever it counts. */
export function counted(s: GameState, x: Site, c: Cause): { amount: number; n: number | null; full: number } {
  const n = c.e.per ? count(s, x, c.e.per) : null, full = c.by * c.at * (n ?? 1);
  return { amount: c.e.cap !== undefined ? Math.min(c.e.cap, full) : full, n, full };
}
export interface Give { good: Gives; amount: number; cause: Cause; n: number | null; full: number }
/** Everything its buildings and memories hand over each turn. Below zero, what they need to keep going. */
export function gives(s: GameState, x: Site, turn = s.turn): Give[] {
  if (x.wreck || x.fief || x.owner < 0 || (!x.buildings.length && !x.legacies)) return [];
  const out: Give[] = causes("give", x, []).map((cause) => ({ good: cause.e.good!, cause, ...counted(s, x, cause) }));
  for (const cause of causes("windfall", x, [])) { const amount = Math.round(cause.by * chance(s.seed, x.key, turn) * 10) / 10; out.push({ good: "gold", amount, cause, n: null, full: cause.by }); }
  for (const cause of causes("oldGood", x, [])) { const good = C.siteTypes[x.type].good, amount = cause.by * (good === "gold" ? 0.5 : 1); out.push({ good, amount, cause, n: null, full: amount }); }
  for (const cause of causes("drinks", x, [])) if (s.map.hexes[x.key].spot!.aquifer === undefined) out.push({ good: "grain", amount: -C.slots.dryCost, cause, n: null, full: -C.slots.dryCost });
  return out;
}
/** What a building gives once, on the turn it is finished. */
export const boons = (s: GameState, x: Site, id: BuildingId): { good: Gives; amount: number; n: number | null }[] =>
  plan(id).effects.filter((e) => e.on === "now").map((e) => {
    const n = e.per ? count(s, x, e.per) : null, full = e.by * (n ?? 1) * (id === "monument" ? mod("monumentCulture", x) : 1);
    return { good: e.good!, amount: e.cap !== undefined ? Math.min(e.cap, full) : full, n };
  });
/** Everything a site's finished buildings need each turn to keep working. */
export function upkeep(s: GameState, x: Site): Line[] {
  const rate = upkeepRate(x), out: Line[] = rate && !x.wreck ? [{ good: "materials", amount: rate, label: `${x.name} upkeep`, hex: x.key, key: `calc:upkeep:${x.key}` }] : [];
  gives(s, x.idle ? { ...x, idle: false } : x).forEach((g, i) => { if (g.amount < 0) out.push({ good: g.good as Good, amount: -g.amount, label: `${x.name} ${low(g.cause.label)}`, hex: x.key, key: `calc:give:${x.key}:${i}` }); });
  return out;
}
const low = (t: string) => t[0].toLowerCase() + t.slice(1);

// ---------- armies ----------
export const strengthOf = (s: GameState, a: Army) =>
  C.army.baseStrength * a.health * F.armyMultiplier(a.unity) * (a.force ?? 1) * (s.sites[a.home] && a.hired === undefined ? mod("army", s.sites[a.home]) : 1);
/** Sites nearby whose beacons call help to this one. */
export const watchers = (s: GameState, x: Site) => (x.owner < 0 ? [] : sitesOf(s, x.owner).filter((y) => y.key !== x.key && y.buildings.length > 0 && distance(y.key, x.key) <= C.slots.guardRange && extra("guards", y) > 0));
/** What makes a site's walls stronger or weaker, as shares that add up. */
export function ramparts(s: GameState, x: Site): { parts: { label: string; by: number }[]; full: number; by: number } {
  const parts = causes("defence", x, habitsOf(s, x.owner)).filter((c) => Math.abs(c.by * c.at) > 0.004).map((c) => ({ label: c.label, by: c.by * c.at }));
  for (const y of watchers(s, x)) parts.push({ label: `Signal Fires in ${y.name}`, by: extra("guards", y) });
  const full = parts.reduce((t, p) => t + p.by, 0);
  return { parts, full, by: Math.max(C.war.wallsLeast, Math.min(C.war.wallsMost, full)) };
}
export function siteDefence(s: GameState, x: Site): number {
  const base = C.combat.siteDefence[x.tier] * (1 + ramparts(s, x).by);
  return x.tier === "community" ? base * F.armyMultiplier(x.bar) : x.wreck ? base / 2 : base;
}
// ---------- war ----------
export type Kind = "sappers" | "levy" | "barge" | "camel" | "riders" | "castle" | "steppe";
export const POWER_KIND = ["castle", "steppe"] as const;
/** Who an invader answers to, in place of a player. */
export const ownerOf = (w: Power) => -2 - w;
export const powerOf = (owner: number): Power | null => (owner === -2 ? 0 : owner === -3 ? 1 : null);
/** The one enemy hired soldiers won't face: their own people. */
export const unwilling = (a: Army, owner: number | undefined) => a.hired !== undefined && owner === ownerOf(a.hired);
/** What an army is like depends on where its people live. */
export const kindOf = (s: GameState, a: Army): Kind => {
  const h = s.sites[a.home], w = a.power ?? a.hired;
  if (w !== undefined) return POWER_KIND[w];
  return h?.traits?.includes("pasture") ? "riders" : ({ mine: "sappers", floodplain: "levy", canal: "barge", oasis: "camel" } as const)[h?.type ?? "mine"];
};
/** What a player has from a power since its last visit. */
export const dealOf = (s: GameState, p: number, w: Power) => { const d = s.powers?.deals[w]; return d && d.by === p ? d : null; };
/** Moves it starts its turn with. Look-outs of a rival nearby slow it down. */
export const movesOf = (s: GameState, a: Army) => Math.max(1, (a.power ?? a.hired) !== undefined ? C.powers.kinds[POWER_KIND[(a.power ?? a.hired)!]].moves + (a.job?.kind === "second" ? 1 : 0) : C.army.moves + (kindOf(s, a) === "riders" ? 1 : 0) + steps("moves", s.sites[a.home])
  + wide("moves", habitsOf(s, a.owner)) + (dealOf(s, a.owner, 1)?.kind === "trade" ? C.powers.moves : 0)
  - (Object.values(s.sites).some((x) => x.buildings.length > 0 && x.owner >= 0 && x.owner !== a.owner && distance(x.key, a.hex) <= C.slots.guardRange && has("slowsFoes", x)) ? 1 : 0));
/** What it has left of its Unity when it comes against a place. */
export const unityAgainst = (s: GameState, a: Army, to: HexKey) => (a.siege === to || !s.sites[to] ? a.unity : Math.max(0, a.unity - extra("awe", s.sites[to]) - kinship(s, a, to)));
/** The Unity it costs an army to march on people of its own creed. */
export const kinship = (s: GameState, a: Army, to: HexKey) => { const c = s.sites[a.home]?.creed, x = s.sites[to]; return c !== undefined && x?.creed === c && x.owner !== a.owner ? C.faith.creed.kin : 0; };
/** How much of its creed a place still lives by: all of it in a Community, less in a City the richer it grows. */
export const zealOf = (x: Site) => (x.creed === undefined ? 0 : x.tier === "community" ? x.bar / 100 : x.tier === "city" ? Math.max(0, 1 - x.bar / C.faith.creed.emptyAt) : 0);
/** What a creed is worth to an army from there: nothing once its home has grown rich. */
export const fervour = (x: Site) => (x.creed === undefined || x.tier === "settlement" ? 0 : x.tier === "community" ? 1 : zealOf(x));
/** What armies side by side have of a shared creed: nothing unless all of them follow the same one. */
export const shared = (s: GameState, by: Army[]) => { const h = by.map((a) => s.sites[a.home]); return by.length > 1 && h.every((x) => x?.creed !== undefined && x.creed === h[0].creed) && by.every((a) => a.hired === undefined) ? Math.min(...h.map(fervour)) : 0; };
/** Strength a host keeps, or gains if its armies believe the same. */
export const hostOrder = (s: GameState, by: Army[]) => C.war.hostOrder + (C.faith.creed.order - C.war.hostOrder) * shared(s, by);
/** Unity each army of a host loses in a fight, and each turn in camp. */
export const quarrelOf = (s: GameState, by: Army[]) => C.war.hostQuarrel * (by.length - 1) * (1 - shared(s, by));
export const campToll = (s: GameState, by: Army[]) => C.war.siegeUnity + C.war.siegeQuarrel * Math.max(0, by.length - 1) * (1 - shared(s, by));
export interface Factor { label: string; times: number }
/** Everything that makes an army stronger or weaker in one particular fight. */
export function fightFactors(s: GameState, a: Army, to: HexKey, attacking: boolean): Factor[] {
  const W = C.war, k = kindOf(s, a), u = (attacking ? unityAgainst(s, a, to) : a.unity) / 100, t = s.map.hexes[to].terrain, out: Factor[] = [];
  const add = (label: string, by: number) => { if (Math.abs(by) > 0.004) out.push({ label, times: 1 + by }); };
  if (k === "levy") add("Field levy, many hands", W.kinds.levy * u);
  if (k === "castle" && s.sites[to] && attacking) add("Engines and ladders", C.powers.kinds.castle.siege);
  if (k === "steppe" && !s.sites[to]) add("Horse archers in the open", C.powers.kinds.steppe.open);
  if (attacking && s.sites[to]) add("A Name of Fear goes before them", wide("dread", habitsOf(s, a.owner)));
  if (k === "riders" && t === "sand" && !s.sites[to]) add("Horse riders on open sand", W.kinds.riders * u);
  if (s.sites[a.home]?.tier === "community" && keepsGod(s.sites[a.home]) && distance(to, a.home) <= C.faith.patron.within) add(`Under the eyes of ${GODS[s.sites[a.home].type].replace(/^The/, "the")}`, C.faith.patron.home);
  if (!attacking && a.siege) add("Behind the ditch of their camp", W.camp);
  if (!attacking) return out;
  if (t === "river" && s.map.hexes[a.hex].terrain !== "river" && k !== "barge" && !s.sites[to]?.traits?.includes("ford")) add("Crossing the river", W.river);
  const inside = s.sites[a.hex], foe = armyAt(s, to);
  if (inside?.owner === a.owner && foe?.siege === a.hex) add(`Sallying out of ${inside.name}`, extra("sortie", inside));
  add("The other side is hated", realm(s, s.sites[to]?.owner ?? foe?.owner ?? -1, "hated"));
  return out;
}
/** An army's strength in one particular fight. */
export const fightStrength = (s: GameState, a: Army, to: HexKey, attacking: boolean) =>
  fightFactors(s, a, to, attacking).reduce((m, f) => m * f.times, strengthOf(s, attacking ? { ...a, unity: unityAgainst(s, a, to) } : a));
export const walls = (x: Site) => C.war.wallsEmpty + (1 - C.war.wallsEmpty) * (x.stores ?? 1);
/** An army as it would stand in camp outside a place it can reach. */
export const encamped = (s: GameState, a: Army, to: HexKey): Army => (a.siege === to ? a : { ...a, hex: targets(s, a).get(to) ?? a.hex });
export const besiegers = (s: GameState, k: HexKey) => s.armies.filter((a) => a.siege === k);
/** Armies of the same owner standing beside the fight that will join it. */
export const helpers = (s: GameState, p: number, to: HexKey, lead: Army | undefined, attacking: boolean) =>
  s.armies.filter((a) => a.owner === p && !(attacking && unwilling(a, s.sites[to]?.owner ?? armyAt(s, to)?.owner)) && a.id !== lead?.id && !a.spent && a.hex !== to && distance(a.hex, to) === 1 && (!attacking || a.moves > 0));
export const together = (xs: number[], order: number) => xs.reduce((a, b) => a + b, 0) * (xs.length > 1 ? order : 1);
export function attackOf(s: GameState, lead: Army, to: HexKey, alone = false): { strength: number; armies: Army[] } {
  const armies = [lead, ...(alone || lead.spent ? [] : helpers(s, lead.owner, to, lead, true))];
  return { armies, strength: together(armies.map((a) => fightStrength(s, a, to, true)), hostOrder(s, armies)) };
}
export function defenders(s: GameState, k: HexKey): Army[] {
  const a = armyAt(s, k), x = s.sites[k], p = x?.owner ?? a?.owner ?? -1;
  if (p < 0) return a?.power !== undefined ? [a] : [];
  return [...(a ? [a] : []), ...(x && besiegers(s, k).length ? [] : helpers(s, p, k, a, false))]; // nobody gets in past a siege
}
export function defenceAt(s: GameState, k: HexKey, raid = false): number {
  const x = s.sites[k], hill = s.map.hexes[k].terrain === "hills" ? 1 + C.war.hill : 1;
  return (together(defenders(s, k).map((a) => fightStrength(s, a, k, false)), hostOrder(s, defenders(s, k))) * (x ? walls(x) : 1) + (x ? siteDefence(s, x) * walls(x) * (raid ? C.war.raidDefence : 1) : 0)) * hill;
}
/** Share of its stores a place would lose in a turn of siege. */
export function storesEaten(s: GameState, x: Site, by: Army[]): number {
  const W = C.war, base = x.tier === "city" ? W.storesCity + W.storesPerLuxury * x.bar : W.storesCommunity + W.storesPerUnity * x.bar;
  const sap = Math.max(0, ...by.map((a) => (kindOf(s, a) === "sappers" ? W.kinds.sappers * a.unity / 100 : 0)));
  return ((base + (armyAt(s, x.key) ? W.storesGarrison : 0)) * (1 + sap) * (1 + starver(s, by))) / (1 + extra("stores", x));
}
/** How much faster stores run out for besiegers who know how. */
export const starver = (s: GameState, by: Army[]) => Math.max(0, ...by.map((a) => wide("hungrier", habitsOf(s, a.owner))));
/** What a place defends itself with, if its garrison and stores were these. */
const standing = (s: GameState, x: Site, inside: Army[]) =>
  (together(inside.map((a) => fightStrength(s, a, x.key, false)), hostOrder(s, inside)) + siteDefence(s, x)) * walls(x) * (s.map.hexes[x.key].terrain === "hills" ? 1 + C.war.hill : 1);
/** The chance to take a place by storm after 0, 1, 2... more turns of siege, if nobody comes to help. */
export const siegeForecast = (s: GameState, by: Army[], x: Site, turns = 15): number[] => siegeSteps(s, by, x, turns).map((y) => y.chance);
/** One turn of a siege as it would be if nobody interferes. */
export interface SiegeStep { chance: number; attack: number; defence: number; stores: number; unity: number }
export function siegeSteps(s: GameState, by: Army[], x: Site, turns = 15): SiegeStep[] {
  const out: SiegeStep[] = [], eat = storesEaten(s, x, by), q = campToll(s, by), order = hostOrder(s, by);
  const mine = by.map((a) => ({ ...a, unity: unityAgainst(s, a, x.key), siege: x.key })), g = [armyAt(s, x.key)].filter((a) => a && a.owner === x.owner).map((a) => ({ ...a! }));
  for (let t = 0; t <= turns; t++) {
    const y = { ...x, stores: Math.max(0, (x.stores ?? 1) - eat * t) };
    const attack = together(mine.map((a) => fightStrength(s, a, x.key, true)), order), defence = standing(s, y, t ? g.filter((a) => a.health > 0.02) : defenders(s, x.key));
    out.push({ attack, defence, chance: winChance(attack, defence), stores: y.stores, unity: Math.min(...mine.map((a) => a.unity)) });
    for (const a of mine) { a.health -= attrition(s, a); a.unity = Math.max(0, a.unity - q); }
    for (const a of g) { if (y.tier === "city") a.unity = cityLife(y, a.unity, habitsOf(s, a.owner)); if (y.stores - eat <= 0) a.health -= C.army.unfedDamage; }
    if (mine.some((a) => a.unity <= 0 || a.health <= 0.1)) break;
  }
  return out;
}
export const tributeOf = (s: GameState, x: Site) => Math.min(s.players[x.owner]?.goods.gold ?? 0, C.war.tributeBills * (x.tier === "city" ? F.bill(x, habitsOf(s, x.owner)) : 10));
export const loot = (s: GameState, x: Site, p = -1): { good: Good; amount: number } => {
  const good: Good = x.tier === "city" ? "gold" : C.siteTypes[x.type].good, want = (x.tier === "city" ? x.bar * C.war.raidCityGold : siteOutputNow(s, x) * C.war.raidOutputTurns) * (1 + wide("raids", habitsOf(s, p)));
  return { good, amount: x.owner < 0 ? want : Math.min(want, s.players[x.owner].goods[good]) };
};
export const atPeace = (s: GameState, p: number, k: HexKey) => s.sites[k]?.truce?.with === p && s.sites[k].owner !== p;
/** How much faster or slower its kind tires. */
export const stamina = (s: GameState, a: Army) => (kindOf(s, a) === "camel" ? 1 + (C.war.kinds.camel * a.unity) / 100 : kindOf(s, a) === "levy" ? 1 + C.war.kinds.levyTiring : 1);
export function attrition(s: GameState, a: Army): number {
  if (s.sites[a.hex]?.owner === a.owner || a.blessed || a.power !== undefined || a.hired !== undefined) return 0;
  return distance(a.hex, a.home) * C.army.attritionPerHex * Math.max(0, 1 - a.unity / C.army.tirelessUnity) * stamina(s, a) * mod("tiring", s.sites[a.home], habitsOf(s, a.owner)) * (1 + C.faith.creed.tiring * fervour(s.sites[a.home]));
}
/** What a turn in a City leaves of a garrison's Unity. */
export const cityLife = (at: Site, unity: number, habits: Habits) => Math.max(0, unity - F.flush(unity) * mod("garrisonDrain", at, habits));
export const cityPay = (s: GameState, home: Site) => (C.army.cityPayBase + C.army.cityPayPerLuxury * home.bar) * mod("cityPay", home, habitsOf(s, home.owner)) * mod("armyUpkeep", home);
export function armyPay(s: GameState, a: Army): { good: Good; amount: number } {
  const home = s.sites[a.home];
  if (a.hired !== undefined) return { good: "gold", amount: C.powers.hire.pay };
  return home.tier === "city"
    ? { good: "gold", amount: cityPay(s, home) }
    : { good: "grain", amount: home.tier === "settlement" ? 0 : C.army.grainUpkeep * mod("armyUpkeep", home, habitsOf(s, a.owner)) }; // granted land feeds its own army
}
/** Health an army gets back in a turn at home. */
export const healing = (s: GameState, a: Army) => C.army.healPerTurn * mod("heal", s.sites[a.home]) * (1 + realm(s, a.owner, "healAll"));
export const regained = (home: Site) => C.army.unityPerTurnAtHome * mod("homeUnity", home);
/** Rules of a people's own, beyond their effects. */
const own = (s: GameState, p: number) => { const id = s.players[p]?.people; return id ? (C.peoples[id] as { spreads?: { share: number; within: number }; capital?: { luxury: number; gold: number }; grants?: { growth: number; most: number }; obelisk?: { from: number; bar: number; materials: number; culture: number; less: number }; plants?: { cost: number; unity: number; settle: number }; bought?: { gold: number; health: number; unity: number }; seizes?: boolean; keepsUnity?: number; holdTurns?: number }) : {}; };
/** Where part of a site's debt would go if it advanced now: to sites nearby still in the tier it leaves. */
export function spread(s: GameState, x: Site): { to: Site[]; share: number } {
  const r = own(s, x.owner).spreads, to = r && x.tier !== "city" ? sitesOf(s, x.owner).filter((y) => y.key !== x.key && y.tier === x.tier && y.bar < 100 && distance(y.key, x.key) <= r.within) : [];
  return { to, share: to.length ? r!.share : 0 };
}
export const capitalOf = (s: GameState, p: number) => own(s, p).capital;
export const grantsLand = (s: GameState, p: number) => own(s, p).grants;
/** The next obelisk here: what it takes and what it gives. Null for a people who raise none. */
export function obelisk(s: GameState, x: Site): { from: number; bar: number; materials: number; culture: number } | null {
  const o = own(s, x.owner).obelisk;
  return o ? { from: o.from, bar: o.bar * mod("hauling", x), materials: o.materials * mod("obeliskCost", x, habitsOf(s, x.owner)), culture: o.culture - o.less * (x.obelisks ?? 0) } : null;
}
/** Materials to found something on a spot. */
export const priceOf = (s: GameState, p: number, a: { site?: HexKey; as?: "community" }) => Math.round(foundingCost(s, p, a.site) * (a.as ? plants(s, p) : 1));
/** The most Unity an army can regain at home. */
export const unityCap = (a: Army, home: Site) => (home.tier === "community" ? home.bar : home.tier === "settlement" ? a.granted ?? 0 : 0);
/** How many times the usual price a Community founded outright costs, for a people who can. */
export const plants = (s: GameState, p: number) => own(s, p).plants?.cost ?? 0;
/** Share of its Unity an army keeps once it has taken a place. */
export const keepsUnity = (s: GameState, p: number) => own(s, p).keepsUnity ?? 0;
/** What the rest turns into where it was spent: the place's own debt, or a Community's resentment. */
export const leavesBehind = (s: GameState, p: number, x: Site): "debt" | "resent" | null => (x.tier === "settlement" || !keepsUnity(s, p) ? null : x.tier === "community" && C.peoples.jundari.community === "resentment" ? "resent" : "debt");
/** Turns an army must stay in a place it took. */
export const holdTurns = (s: GameState, p: number) => own(s, p).holdTurns ?? C.war.holdTurns;
/** Whether its unpaid armies take the City they serve. */
export const seizes = (s: GameState, p: number) => !!own(s, p).seizes;
/** What a new army costs here and what it is like on its first day. */
export function recruits(s: GameState, x: Site): { good: "gold" | "grain"; cost: number; health: number; unity: number; bought: boolean } {
  const b = x.tier === "city" ? own(s, x.owner).bought : undefined;
  const habits = habitsOf(s, x.owner), less = mod("raiseCost", x, habits), school = x.tier === "city" ? wide("cityDrill", habits) : 0;
  return b ? { good: "gold", cost: b.gold * less, health: b.health, unity: Math.min(100, Math.max(x.debt, b.unity + extra("drill", x) + school)), bought: true }
    : { good: x.tier === "city" ? "gold" : "grain", cost: C.army.raiseCost * less, health: startHealth(s, x), unity: x.tier === "city" ? Math.min(100, x.debt + school) : x.bar, bought: false };
}
export const startHealth = (s: GameState, x: Site) => Math.min(1, C.army.startHealth * mod("raiseHealth", x, habitsOf(s, x.owner)));

const hostile = (s: GameState, p: number, k: HexKey) => {
  const a = armyAt(s, k), x = s.sites[k];
  return (a && a.owner !== p) || (x && x.owner !== p) || false;
};
/** Hexes an army can stand on this turn, with the moves used. */
export function reachable(s: GameState, a: Army): Map<HexKey, number> {
  const cost = new Map<HexKey, number>([[a.hex, 0]]);
  let edge = [a.hex];
  for (let m = 1; m <= a.moves; m++) {
    const nextEdge: HexKey[] = [];
    for (const k of edge) for (const n of neighbours(k)) {
      const h = s.map.hexes[n];
      if (!h || h.terrain === "mountain" || cost.has(n) || hostile(s, a.owner, n)) continue;
      cost.set(n, m); nextEdge.push(n);
    }
    edge = nextEdge;
  }
  for (const k of [...cost.keys()]) if (k !== a.hex && armyAt(s, k)) cost.delete(k);
  return cost;
}
/** Hostile hexes the army can strike this turn, with the hex it strikes from. */
export function targets(s: GameState, a: Army): Map<HexKey, HexKey> {
  const out = new Map<HexKey, HexKey>();
  if (a.moves < 1) return out;
  for (const [k, used] of [...reachable(s, a)].sort((x, y) => x[1] - y[1])) {
    if (used >= a.moves) continue;
    for (const n of neighbours(k)) if (s.map.hexes[n] && hostile(s, a.owner, n) && !out.has(n)) out.set(n, k);
  }
  return out;
}

// ---------- battle ----------
/** `m` is how much harder the ground makes it. */
export const battleLoss = (loser: number, winner: number, m = 1) =>
  Math.min(0.95, m * C.combat.lossScale * Math.pow(Math.min(1, loser / winner), C.combat.lossExponent));

export function winChance(atk: number, def: number): number {
  const n = 24, L = C.combat.luck;
  let wins = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = atk * (1 - L + (2 * L * (i + 0.5)) / n), d = def * (1 - L + (2 * L * (j + 0.5)) / n);
    if (a > d) wins++;
  }
  return wins / (n * n);
}

/** How much more of their men attackers lose at a place. */
export const toll = (s: GameState, x: Site | null | undefined) => (x ? mod("attackerLoss", x, habitsOf(s, x.owner)) : 1);
export interface Outcome { culture: number; armyUnity: number; luxuryAfter: number }
export interface BattlePreview {
  from: HexKey; attack: number; defence: number; chance: number; healthAfter: number;
  site: Site | null; canOccupy: boolean; canSack: boolean; sackBan: string | null;
  occupy: Outcome | null; sack: Outcome | null;
  /** Who fights, and the Unity the first of them has once the fighting is over. */
  armies: number[]; unity: number;
}
export function outcome(site: Site, unity: number, choice: "occupy" | "sack", p: number, keeps = 0): Outcome {
  if (site.tier !== "city") {
    return { culture: 0, armyUnity: unity * (1 - C.combat.seizeUnityLoss * (1 - keeps)), luxuryAfter: 0 };
  }
  const k = C.conquest;
  const lux = site.bar * (choice === "sack" ? k.sackLuxuryLoss : k.occupyLuxuryLoss);
  const lost = unity * (choice === "sack" ? k.sackUnityLoss : k.occupyUnityLoss * (1 - keeps));
  const paid = site.secededFrom !== p || k.formerOwnerPayout;
  return { culture: paid ? F.conquestCulture(lux, lost) * (choice === "sack" ? k.sackPayout * mod("prize", site) : 1) : 0, armyUnity: unity - lost, luxuryAfter: site.bar - lux };
}
export function sackBan(site: Site, p: number): string | null {
  if (site.tier !== "city") return "Only Cities can be sacked.";
  if (site.owner === p) return "You can't sack your own City.";
  if (site.secededFrom === p && !C.conquest.formerOwnerMaySack) return "It seceded from you, so you can retake it but not sack it.";
  if (site.wreck) return "It is already in ruins.";
  return null;
}
export function previewBattle(s: GameState, a: Army, to: HexKey, { alone = false, raid = false } = {}): BattlePreview | null {
  const from = targets(s, a).get(to);
  if (!from) return null;
  const by = attackOf(s, { ...a, hex: from }, to, alone), unity = Math.max(0, unityAgainst(s, a, to) - quarrelOf(s, by.armies));
  const attack = by.strength, defence = defenceAt(s, to, raid), site = s.sites[to] ?? null;
  const ban = site ? sackBan(site, a.owner) : "There is no City here.";
  return {
    from, attack, defence, chance: winChance(attack, defence), healthAfter: a.health * (1 - battleLoss(defence, attack, toll(s, site))),
    site, canOccupy: !!site, canSack: !!site && !ban, sackBan: ban, armies: by.armies.map((y) => y.id), unity,
    occupy: site ? outcome(site, unity, "occupy", a.owner, keepsUnity(s, a.owner)) : null,
    sack: site && !ban ? outcome(site, unity, "sack", a.owner) : null,
  };
}

// ---------- the ledger: next turn's income and expenses ----------
export interface Line { good: Good; amount: number; label: string; hex?: HexKey; city?: boolean; /** The tooltip with its working, where the label alone doesn't say. */ key?: string }
export interface Ledger {
  income: Line[]; expenses: Line[];
  net: Goods; after: Goods;
  culture: number; ideas: number; faith: number;
  /** Culture that isn't made by Cities themselves, already counted above. */
  kin: number; works: number;
  cityPay: Record<HexKey, "full" | "lent" | "defunded" | "forced" | "unpaid">;
  unpaidArmies: number[]; unfedArmies: number[];
  unpaidTrouble: HexKey[]; paidRepairs: HexKey[];
  /** Sites whose buildings can't be kept up, work that is paid for, work that waits, and debts repaid. */
  idle: HexKey[]; building: Record<HexKey, BuildingId[]>; waiting: { hex: HexKey; id: BuildingId }[]; repaid: HexKey[];
  /** Cities whose temple is paid for. */
  temples: HexKey[];
  /** Sites whose people go without, grain eaten by sites and armies, and grain lost to rot. */
  hungry: HexKey[]; eaten: number; spoiled: number;
}

/** Exactly what the end of this turn will do to a player's stores. resolveTurn applies this same object. */
export function ledger(s: GameState, p: number): Ledger {
  const have: Goods = { ...s.players[p].goods };
  const L: Ledger = {
    income: [], expenses: [], net: { grain: 0, materials: 0, gold: 0 }, after: have, culture: 0, ideas: 0, faith: 0, temples: [], kin: 0, works: 0, idle: [], building: {}, waiting: [], repaid: [],
    cityPay: {}, unpaidArmies: [], unfedArmies: [], unpaidTrouble: [], paidRepairs: [], hungry: [], eaten: 0, spoiled: 0,
  };
  const shut = new Set(s.armies.map((a) => a.siege).filter(Boolean) as HexKey[]);
  const earn = (l: Line) => { if (l.amount > 0) { L.income.push(l); have[l.good] += l.amount; L.net[l.good] += l.amount; } };
  const pay = (l: Line) => { if (l.amount > 0) L.expenses.push(l); have[l.good] = Math.max(0, have[l.good] - l.amount); L.net[l.good] -= l.amount; };
  const afford = (l: Line) => have[l.good] + 1e-9 >= l.amount;

  const mine = sitesOf(s, p), habits = habitsOf(s, p), share = (x: Site) => C.defund.payShare * mod("defundShare", x, habits);
  for (const x of mine) {
    if (shut.has(x.key)) { L.kin += F.kinCulture(x, habits); continue; } // nothing gets out past a siege
    const out = siteOutputNow(s, x);
    earn({ good: C.siteTypes[x.type].good, amount: out, label: x.name, hex: x.key });
    for (const y of landYield(s, x, out)) earn({ good: y.good, amount: y.amount, label: y.label, key: y.key, hex: x.key });
    L.faith += F.faith(x);
    gives(s, x).forEach((g, i) => { if (g.amount > 0 && g.good !== "culture" && g.good !== "ideas") earn({ good: g.good as Good, amount: g.amount, label: `${x.name} ${low(g.cause.label)}`, hex: x.key, key: `calc:give:${x.key}:${i}` }); });
    L.kin += F.kinCulture(x, habits);
  }

  // Grain goes to Communities, then armies, then Cities, the smallest appetite first. Whoever can't be fed eats what is left.
  const eat = (l: Line) => { const fed = afford(l), amount = fed ? l.amount : have.grain; pay({ ...l, amount }); L.eaten += amount; return fed; };
  const feed = (tier: Site["tier"]) => {
    for (const x of mine.filter((y) => y.tier === tier && F.appetite(y, habits) > 0).sort((a, b) => a.bar - b.bar))
      if (!eat({ good: "grain", amount: F.appetite(x, habits), label: `${x.name} people`, hex: x.key })) L.hungry.push(x.key);
  };
  feed("community");
  for (const a of armiesOf(s, p)) {
    const w = armyPay(s, a);
    if (w.good === "grain" && !eat({ ...w, label: a.name, hex: a.hex })) L.unfedArmies.push(a.id);
  }
  feed("city");

  // Then Cities' gold: the largest bill is defunded first when money runs short.
  const cities = mine.filter((x) => x.tier === "city" && !x.wreck).sort((a, b) => b.bar - a.bar);
  for (const x of cities) if (x.loan?.left) {
    const l: Line = { good: "gold", amount: x.loan.each, label: `${x.name} moneylenders`, hex: x.key, key: `calc:loan:${x.key}` };
    if (afford(l)) { pay(l); L.repaid.push(x.key); }
  }
  const due = (x: Site) => {
    const st = L.cityPay[x.key];
    return st === "lent" ? 0 : st === "full" ? F.bill(x, habits) : st === "unpaid" ? 0 : F.bill(x, habits) * share(x);
  };
  for (const x of cities) L.cityPay[x.key] = x.defunded ? "defunded" : "full";
  const total = () => cities.reduce((t, x) => t + due(x), 0);
  for (const x of cities) if (total() > have.gold + 1e-9 && L.cityPay[x.key] === "full" && has("lender", x) && !x.loan?.left && (x.loan?.ready ?? 0) <= s.turn) L.cityPay[x.key] = "lent";
  for (const x of cities) if (total() > have.gold + 1e-9 && L.cityPay[x.key] === "full") L.cityPay[x.key] = "forced";
  for (const x of cities) if (total() > have.gold + 1e-9) L.cityPay[x.key] = "unpaid";
  for (const x of cities) {
    const st = L.cityPay[x.key];
    pay({ good: "gold", amount: due(x), label: `${x.name} ${st === "full" ? "Luxury" : st === "lent" ? "(put off)" : "(defunded)"}`, hex: x.key, city: true });
    if (st === "full" || st === "lent") {
      L.culture += F.cityCulture(x, pollutionCut(s, x.key), habits) * (L.hungry.includes(x.key) ? C.food.hungryCulture : 1) * siegeShare(s, x);
      L.ideas += F.ideas(x, habits);
    }
  }
  for (const a of armiesOf(s, p)) {
    const w = armyPay(s, a), line: Line = { ...w, label: a.name, hex: a.hex };
    if (w.good !== "gold") continue;
    if (afford(line)) pay(line); else L.unpaidArmies.push(a.id);
  }
  for (const x of mine) {
    if (x.trouble > 0) {
      const line: Line = { good: x.tier === "settlement" ? "materials" : "grain", amount: F.troubleCost(x.trouble, F.bite(x, habits)), label: `${x.name} ${x.tier === "settlement" ? "repairs" : "feuds"}`, hex: x.key };
      if (afford(line)) pay(line); else L.unpaidTrouble.push(x.key);
    }
    if (x.wreck > 0) {
      const line: Line = { good: "materials", amount: repairCost(s, x), label: `${x.name} rebuilding`, hex: x.key };
      if (afford(line)) { pay(line); L.paidRepairs.push(x.key); }
    }
  }
  for (const x of mine) {
    const need = upkeep(s, x), by = { grain: 0, materials: 0, gold: 0 };
    for (const l of need) by[l.good] += l.amount;
    if (need.length && (["grain", "materials", "gold"] as const).some((g) => by[g] > have[g] + 1e-9)) L.idle.push(x.key); else need.forEach(pay);
    const fine = x.tier !== "city" || L.cityPay[x.key] === "full" || L.cityPay[x.key] === "lent";
    if (fine) for (const g of gives(s, x)) if (g.good === "culture") L.works += g.amount;
    if (fine) L.works += fameOf(s, x);
    const T = C.faith.patron.temple, rite: Line = { good: "gold", amount: T.gold, label: `${x.name} temple`, hex: x.key, key: `calc:temple:${x.key}` };
    if (x.temple && fine && !x.wreck && x.tier === "city" && keepsGod(x) && afford(rite)) { pay(rite); L.temples.push(x.key); L.works += T.culture; }
  }
  for (const x of mine) for (const w of x.works ?? []) {
    const line: Line = { good: plan(w.id).good, amount: installment(w), label: `${x.name}, building ${low(plan(w.id).name)}`, hex: x.key, key: `calc:work:${x.key}:${w.id}` };
    if (afford(line)) { pay(line); (L.building[x.key] ??= []).push(w.id); } else L.waiting.push({ hex: x.key, id: w.id });
  }
  L.culture += L.kin + L.works;
  const over = have.grain - C.food.storeLimit;
  if (over > 0) { L.spoiled = over * C.food.spoilage; pay({ good: "grain", amount: L.spoiled, label: "Spoiled in store" }); }
  return L;
}

// ---------- the market ----------
export type Traded = "grain" | "materials";
export const glut = (s: GameState, g: Traded) => s.market?.[g] ?? 0;
/** What better markets at home add to every sale, as a share. */
export const haggling = (s: GameState, p: number) => Math.min(0.5, realm(s, p, "sellPrice")) + wide("sellPrice", habitsOf(s, p)) + (dealOf(s, p, 0)?.kind === "trade" ? C.powers.sell : 0);
/** How many times the selling price a people pays. */
export const markup = (s: GameState, p: number) => C.trade.buyMarkup * (1 + wide("buyPrice", habitsOf(s, p)));
export const saleGold = (s: GameState, g: Traded, n: number, p = 0) => F.saleGold(glut(s, g), n) * (1 + haggling(s, p));
export const buyGold = (s: GameState, g: Traded, n: number, p = 0) => F.buyGold(glut(s, g), n, markup(s, p));
/** The most of a good that `gold` will buy. */
export function affordable(s: GameState, g: Traded, gold: number, p = 0): number {
  let lo = 0, hi = 5000;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (buyGold(s, g, mid, p) <= gold) lo = mid; else hi = mid; }
  return lo;
}
export const siteOutputNow = (s: GameState, x: Site) => F.siteOutput(x, x.tier === "city" ? 0 : pollutionCut(s, x.key), habitsOf(s, x.owner));
export const billOf = (s: GameState, x: Site) => F.bill(x, habitsOf(s, x.owner));
/** What gets made in a City cut off by a siege. */
export const siegeShare = (s: GameState, x: Site) => (besiegers(s, x.key).length ? C.war.siegeCulture : 1);
export const cultureOf = (s: GameState, x: Site) => F.cityCulture(x, pollutionCut(s, x.key), habitsOf(s, x.owner));
export const mealOf = (s: GameState, x: Site) => F.appetite(x, habitsOf(s, x.owner));
export const biteOf = (s: GameState, x: Site) => F.bite(x, habitsOf(s, x.owner));
// ---------- an empty treasury ----------
/** Cities the gold can't cover at the end of this turn. */
export const shortOf = (s: GameState, p: number): HexKey[] => { const pay = ledger(s, p).cityPay; return Object.keys(pay).filter((k) => pay[k] === "forced" || pay[k] === "unpaid"); };
export const stripGold = (x: Site) => x.bar * C.crisis.strip.share * C.crisis.strip.gold;
/** Cities that follow the creed their own people founded. */
export const faithfulCities = (s: GameState, p: number) => { const c = s.creeds?.findIndex((y) => y.by === p) ?? -1; return c < 0 ? [] : sitesOf(s, p).filter((x) => x.tier === "city" && x.creed === c); };
export function whyNotWay(s: GameState, p: number, way: Way, k?: HexKey): string | null {
  const me = s.players[p], cities = sitesOf(s, p).filter((x) => x.tier === "city"), x = k ? s.sites[k] : undefined;
  if (me.ways?.includes(way)) return "You have done this once already.";
  if (!s.creeds || !shortOf(s, p).length) return "Your gold covers your Cities.";
  if (way === "letGo" || way === "strip") {
    if (!x || x.owner !== p || x.tier !== "city") return "Choose one of your Cities.";
    if (way === "letGo" && cities.length < 2) return "It is your only City.";
    if (x.held || besiegers(s, x.key).length) return "Not while an army stands over it.";
    return way === "strip" && x.wreck ? "There is nothing left in it." : null;
  }
  if (way === "borrow") return !s.powers ? "There is nobody to borrow from." : s.turn >= C.powers.lands - 5 ? "Nobody lends this close to an invasion." : s.powers.loans[p] ? "You owe them already." : null;
  if (way === "levy") return sitesOf(s, p).some((y) => y.tier !== "city") ? null : "You have nobody left to tax.";
  return !faithfulCities(s, p).length ? "None of your Cities follows a creed of your own." : (me.faith ?? 0) + 1e-9 < C.crisis.faithful.faith ? `Costs ${C.crisis.faithful.faith} Faith.` : null;
}

// ---------- digging canals ----------
/** Hexes dug so far beyond the canal's first length. */
export const dug = (s: GameState, c: number) => Math.max(0, s.map.canals[c].length - 1 - (s.map.canalStart ?? 3));
export const digCost = (s: GameState, c: number) => { const m = Math.pow(C.digging.more, dug(s, c)); return { gold: C.digging.gold * m, materials: C.digging.materials * m }; };
export const holdsOn = (s: GameState, p: number, c: number) => s.map.canals[c].some((k) => s.sites[k]?.owner === p && s.map.hexes[k].spot?.canal === c);
/** Where the end of a canal could be led next: open land that isn't beside another people's place. */
export function digs(s: GameState, p: number, c: number): HexKey[] {
  const path = s.map.canals[c];
  if (!path || !s.creeds || !holdsOn(s, p, c)) return [];
  const foreign = (k: HexKey) => { const o = s.sites[k]?.owner; return o !== undefined && o >= 0 && o !== p; };
  return neighbours(path[path.length - 1]).filter((k) => { const h = s.map.hexes[k], a = armyAt(s, k); return h && (h.terrain === "sand" || h.terrain === "hills") && !h.spot && !(a && a.owner !== p) && !neighbours(k).some(foreign); });
}
/** What digging will uncover there, always the same for the same hex. */
export function dugLand(s: GameState, k: HexKey): TraitId {
  const all = (Object.keys(C.land.traits) as TraitId[]).filter((t) => (C.land.traits[t].found as readonly string[]).includes("canal"));
  return all[Math.floor(chance(s.seed, k, "dug") * all.length)];
}

/** The share of its bill a defunded City still needs. */
export const defundShare = (s: GameState, x: Site) => C.defund.payShare * mod("defundShare", x, habitsOf(s, x.owner));

/** What a Settlement `p` founded here would make at a given Extraction. `clean` leaves out today's pollution. */
export const seedling = (s: GameState, p: number, k: HexKey, e: number): Site =>
  ({ key: k, name: "", type: s.map.hexes[k].spot!.type, tier: "settlement", owner: p, traits: s.map.hexes[k].spot!.traits, poor: s.map.hexes[k].spot!.poor, worn: Math.min(1, (Math.max(0, e - C.land.incenseLimit) / C.extraction.growth) * C.land.incenseWear), bar: e, debt: 0, trouble: 0, unpaid: false, buildings: [], defunded: false, cooldown: 0, lastPay: null, wreck: 0, secededFrom: null });
export const prospect = (s: GameState, p: number, k: HexKey, e: number, clean = false) => F.siteOutput(seedling(s, p, k, e), clean ? 0 : pollutionCut(s, k), habitsOf(s, p));

/** Your other sites a caravan crossing trades with. */
export const tradingWith = (s: GameState, x: Site) => (x.traits?.includes("crossing") ? sitesOf(s, x.owner).filter((y) => y.key !== x.key && distance(y.key, x.key) <= C.land.crossingRange) : []);
export function crossingGold(s: GameState, x: Site): number {
  const c = causes("crossing", x, [])[0];
  if (!c || x.wreck || x.owner < 0) return 0;
  return Math.min(crossingCap(x), c.by * c.at * tradingWith(s, x).length);
}
export const crossingCap = (x: Site) => (C.land.traits.crossing.effects as readonly Effect[]).find((e) => e.in.includes(x.tier))!.cap!;

/** Goods a site makes on the side, from the land, its buildings and its past, given its own output. */
export interface Side { good: Good; amount: number; label: string; key: string; cause: Cause }
export function landYield(s: GameState, x: Site, out: number): Side[] {
  const got: Side[] = [];
  if (x.fief) return got; // all of it goes to the army that holds the land
  for (const [good, on] of [["gold", "sideGold"], ["materials", "sideMaterials"], ["grain", "sideGrain"]] as const) causes(on, x, habitsOf(s, x.owner)).forEach((c, i) =>
    got.push({ good, amount: out * c.by * c.at * (c.kind === "land" && good === "gold" ? mod("vein", x) : 1), label: `${x.name} ${low(c.label)}`, key: `calc:vein:${x.key}:${good}:${i}`, cause: c }));
  if (x.traits?.includes("crossing")) { const c = causes("crossing", x, [])[0]; if (c) got.push({ good: "gold", amount: crossingGold(s, x), label: `${x.name} caravans`, key: `calc:crossing:${x.key}`, cause: c }); }
  return got;
}

// ---------- costs ----------
/** Materials to found here, or on ordinary ground if no place is given. */
export const foundingCost = (s: GameState, p: number, k?: HexKey) =>
  (C.founding.baseCost + C.founding.costPerOwnedSite * sitesOf(s, p).length) * (k && s.map.hexes[k].spot?.poor ? C.hardGround.costMult : 1) * (k ? 1 + (track(s, p, k)?.by ?? 0) : 1) * (1 + wide("foundPrice", habitsOf(s, p)));
/** The best road for supplies to a new site, if one runs near. */
export const track = (s: GameState, p: number, k: HexKey) => sitesOf(s, p).filter((x) => (x.buildings.length || x.legacies) && distance(x.key, k) <= C.slots.supplyRange).map((x) => ({ from: x, by: extra("foundCost", x) })).filter((t) => t.by < 0).sort((a, b) => a.by - b.by)[0] as { from: Site; by: number } | undefined;
/** How much dearer a repeated great monument is. */
export const repeated = (x: Site, b: BuildingId) => (again(x, b) ? 1 + C.slots.monumentAgain * (1 + (x.monuments ?? 0)) : 1);
export const buildCost = (s: GameState, x: Site, b: BuildingId) => plan(b).cost * mod("buildCost", x, habitsOf(s, x.owner)) * (b === "monument" ? mod("monumentCost", x, habitsOf(s, x.owner)) * repeated(x, b) : 1);
export const repairCost = (s: GameState, x: Site) => C.conquest.repairCost * mod("repairCost", x, habitsOf(s, x.owner));
/** Hexes from its own sites at which a people can found another. */
export const foundReach = (s: GameState, p: number) => C.founding.range + wide("foundReach", habitsOf(s, p));
/** Culture a turn for being where an Idea was first thought of, once other peoples have taken it up. */
export const fameOf = (s: GameState, x: Site) => { const n = birthOf(s, x)?.takers.length ?? 0; return n && !x.wreck && x.owner >= 0 ? C.customs.fame.first + C.customs.fame.more * (n - 1) : 0; };
/** The Idea first thought of here. */
export const birthOf = (s: GameState, x: Site) => s.invented?.find((v) => v.site === x.key && v.from === undefined);
/** Hard ground goes unseen until a player has no ordinary place left in reach. */
export const hidden = (s: GameState, p: number, k: HexKey) =>
  !!s.map.hexes[k].spot?.poor && !s.sites[k] && (!inFoundingRange(s, p, k) ||
  Object.keys(s.map.hexes).some((o) => { const t = s.map.hexes[o].spot; return t && !t.poor && !s.sites[o] && inFoundingRange(s, p, o); }));
export const inFoundingRange = (s: GameState, p: number, k: HexKey) => { const far = foundReach(s, p); return sitesOf(s, p).some((x) => distance(x.key, k) <= far); };
