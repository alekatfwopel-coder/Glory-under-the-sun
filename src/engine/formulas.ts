import { CONFIG as C } from "../config.ts";
import { extra, mod, type Habits } from "./effects.ts";
import type { Site } from "./types.ts";

const NONE: Habits = [];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** The one flush rule: used for inherited bars and for City garrisons. */
export const flush = (x: number) => C.debt.flushBase * (1 - x / C.debt.flushDivisor);
export const drain = (x: number) => Math.max(0, x - flush(x));
export const growthMultiplier = (debt: number) => clamp(1 - debt / C.debt.suppressDivisor, 0, 1);

export const extractionMultiplier = (e: number) => 1 + e / C.extraction.linear + (e * e) / C.extraction.square;
export const extractionOutput = (e: number) => C.extraction.baseOutput * extractionMultiplier(e);
export const armyMultiplier = (u: number) => 1 + u / C.army.unityLinear + (u * u) / C.army.unitySquare;

export const culturePerTurn = (l: number) => l * C.luxury.culturePerLuxury;
export const luxuryBill = (l: number) => (l * (l + C.luxury.costOffset)) / C.luxury.costDivisor;

/** Price against normal when `glut` units are waiting to be absorbed. */
export const priceLevel = (glut: number) => Math.pow(2, -glut / C.trade.halving);
/** Gold for selling n. Each unit sells at the price the last one left behind. */
export const saleGold = (glut: number, n: number) => ((priceLevel(glut) - priceLevel(glut + n)) * C.trade.halving) / Math.LN2 / C.trade.surplusPerGold;
export const buyGold = (glut: number, n: number) => saleGold(glut - n, n) * C.trade.buyMarkup;

/** A City's gold bill, with what its people's customs do to it. */
export const bill = (x: Site, habits: Habits) => luxuryBill(x.bar) * mod("bill", x, habits);
/** Grain a site's people eat in a turn. */
export const appetite = (x: Site, habits: Habits) =>
  x.wreck || x.owner < 0 || x.tier === "settlement" ? 0 : (x.tier === "community" ? C.food.community : C.food.cityBase + (x.bar * x.bar) / C.food.luxurySquare) * mod("appetite", x, habits);

/** `m` is how hard trouble bites here: 1 unless a custom says otherwise. */
export const troubleCost = (n: number, m = 1) => (n > 0 ? (C.threshold.costBase + C.threshold.costPerTurn * n) * m : 0);
export const troubleCut = (n: number, unpaid: boolean, m = 1) =>
  n > 0 ? Math.min(C.threshold.maxOutputCut, C.threshold.outputCutPerTurn * n * m + (unpaid ? C.threshold.unpaidExtraCut : 0)) : 0;
export const bite = (x: Site, habits: Habits) => mod("trouble", x, habits);

/** Shared by Occupy and Sack. */
export const conquestCulture = (luxuryDestroyed: number, unityLost: number) =>
  luxuryDestroyed * C.conquest.culturePerLuxury + unityLost * C.conquest.culturePerUnity;

export function growthOf(site: Site, habits: Habits = NONE): number {
  const b = site.buildings.reduce((m, id) => {
    const d = C.slots.buildings[id];
    return "growthMult" in d ? m * d.growthMult : m;
  }, 1);
  if (site.tier === "settlement") return C.extraction.growth * C.siteTypes[site.type].extractionGrowthMult * b * mod("extractionGrowth", site, habits);
  const base = site.tier === "community" ? C.unity.growth : C.luxury.growth;
  return base * b * mod(site.tier === "community" ? "unityGrowth" : "luxuryGrowth", site, habits) * growthMultiplier(site.debt);
}

/** What the land is doing to a site this turn. */
export interface Conditions { seep: number; flood: number; hungry?: boolean; habits?: Habits }

/** Advances a site's bars by one turn. The forecast and the real turn both use this. */
export function stepBars(site: Site, { seep, flood, hungry, habits = NONE }: Conditions): Site {
  const s = { ...site };
  if (site.traits?.includes("incense") && s.tier !== "city" && Math.max(s.tier === "settlement" ? s.bar : 0, s.debt) > C.land.incenseLimit) s.worn = Math.min(1, (s.worn ?? 0) + C.land.incenseWear);
  if (s.tier === "settlement") {
    s.bar = clamp(s.bar + growthOf(site, habits) + seep, 0, 100);
    s.bar = Math.max(0, s.bar - flood);
  } else if (s.tier === "community") {
    const f = flush(site.debt) * mod("extractionDrain", site, habits);
    s.bar = clamp(s.bar + (hungry ? 0 : growthOf(site, habits)), 0, 100);
    s.debt = site.debt > 0 ? Math.max(0, site.debt - (f - Math.min(seep, f * C.aquifer.maxSeepShareOfFlush)) - flood) : 0;
  } else {
    if (!s.wreck) s.bar += growthOf(site, habits);
    s.debt = site.debt - loosened(site, habits);
  }
  s.trouble = s.tier !== "city" && s.bar >= 100 ? s.trouble + 1 : 0;
  if (!s.trouble) s.unpaid = false;
  return s;
}

/** Old Unity a City lets go of this turn. */
export const loosened = (x: Site, habits: Habits) => Math.min(x.debt, flush(x.debt) * mod("unityDrain", x, habits));

/** Goods from the site's own good, before any side works. `cut` is pollution, 0..1. */
export function siteOutput(site: Site, cut: number, habits: Habits): number {
  const keep = (1 - cut) * (1 - troubleCut(site.trouble, site.unpaid, bite(site, habits))) * mod("output", site, habits) * (site.poor ? C.hardGround.output : 1);
  if (site.tier === "settlement") return extractionOutput(site.bar) * keep;
  if (site.tier === "community") {
    return C.unity.communityOutput * (site.buildings.includes("companytown") ? C.slots.buildings.companytown.outputMult : 1) * keep;
  }
  return 0;
}
export function cityCulture(site: Site, cut: number, habits: Habits): number {
  if (site.tier !== "city" || site.wreck) return 0;
  return culturePerTurn(site.bar) * (1 - cut) * mod("culture", site, habits) * (site.buildings.includes("austerity") ? C.slots.buildings.austerity.cultureMult : 1) + pilgrims(site, habits);
}
export const ideas = (x: Site, habits: Habits) =>
  x.bar * C.luxury.ideasPerLuxury * (x.buildings.includes("austerity") ? C.slots.buildings.austerity.ideasMult : 1) * mod("ideas", x, habits);
/** Culture from a holy hill as the old loyalties loosen. */
export const pilgrims = (x: Site, habits: Habits) => (x.tier === "city" ? extra("pilgrims", x) * loosened(x, habits) : 0);
/** The Extraction above which a site fouls its neighbours. */
export const foulsFrom = (x: Site) => C.pollution.threshold * mod("foulsFrom", x, NONE);
