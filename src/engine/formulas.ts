import { CONFIG as C } from "../config.ts";
import { causes, extra, has, mod, wide, type Habits } from "./effects.ts";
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
export const buyGold = (glut: number, n: number, markup: number = C.trade.buyMarkup) => saleGold(glut - n, n) * markup;

/** A City's gold bill, with what its people's customs do to it. */
export const bill = (x: Site, habits: Habits) => luxuryBill(x.bar) * mod("bill", x, habits) * (x.fine ? 1 + C.cards.fine : 1) * (x.relief ? 1 - x.relief.off : 1);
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
  if (site.tier === "settlement") return C.extraction.growth * C.siteTypes[site.type].extractionGrowthMult * mod("extractionGrowth", site, habits) * (site.fief ? C.peoples.toghrani.grants.growth : 1);
  const base = site.tier === "community" ? C.unity.growth : C.luxury.growth;
  return base * mod(site.tier === "community" ? "unityGrowth" : "luxuryGrowth", site, habits) * growthMultiplier(site.debt) * (site.resent ? growthMultiplier(site.resent) : 1);
}

/** What the land is doing to a site this turn. */
export interface Conditions { seep: number; flood: number; hungry?: boolean; habits?: Habits;
  /** Unity that other Communities bring it. */
  lift?: number;
  /** How much faster its old Extraction drains, thanks to others. */
  quick?: number }

/** The bar at which trouble starts, and the most a bar can reach. */
export const troubleFrom = (x: Site) => 100 + extra("troubleFrom", x);
export const ceiling = (x: Site) => (x.tier === "settlement" && has("extractionCap", x) ? extra("extractionCap", x) : 100);

/** Advances a site's bars by one turn. The forecast and the real turn both use this. */
export function stepBars(site: Site, { seep, flood: water, hungry, habits = NONE, lift = 0, quick = 1 }: Conditions): Site {
  const s = { ...site }, flood = water && water * mod("floodLoss", site, habits);
  if (site.traits?.includes("incense") && s.tier !== "city" && Math.max(s.tier === "settlement" ? s.bar : 0, s.debt) > C.land.incenseLimit) s.worn = Math.min(1, (s.worn ?? 0) + C.land.incenseWear);
  if (s.tier === "settlement") {
    s.bar = Math.max(Math.min(s.bar, 100), clamp(s.bar + growthOf(site, habits) + seep, 0, ceiling(site)));
    s.bar = Math.max(0, s.bar - flood);
    if (s.traits && has("fellsAt", site) && s.bar >= extra("fellsAt", site)) s.traits = s.traits.filter((t) => t !== "cedar");
  } else if (s.tier === "community") {
    const f = flush(site.debt) * mod("extractionDrain", site, habits) * quick;
    const feast = water ? causes("onFlood", site, NONE).reduce((t, c) => t + (c.e.good === "bar" ? c.by * c.at : 0), 0) : 0;
    s.bar = clamp(s.bar + (hungry ? 0 : growthOf(site, habits) + lift) + feast, 0, 100);
    s.debt = site.debt > 0 ? Math.max(0, site.debt - (f - Math.min(seep, f * C.aquifer.maxSeepShareOfFlush)) - flood) : 0;
    if (s.resent && !(s.resent = drain(s.resent))) delete s.resent;
  } else {
    if (!s.wreck) s.bar += growthOf(site, habits);
    s.debt = site.debt - loosened(site, habits);
  }
  s.trouble = s.tier !== "city" && !s.quiet && s.bar >= troubleFrom(site) ? s.trouble + 1 : 0;
  const grace = s.trouble === 1 && s.tier === "community" ? wide("grace", habits) : 0;
  if (grace > (s.eased ?? 0)) { s.eased = (s.eased ?? 0) + 1; s.trouble = 0; } else if (s.eased && s.bar < troubleFrom(site)) delete s.eased;
  if (!s.trouble) s.unpaid = false;
  if (s.relief) { if (s.relief.left > 1) s.relief = { ...s.relief, left: s.relief.left - 1 }; else delete s.relief; }
  for (const k of ["quiet", "slack", "strike", "fine"] as const) if (s[k]) { s[k]!--; if (!s[k]) delete s[k]; }
  return s;
}

/** Old Unity a City lets go of this turn. */
export const loosened = (x: Site, habits: Habits) => Math.min(x.debt, flush(x.debt) * mod("unityDrain", x, habits));

/** Goods from the site's own good, before any side works. `cut` is pollution, 0..1. */
export function siteOutput(site: Site, cut: number, habits: Habits): number {
  const keep = (1 - cut) * (1 - troubleCut(site.trouble, site.unpaid, bite(site, habits))) * mod("output", site, habits) * (site.poor ? C.hardGround.output : 1) * (site.slack ? C.cards.slack : 1) * (site.fief ? 0 : 1); // granted land feeds its army and nobody else
  if (site.tier === "settlement") return extractionOutput(site.bar) * keep;
  return site.tier === "community" ? C.unity.communityOutput * keep : 0;
}
export function cityCulture(site: Site, cut: number, habits: Habits): number {
  if (site.tier !== "city" || site.wreck || site.strike) return 0;
  return culturePerTurn(usefulLuxury(site)) * (1 - cut) * mod("culture", site, habits) + pilgrims(site, habits);
}
/** Luxury that still makes Culture. */
export const usefulLuxury = (x: Site) => (has("luxuryUse", x) ? Math.min(x.bar, extra("luxuryUse", x)) : x.bar);
export const ideas = (x: Site, habits: Habits) => x.bar * C.luxury.ideasPerLuxury * mod("ideas", x, habits) + extra("ideasFromUnity", x) * loosened(x, habits);
/** Culture from the festivals of a close-knit Community. */
export const kinCulture = (x: Site, habits: Habits) => (x.tier === "community" ? (C.scoring.kinMost * Math.max(0, x.bar - C.scoring.kinFrom)) / (100 - C.scoring.kinFrom) * (1 + extra("festivals", x, habits)) : 0);
/** Culture from a holy hill as the old loyalties loosen. */
export const pilgrims = (x: Site, habits: Habits) => (x.tier === "city" ? extra("pilgrims", x) * loosened(x, habits) : 0);
/** The Extraction above which a site fouls its neighbours. */
export const foulsFrom = (x: Site, habits: Habits) => C.pollution.threshold * mod("foulsFrom", x, habits);
/** Faith a Community makes in a turn. */
export const faith = (x: Site) => (x.tier === "community" && !x.wreck && x.owner >= 0 && x.bar >= C.faith.from ? x.bar * C.faith.perUnity : 0);
