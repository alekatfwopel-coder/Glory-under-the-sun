import { CONFIG as C } from "../config.ts";
import type { Site } from "./types.ts";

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

/** Grain a site's people eat in a turn. */
export const appetite = (x: Site) =>
  x.wreck || x.owner < 0 || x.tier === "settlement" ? 0 : x.tier === "community" ? C.food.community : C.food.cityBase + (x.bar * x.bar) / C.food.luxurySquare;

export const troubleCost = (n: number) => (n > 0 ? C.threshold.costBase + C.threshold.costPerTurn * n : 0);
export const troubleCut = (n: number, unpaid: boolean) =>
  n > 0 ? Math.min(C.threshold.maxOutputCut, C.threshold.outputCutPerTurn * n + (unpaid ? C.threshold.unpaidExtraCut : 0)) : 0;

/** Shared by Occupy and Sack. */
export const conquestCulture = (luxuryDestroyed: number, unityLost: number) =>
  luxuryDestroyed * C.conquest.culturePerLuxury + unityLost * C.conquest.culturePerUnity;

export function growthOf(site: Site): number {
  const b = site.buildings.reduce((m, id) => {
    const d = C.slots.buildings[id];
    return "growthMult" in d ? m * d.growthMult : m;
  }, 1);
  if (site.tier === "settlement") return C.extraction.growth * C.siteTypes[site.type].extractionGrowthMult * b;
  const base = site.tier === "community" ? C.unity.growth : C.luxury.growth;
  return base * b * growthMultiplier(site.debt);
}

/** What the land is doing to a site this turn. */
export interface Conditions { seep: number; flood: number; hungry?: boolean }

/** Advances a site's bars by one turn. The forecast and the real turn both use this. */
export function stepBars(site: Site, { seep, flood, hungry }: Conditions): Site {
  const s = { ...site };
  if (s.tier === "settlement") {
    s.bar = clamp(s.bar + growthOf(site) + seep, 0, 100);
    s.bar = Math.max(0, s.bar - flood);
  } else if (s.tier === "community") {
    const f = flush(site.debt);
    s.bar = clamp(s.bar + (hungry ? 0 : growthOf(site)), 0, 100);
    s.debt = site.debt > 0 ? Math.max(0, site.debt - (f - Math.min(seep, f * C.aquifer.maxSeepShareOfFlush)) - flood) : 0;
  } else {
    if (!s.wreck) s.bar += growthOf(site);
    s.debt = drain(site.debt);
  }
  s.trouble = s.tier !== "city" && s.bar >= 100 ? s.trouble + 1 : 0;
  if (!s.trouble) s.unpaid = false;
  return s;
}

/** Goods from the site's own good, before any side works. `cut` is pollution, 0..1. */
export function siteOutput(site: Site, cut: number): number {
  const keep = (1 - cut) * (1 - troubleCut(site.trouble, site.unpaid));
  if (site.tier === "settlement") return extractionOutput(site.bar) * keep;
  if (site.tier === "community") {
    return C.unity.communityOutput * (site.buildings.includes("companytown") ? C.slots.buildings.companytown.outputMult : 1) * keep;
  }
  return 0;
}
export function cityCulture(site: Site, cut: number): number {
  if (site.tier !== "city" || site.wreck) return 0;
  return culturePerTurn(site.bar) * (1 - cut) * (site.buildings.includes("austerity") ? C.slots.buildings.austerity.cultureMult : 1);
}
