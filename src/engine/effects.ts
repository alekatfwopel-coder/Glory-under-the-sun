import { CONFIG as C } from "../config.ts";
import type { CustomId, GameState, Site, Tier, TraitId } from "./types.ts";

/**
 * Lasting changes to the rules of a site, written as data in config. The formulas ask "what changes
 * this figure here?" and the tooltips ask the same question, so neither needs to know who is asking.
 */
export type EffectKey =
  | "output" | "culture" | "bill" | "appetite" | "ideas" | "defundShare"
  | "extractionGrowth" | "unityGrowth" | "luxuryGrowth" | "extractionDrain" | "unityDrain"
  | "trouble" | "foul" | "foulsFrom" | "tiring"
  | "sideGold" | "sideMaterials" | "crossing" | "pilgrims"
  | "defence" | "attackerLoss" | "cityArmy" | "garrisonDrain"
  | "buildCost" | "repairCost" | "monumentCost" | "monumentCulture";
export interface Effect {
  on: EffectKey;
  /** Tiers it works in. */
  in: readonly Tier[];
  /** Share added to the figure: 0.2 is a fifth more, -0.4 is two fifths less. */
  by: number;
  /** Grows with the site's own bar: in full at 100, or at Luxury 50 in a City. */
  grows?: boolean;
  /** In full on fresh ground, fading evenly to nothing at 100. */
  fades?: boolean;
  /** Nothing until this much on the bar, then grows evenly to full at 100. */
  from?: number;
  /** The most it can come to, where it counts things. */
  cap?: number;
  /** Fades as the site's `worn` rises. */
  wears?: boolean;
}
/** One reason a figure is not what it would be elsewhere. `at` is how far it has grown, 0 to 1. */
export interface Cause { id: CustomId | TraitId; by: number; at: number; times: number; fades?: boolean; from?: number }
export type Habits = readonly CustomId[];

const NONE: Habits = [];
export const habitsOf = (s: GameState, p: number): Habits => s.players[p]?.customs ?? NONE;
export const ripeness = (x: Site) => Math.min(1, x.bar / (x.tier === "city" ? C.customs.fullAtLuxury : 100));
/** How much of an effect is at work, 0 to 1. */
const strength = (e: Effect, x: Site) => (e.grows ? ripeness(x) : e.fades ? 1 - ripeness(x) : e.from !== undefined ? Math.max(0, x.bar - e.from) / (100 - e.from) : 1);

type Found = [CustomId | TraitId, Effect];
/** Effects by the figure they touch, so the formulas, which ask constantly, can skip the rest. */
const index = (list: Record<string, { effects: readonly unknown[] }>) => {
  const out: Partial<Record<EffectKey, Found[]>> = {};
  for (const [id, d] of Object.entries(list)) for (const e of d.effects as Effect[]) (out[e.on] ??= []).push([id as TraitId, e]);
  return out;
};
const LAND = index(C.land.traits), CUSTOM = index(C.customs.list), NO_CAUSE: Cause[] = [];

export function causes(on: EffectKey, x: Site, habits: Habits, at?: number): Cause[] {
  const land = x.traits?.length ? LAND[on] : undefined, custom = habits.length ? CUSTOM[on] : undefined;
  if (!land && !custom) return NO_CAUSE;
  const out: Cause[] = [];
  if (land) for (const [id, e] of land) if (e.in.includes(x.tier) && x.traits!.includes(id as TraitId)) {
    const g = strength(e, x) * (e.wears ? 1 - (x.worn ?? 0) : 1);
    out.push({ id, by: e.by, at: g, times: 1 + e.by * g, fades: e.fades, from: e.from });
  }
  if (custom) for (const [id, e] of custom) if (e.in.includes(x.tier) && habits.includes(id as CustomId)) {
    const g = e.grows && at !== undefined ? at : strength(e, x);
    out.push({ id, by: e.by, at: g, times: 1 + e.by * g, fades: e.fades, from: e.from });
  }
  return out;
}
/** What the figure is multiplied by, all told. */
export const mod = (on: EffectKey, x: Site, habits: Habits, at?: number) => causes(on, x, habits, at).reduce((m, c) => m * c.times, 1);
/** For effects that are an amount in themselves, such as a share of output paid again in gold. */
export const extra = (on: EffectKey, x: Site, habits: Habits = NONE) => causes(on, x, habits).reduce((m, c) => m + c.by * c.at, 0);
