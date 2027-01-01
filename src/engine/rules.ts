import { CONFIG as C } from "../config.ts";
import { causes, habitsOf, mod, type Effect } from "./effects.ts";
import * as F from "./formulas.ts";
import { distance, neighbours } from "./hex.ts";
import type { Army, BuildingId, GameState, Good, Goods, HexKey, Site } from "./types.ts";

// ---------- lookups ----------
export const sitesOf = (s: GameState, p: number) => Object.values(s.sites).filter((x) => x.owner === p);
export const armiesOf = (s: GameState, p: number) => s.armies.filter((a) => a.owner === p);
export const armyAt = (s: GameState, k: HexKey) => s.armies.find((a) => a.hex === k);
export const armyHomedAt = (s: GameState, k: HexKey) => s.armies.find((a) => a.home === k);
/** The Extraction present in the ground: a Settlement's own bar or a Community's debt. */
export const extractionIn = (x: Site) => (x.tier === "settlement" ? x.bar : x.tier === "community" ? x.debt : 0);

// ---------- neighbour effects ----------
export interface PollutionSource { from: HexKey; cut: number; via: "neighbour" | "canal" | "aquifer" }

/** How much of its fouling reaches the other sites of its own people: 1 unless a custom eases it. */
export const easing = (s: GameState, x: Site) => causes("foul", x, habitsOf(s, x.owner), extractionIn(x) / 100).filter((c) => !x.traits?.includes(c.id as never)).reduce((m, c) => m * c.times, 1);

export function pollutionSources(s: GameState, k: HexKey): PollutionSource[] {
  const out: PollutionSource[] = [];
  const spot = s.map.hexes[k].spot!;
  for (const src of Object.values(s.sites)) {
    if (src.key === k) continue;
    const over = extractionIn(src) - F.foulsFrom(src);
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
      const per = C.pollution.cutPerPoint * mod("foul", src, []) * soft;
      if (src.type === "canal") {
        const gap = (spot.order ?? -1) - other.order!;
        if (spot.canal === other.canal && gap > 0 && gap <= C.pollution.canalReach) out.push({ from: src.key, cut: over * per, via: "canal" });
      } else if (distance(src.key, k) === 1) {
        out.push({ from: src.key, cut: over * per, via: "neighbour" });
      }
    }
  }
  return out;
}
export const pollutionCut = (s: GameState, k: HexKey) =>
  Math.min(C.pollution.maxCut, pollutionSources(s, k).reduce((a, x) => a + x.cut, 0));

/** Extraction pushed into an oasis each turn by the others on its aquifer. */
export function seepInto(s: GameState, k: HexKey): number {
  const a = s.map.hexes[k].spot?.aquifer;
  if (a === undefined) return 0;
  return Object.values(s.sites)
    .filter((x) => x.key !== k && s.map.hexes[x.key].spot!.aquifer === a)
    .reduce((t, x) => t + extractionIn(x) * C.aquifer.seepPerPoint, 0);
}
/** Turns until the river next floods; 0 means at the end of this turn. */
export const turnsToFlood = (turn: number) => (C.flood.period - (turn % C.flood.period)) % C.flood.period;

// ---------- armies ----------
export const strengthOf = (s: GameState, a: Army) =>
  C.army.baseStrength * a.health * F.armyMultiplier(a.unity) *
  (s.sites[a.home]?.buildings.includes("barracks") ? C.slots.buildings.barracks.strengthMult : 1) *
  (s.sites[a.home] ? mod("cityArmy", s.sites[a.home], []) : 1);
export function siteDefence(x: Site): number {
  const base = C.combat.siteDefence[x.tier] * mod("defence", x, []);
  return x.tier === "community" ? base * F.armyMultiplier(x.bar) : x.wreck ? base / 2 : base;
}
export function defenceAt(s: GameState, k: HexKey): number {
  const a = armyAt(s, k), x = s.sites[k];
  return (a ? strengthOf(s, a) : 0) + (x ? siteDefence(x) : 0);
}
export function attrition(s: GameState, a: Army): number {
  if (s.sites[a.hex]?.owner === a.owner) return 0;
  return distance(a.hex, a.home) * C.army.attritionPerHex * Math.max(0, 1 - a.unity / C.army.tirelessUnity) * mod("tiring", s.sites[a.home], habitsOf(s, a.owner));
}
/** What a turn in a City leaves of a garrison's Unity. */
export const cityLife = (at: Site, unity: number) => Math.max(0, unity - F.flush(unity) * mod("garrisonDrain", at, []));
export function armyPay(s: GameState, a: Army): { good: Good; amount: number } {
  const home = s.sites[a.home];
  return home.tier === "city"
    ? { good: "gold", amount: C.army.cityPayBase + C.army.cityPayPerLuxury * home.bar }
    : { good: "grain", amount: C.army.grainUpkeep };
}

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
  return { culture: paid ? F.conquestCulture(lux, lost) * (choice === "sack" ? k.sackPayout : 1) : 0, armyUnity: unity - lost, luxuryAfter: site.bar - lux };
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
  const attack = strengthOf(s, a), defence = defenceAt(s, to), site = s.sites[to] ?? null;
  const ban = site ? sackBan(site, a.owner) : "There is no City here.";
  return {
    from, attack, defence, chance: winChance(attack, defence), healthAfter: a.health * (1 - battleLoss(defence, attack, site ? mod("attackerLoss", site, []) : 1)),
    site, canOccupy: !!site, canSack: !!site && !ban, sackBan: ban,
    occupy: site ? outcome(site, a.unity, "occupy", a.owner) : null,
    sack: site && !ban ? outcome(site, a.unity, "sack", a.owner) : null,
  };
}

// ---------- the ledger: next turn's income and expenses ----------
export interface Line { good: Good; amount: number; label: string; hex?: HexKey; city?: boolean; land?: boolean }
export interface Ledger {
  income: Line[]; expenses: Line[];
  net: Goods; after: Goods;
  culture: number; ideas: number;
  cityPay: Record<HexKey, "full" | "defunded" | "forced" | "unpaid">;
  unpaidArmies: number[]; unfedArmies: number[];
  unpaidTrouble: HexKey[]; paidRepairs: HexKey[];
  /** Sites whose people go without, grain eaten by sites and armies, and grain lost to rot. */
  hungry: HexKey[]; eaten: number; spoiled: number;
}

/** Exactly what the end of this turn will do to a player's stores. resolveTurn applies this same object. */
export function ledger(s: GameState, p: number): Ledger {
  const have: Goods = { ...s.players[p].goods };
  const L: Ledger = {
    income: [], expenses: [], net: { grain: 0, materials: 0, gold: 0 }, after: have, culture: 0, ideas: 0,
    cityPay: {}, unpaidArmies: [], unfedArmies: [], unpaidTrouble: [], paidRepairs: [], hungry: [], eaten: 0, spoiled: 0,
  };
  const earn = (l: Line) => { if (l.amount > 0) { L.income.push(l); have[l.good] += l.amount; L.net[l.good] += l.amount; } };
  const pay = (l: Line) => { if (l.amount > 0) L.expenses.push(l); have[l.good] = Math.max(0, have[l.good] - l.amount); L.net[l.good] -= l.amount; };
  const afford = (l: Line) => have[l.good] + 1e-9 >= l.amount;

  const mine = sitesOf(s, p), habits = habitsOf(s, p), share = (x: Site) => C.defund.payShare * mod("defundShare", x, habits);
  for (const x of mine) {
    const T = C.siteTypes[x.type], out = siteOutputNow(s, x);
    earn({ good: T.good, amount: out, label: x.name, hex: x.key });
    if (x.buildings.includes("sideworks")) earn({ good: T.sideGood, amount: out * C.slots.buildings.sideworks.sideShare, label: `${x.name} side works`, hex: x.key });
    for (const y of landYield(s, x, out)) earn({ ...y, hex: x.key, land: true });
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
  const due = (x: Site) => {
    const st = L.cityPay[x.key];
    return st === "full" ? F.bill(x, habits) : st === "unpaid" ? 0 : F.bill(x, habits) * share(x);
  };
  for (const x of cities) L.cityPay[x.key] = x.defunded ? "defunded" : "full";
  const total = () => cities.reduce((t, x) => t + due(x), 0);
  for (const x of cities) if (total() > have.gold + 1e-9 && L.cityPay[x.key] === "full") L.cityPay[x.key] = "forced";
  for (const x of cities) if (total() > have.gold + 1e-9) L.cityPay[x.key] = "unpaid";
  for (const x of cities) {
    const st = L.cityPay[x.key];
    pay({ good: "gold", amount: due(x), label: `${x.name} ${st === "full" ? "Luxury" : "(defunded)"}`, hex: x.key, city: true });
    if (st === "full") {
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
  const over = have.grain - C.food.storeLimit;
  if (over > 0) { L.spoiled = over * C.food.spoilage; pay({ good: "grain", amount: L.spoiled, label: "Spoiled in store" }); }
  return L;
}

// ---------- the market ----------
export type Traded = "grain" | "materials";
export const glut = (s: GameState, g: Traded) => s.market?.[g] ?? 0;
export const saleGold = (s: GameState, g: Traded, n: number) => F.saleGold(glut(s, g), n);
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

/** Goods the land adds to what a site makes, given its own output. */
export function landYield(s: GameState, x: Site, out: number): { good: Good; amount: number; label: string }[] {
  const got: { good: Good; amount: number; label: string }[] = [];
  for (const good of ["gold", "materials"] as const) for (const c of causes(good === "gold" ? "sideGold" : "sideMaterials", x, []))
    got.push({ good, amount: out * c.by * c.at, label: `${x.name} ${C.land.traits[c.id as "copper"].name.toLowerCase()}` });
  if (x.traits?.includes("crossing")) got.push({ good: "gold", amount: crossingGold(s, x), label: `${x.name} caravans` });
  return got;
}

// ---------- costs ----------
/** Materials to found here, or on ordinary ground if no place is given. */
export const foundingCost = (s: GameState, p: number, k?: HexKey) =>
  (C.founding.baseCost + C.founding.costPerOwnedSite * sitesOf(s, p).length) * (k && s.map.hexes[k].spot?.poor ? C.hardGround.costMult : 1);
export const buildCost = (x: Site, b: BuildingId) => C.slots.buildings[b].cost * mod("buildCost", x, []) * (b === "monument" ? mod("monumentCost", x, []) : 1);
export const monumentCulture = (x: Site) => C.slots.buildings.monument.cultureLump * mod("monumentCulture", x, []);
export const repairCost = (x: Site) => C.conquest.repairCost * mod("repairCost", x, []);
export const slotsOpen = (x: Site) => C.slots.unlockAt[x.tier].filter((t) => x.bar >= t).length;
export const buildingsFor = (x: Site) =>
  (Object.keys(C.slots.buildings) as BuildingId[]).filter((b) => C.slots.buildings[b].tier === x.tier);
/** Hard ground goes unseen until a player has no ordinary place left in reach. */
export const hidden = (s: GameState, p: number, k: HexKey) =>
  !!s.map.hexes[k].spot?.poor && !s.sites[k] && (!inFoundingRange(s, p, k) ||
  Object.keys(s.map.hexes).some((o) => { const t = s.map.hexes[o].spot; return t && !t.poor && !s.sites[o] && inFoundingRange(s, p, o); }));
export const inFoundingRange = (s: GameState, p: number, k: HexKey) =>
  sitesOf(s, p).some((x) => distance(x.key, k) <= C.founding.range);
