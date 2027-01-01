import { CONFIG as C } from "../config.ts";
import type { CustomId, GameState, Site, Tier } from "./types.ts";

/**
 * Lasting changes to the rules of a site, written as data in config. The formulas ask "what changes
 * this figure here?" and the tooltips ask the same question, so neither needs to know who is asking.
 */
export type EffectKey =
  | "output" | "culture" | "bill" | "appetite" | "ideas" | "defundShare"
  | "extractionGrowth" | "unityGrowth" | "luxuryGrowth" | "extractionDrain" | "unityDrain"
  | "trouble" | "foul" | "tiring";
export interface Effect {
  on: EffectKey;
  /** Tiers it works in. */
  in: readonly Tier[];
  /** Share added to the figure: 0.2 is a fifth more, -0.4 is two fifths less. */
  by: number;
  /** Grows with the site's own bar: in full at 100, or at Luxury 50 in a City. */
  grows?: boolean;
}
/** One reason a figure is not what it would be elsewhere. `at` is how far it has grown, 0 to 1. */
export interface Cause { id: CustomId; by: number; at: number; times: number }
export type Habits = readonly CustomId[];

const NONE: Habits = [];
export const habitsOf = (s: GameState, p: number): Habits => s.players[p]?.customs ?? NONE;
export const ripeness = (x: Site) => Math.min(1, x.bar / (x.tier === "city" ? C.customs.fullAtLuxury : 100));

export function causes(on: EffectKey, x: Site, habits: Habits, at = ripeness(x)): Cause[] {
  const out: Cause[] = [];
  for (const id of habits) for (const e of C.customs.list[id].effects as readonly Effect[])
    if (e.on === on && e.in.includes(x.tier)) { const g = e.grows ? at : 1; out.push({ id, by: e.by, at: g, times: 1 + e.by * g }); }
  return out;
}
/** What the figure is multiplied by, all told. */
export const mod = (on: EffectKey, x: Site, habits: Habits, at?: number) => causes(on, x, habits, at).reduce((m, c) => m * c.times, 1);
