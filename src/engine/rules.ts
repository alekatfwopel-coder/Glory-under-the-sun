import { CONFIG as C } from "../config.ts";
import type { Count, Gives } from "../buildings.ts";
import { again, giftsAt, installment, plan, upkeepRate } from "./build.ts";
import { causes, extra, habitsOf, has, mod, steps, type Cause, type Effect, type EffectKey } from "./effects.ts";
import * as F from "./formulas.ts";
import { chance } from "./hash.ts";
import { distance, neighbours } from "./hex.ts";
import type { Army, BuildingId, GameState, Good, Goods, HexKey, Site } from "./types.ts";

// ---------- lookups ----------
export const sitesOf = (s: GameState, p: number) => Object.values(s.sites).filter((x) => x.owner === p);
export const armiesOf = (s: GameState, p: number) => s.armies.filter((a) => a.owner === p);
export const armyAt = (s: GameState, k: HexKey) => s.armies.find((a) => a.hex === k);
export const armyHomedAt = (s: GameState, k: HexKey) => s.armies.find((a) => a.home === k);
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
    const dirt = extractionIn(src);
    if (dirt < 40 && src.type !== "oasis") continue; // nothing fouls this early, whatever its vein or buildings
    const over = dirt - F.foulsFrom(src);
    if (src.type === "oasis" ? s.sites[k]?.tier !== "city" : over <= 0) continue;
    // A people's own customs can soften what its sites do to each other.
    const soft = src.owner >= 0 && s.sites[k]?.owner === src.owner ? easing(s, src) : 1;
    const other = s.map.hexes[src.key].spot!;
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
export const liftOf = (s: GameState, x: Site) => lifts(s, x).reduce((t, l) => t + l.amount, 0);

// ---------- what buildings and memories give ----------
export function count(s: GameState, x: Site, c: Count): number {
  const near = (k: HexKey) => !c.within || distance(k, x.key) <= c.within;
  switch (c.of) {
    case "sites": return sitesOf(s, x.owner).filter((y) => y.key !== x.key && near(y.key)).length;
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
  if (x.wreck || x.owner < 0 || (!x.buildings.length && !x.legacies)) return [];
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
  C.army.baseStrength * a.health * F.armyMultiplier(a.unity) * (s.sites[a.home] ? mod("army", s.sites[a.home]) : 1);
/** Strength against one target: more if its owner is hated. */
export const grudge = (s: GameState, to: HexKey) => 1 + realm(s, s.sites[to]?.owner ?? armyAt(s, to)?.owner ?? -1, "hated");
export const attackStrength = (s: GameState, a: Army, to: HexKey) => strengthOf(s, a) * grudge(s, to);
/** Sites nearby whose beacons call help to this one. */
export const watchers = (s: GameState, x: Site) => (x.owner < 0 ? [] : sitesOf(s, x.owner).filter((y) => y.key !== x.key && y.buildings.length > 0 && distance(y.key, x.key) <= C.slots.guardRange && extra("guards", y) > 0));
export function siteDefence(s: GameState, x: Site): number {
  const base = C.combat.siteDefence[x.tier] * mod("defence", x) * watchers(s, x).reduce((t, y) => t + extra("guards", y), 1);
  return x.tier === "community" ? base * F.armyMultiplier(x.bar) : x.wreck ? base / 2 : base;
}
export function defenceAt(s: GameState, k: HexKey): number {
  const a = armyAt(s, k), x = s.sites[k];
  return (a ? strengthOf(s, a) : 0) + (x ? siteDefence(s, x) : 0);
}
export function attrition(s: GameState, a: Army): number {
  if (s.sites[a.hex]?.owner === a.owner) return 0;
  return distance(a.hex, a.home) * C.army.attritionPerHex * Math.max(0, 1 - a.unity / C.army.tirelessUnity) * mod("tiring", s.sites[a.home], habitsOf(s, a.owner));
}
/** What a turn in a City leaves of a garrison's Unity. */
export const cityLife = (at: Site, unity: number) => Math.max(0, unity - F.flush(unity) * mod("garrisonDrain", at));
export function armyPay(s: GameState, a: Army): { good: Good; amount: number } {
  const home = s.sites[a.home];
  return home.tier === "city"
    ? { good: "gold", amount: (C.army.cityPayBase + C.army.cityPayPerLuxury * home.bar) * mod("cityPay", home) * mod("armyUpkeep", home) }
    : { good: "grain", amount: C.army.grainUpkeep * mod("armyUpkeep", home) };
}
export const movesOf = (s: GameState, home: HexKey) => C.army.moves + steps("moves", s.sites[home]);
/** Health an army gets back in a turn at home. */
export const healing = (s: GameState, a: Army) => C.army.healPerTurn * mod("heal", s.sites[a.home]) * (1 + realm(s, a.owner, "healAll"));
export const regained = (home: Site) => C.army.unityPerTurnAtHome * mod("homeUnity", home);
export const startHealth = (x: Site) => Math.min(1, C.army.startHealth * mod("raiseHealth", x));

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

export interface Outcome { culture: number; armyUnity: number; luxuryAfter: number }
export interface BattlePreview {
  from: HexKey; attack: number; defence: number; chance: number; healthAfter: number;
  site: Site | null; canOccupy: boolean; canSack: boolean; sackBan: string | null;
  occupy: Outcome | null; sack: Outcome | null;
}
export function outcome(site: Site, unity: number, choice: "occupy" | "sack", p: number): Outcome {
  if (site.tier !== "city") {
    return { culture: 0, armyUnity: unity * (1 - C.combat.seizeUnityLoss), luxuryAfter: 0 };
  }
  const k = C.conquest;
  const lux = site.bar * (choice === "sack" ? k.sackLuxuryLoss : k.occupyLuxuryLoss);
  const lost = unity * (choice === "sack" ? k.sackUnityLoss : k.occupyUnityLoss);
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
export function previewBattle(s: GameState, a: Army, to: HexKey): BattlePreview | null {
  const from = targets(s, a).get(to);
  if (!from) return null;
  const attack = attackStrength(s, a, to), defence = defenceAt(s, to), site = s.sites[to] ?? null;
  const ban = site ? sackBan(site, a.owner) : "There is no City here.";
  return {
    from, attack, defence, chance: winChance(attack, defence), healthAfter: a.health * (1 - battleLoss(defence, attack, site ? mod("attackerLoss", site) : 1)),
    site, canOccupy: !!site, canSack: !!site && !ban, sackBan: ban,
    occupy: site ? outcome(site, a.unity, "occupy", a.owner) : null,
    sack: site && !ban ? outcome(site, a.unity, "sack", a.owner) : null,
  };
}

// ---------- the ledger: next turn's income and expenses ----------
export interface Line { good: Good; amount: number; label: string; hex?: HexKey; city?: boolean; /** The tooltip with its working, where the label alone doesn't say. */ key?: string }
export interface Ledger {
  income: Line[]; expenses: Line[];
  net: Goods; after: Goods;
  culture: number; ideas: number;
  /** Culture that isn't made by Cities themselves, already counted above. */
  kin: number; works: number;
  cityPay: Record<HexKey, "full" | "lent" | "defunded" | "forced" | "unpaid">;
  unpaidArmies: number[]; unfedArmies: number[];
  unpaidTrouble: HexKey[]; paidRepairs: HexKey[];
  /** Sites whose buildings can't be kept up, work that is paid for, work that waits, and debts repaid. */
  idle: HexKey[]; building: Record<HexKey, BuildingId[]>; waiting: { hex: HexKey; id: BuildingId }[]; repaid: HexKey[];
  /** Sites whose people go without, grain eaten by sites and armies, and grain lost to rot. */
  hungry: HexKey[]; eaten: number; spoiled: number;
}

/** Exactly what the end of this turn will do to a player's stores. resolveTurn applies this same object. */
export function ledger(s: GameState, p: number): Ledger {
  const have: Goods = { ...s.players[p].goods };
  const L: Ledger = {
    income: [], expenses: [], net: { grain: 0, materials: 0, gold: 0 }, after: have, culture: 0, ideas: 0, kin: 0, works: 0, idle: [], building: {}, waiting: [], repaid: [],
    cityPay: {}, unpaidArmies: [], unfedArmies: [], unpaidTrouble: [], paidRepairs: [], hungry: [], eaten: 0, spoiled: 0,
  };
  const earn = (l: Line) => { if (l.amount > 0) { L.income.push(l); have[l.good] += l.amount; L.net[l.good] += l.amount; } };
  const pay = (l: Line) => { if (l.amount > 0) L.expenses.push(l); have[l.good] = Math.max(0, have[l.good] - l.amount); L.net[l.good] -= l.amount; };
  const afford = (l: Line) => have[l.good] + 1e-9 >= l.amount;

  const mine = sitesOf(s, p), habits = habitsOf(s, p), share = (x: Site) => C.defund.payShare * mod("defundShare", x, habits);
  for (const x of mine) {
    const out = siteOutputNow(s, x);
    earn({ good: C.siteTypes[x.type].good, amount: out, label: x.name, hex: x.key });
    for (const y of landYield(s, x, out)) earn({ good: y.good, amount: y.amount, label: y.label, key: y.key, hex: x.key });
    gives(s, x).forEach((g, i) => { if (g.amount > 0 && g.good !== "culture" && g.good !== "ideas") earn({ good: g.good as Good, amount: g.amount, label: `${x.name} ${low(g.cause.label)}`, hex: x.key, key: `calc:give:${x.key}:${i}` }); });
    L.kin += F.kinCulture(x);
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
      L.culture += F.cityCulture(x, pollutionCut(s, x.key), habits) * (L.hungry.includes(x.key) ? C.food.hungryCulture : 1);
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
      const line: Line = { good: "materials", amount: repairCost(x), label: `${x.name} rebuilding`, hex: x.key };
      if (afford(line)) { pay(line); L.paidRepairs.push(x.key); }
    }
  }
  for (const x of mine) {
    const need = upkeep(s, x), by = { grain: 0, materials: 0, gold: 0 };
    for (const l of need) by[l.good] += l.amount;
    if (need.length && (["grain", "materials", "gold"] as const).some((g) => by[g] > have[g] + 1e-9)) L.idle.push(x.key); else need.forEach(pay);
    const fine = x.tier !== "city" || L.cityPay[x.key] === "full" || L.cityPay[x.key] === "lent";
    if (fine) for (const g of gives(s, x)) if (g.good === "culture") L.works += g.amount;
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
export const haggling = (s: GameState, p: number) => Math.min(0.5, realm(s, p, "sellPrice"));
export const saleGold = (s: GameState, g: Traded, n: number, p = 0) => F.saleGold(glut(s, g), n) * (1 + haggling(s, p));
export const buyGold = (s: GameState, g: Traded, n: number) => F.buyGold(glut(s, g), n);
/** The most of a good that `gold` will buy. */
export function affordable(s: GameState, g: Traded, gold: number): number {
  let lo = 0, hi = 5000;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (buyGold(s, g, mid) <= gold) lo = mid; else hi = mid; }
  return lo;
}
export const siteOutputNow = (s: GameState, x: Site) => F.siteOutput(x, x.tier === "city" ? 0 : pollutionCut(s, x.key), habitsOf(s, x.owner));
export const billOf = (s: GameState, x: Site) => F.bill(x, habitsOf(s, x.owner));
export const cultureOf = (s: GameState, x: Site) => F.cityCulture(x, pollutionCut(s, x.key), habitsOf(s, x.owner));
export const mealOf = (s: GameState, x: Site) => F.appetite(x, habitsOf(s, x.owner));
export const biteOf = (s: GameState, x: Site) => F.bite(x, habitsOf(s, x.owner));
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
  for (const [good, on] of [["gold", "sideGold"], ["materials", "sideMaterials"], ["grain", "sideGrain"]] as const) causes(on, x, []).forEach((c, i) =>
    got.push({ good, amount: out * c.by * c.at * (c.kind === "land" && good === "gold" ? mod("vein", x) : 1), label: `${x.name} ${low(c.label)}`, key: `calc:vein:${x.key}:${good}:${i}`, cause: c }));
  if (x.traits?.includes("crossing")) { const c = causes("crossing", x, [])[0]; if (c) got.push({ good: "gold", amount: crossingGold(s, x), label: `${x.name} caravans`, key: `calc:crossing:${x.key}`, cause: c }); }
  return got;
}

// ---------- costs ----------
/** Materials to found here, or on ordinary ground if no place is given. */
export const foundingCost = (s: GameState, p: number, k?: HexKey) =>
  (C.founding.baseCost + C.founding.costPerOwnedSite * sitesOf(s, p).length) * (k && s.map.hexes[k].spot?.poor ? C.hardGround.costMult : 1) * (k ? 1 + (track(s, p, k)?.by ?? 0) : 1);
/** The best road for supplies to a new site, if one runs near. */
export const track = (s: GameState, p: number, k: HexKey) => sitesOf(s, p).filter((x) => (x.buildings.length || x.legacies) && distance(x.key, k) <= C.slots.supplyRange).map((x) => ({ from: x, by: extra("foundCost", x) })).filter((t) => t.by < 0).sort((a, b) => a.by - b.by)[0] as { from: Site; by: number } | undefined;
/** How much dearer a repeated great monument is. */
export const repeated = (x: Site, b: BuildingId) => (again(x, b) ? 1 + C.slots.monumentAgain * (1 + (x.monuments ?? 0)) : 1);
export const buildCost = (x: Site, b: BuildingId) => plan(b).cost * mod("buildCost", x) * (b === "monument" ? mod("monumentCost", x) * repeated(x, b) : 1);
export const repairCost = (x: Site) => C.conquest.repairCost * mod("repairCost", x);
/** Hard ground goes unseen until a player has no ordinary place left in reach. */
export const hidden = (s: GameState, p: number, k: HexKey) =>
  !!s.map.hexes[k].spot?.poor && !s.sites[k] && (!inFoundingRange(s, p, k) ||
  Object.keys(s.map.hexes).some((o) => { const t = s.map.hexes[o].spot; return t && !t.poor && !s.sites[o] && inFoundingRange(s, p, o); }));
export const inFoundingRange = (s: GameState, p: number, k: HexKey) =>
  sitesOf(s, p).some((x) => distance(x.key, k) <= C.founding.range);
