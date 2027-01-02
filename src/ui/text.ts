import { CONFIG as C } from "../config.ts";
import type { Good, Personality, Site, SiteType, Tier } from "../engine/types.ts";

const show = (x: number, least: number, most: number) => (Math.abs(x) < 0.5 / 10 ** most ? 0 : x).toLocaleString("en-US", { minimumFractionDigits: least, maximumFractionDigits: most });
/** Things that are counted whole, such as turns and sites. */
export const n0 = (x: number) => show(x, 0, 0);
/** Anything that can have a decimal shows exactly one. */
export const n1 = (x: number) => show(x, 1, 1);
/** Small gains, where one decimal would say nothing. */
export const few = (x: number) => (Math.abs(x) < 1 ? show(x, 1, 2) : n1(x));
/** Prices and rules, which are mostly whole: one decimal only if there is something in it. */
export const nt = (x: number) => show(x, 0, 1);
/** In tooltips: up to three decimals, and no empty ones. */
export const full = (x: number) => show(x, 0, 3);
export const signed = (x: number, f = n1) => (x > 0 ? `+${f(x)}` : x < 0 ? `−${f(-x)}` : "0");
export const pct = (x: number) => `${nt(x * 100)}%`;
export const fullPct = (x: number) => `${full(x * 100)}%`;
export const turns = (n: number) => `${n} turn${n === 1 ? "" : "s"}`;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const BAR: Record<Tier, string> = { settlement: "Extraction", community: "Unity", city: "Luxury" };
export const TIER: Record<Tier, string> = { settlement: "Settlement", community: "Community", city: "City" };
export const TYPE: Record<SiteType, string> = { mine: "Mine", floodplain: "Floodplain", canal: "Canal", oasis: "Oasis" };
export const GOOD: Record<Good, string> = { grain: "Grain", materials: "Materials", gold: "Gold" };

export const TYPE_RULE: Record<SiteType, string> = {
  mine: `Works steadily. Above ${C.pollution.threshold} Extraction it fouls every neighbouring site.`,
  floodplain: `The river floods every ${C.flood.period} turns and washes Extraction away, so it rarely reaches 100. Every floodplain shares the same flood.`,
  canal: `Extraction climbs half as fast again. Above ${C.pollution.threshold} it fouls only the canal sites downstream.`,
  oasis: "Shares ground water with the other oases on its aquifer. Their Extraction pushes this one's up, whoever owns them.",
};
export const PERSONALITY: Record<Personality, { name: string; text: string }> = {
  builder: { name: "Builder", text: "Founds many Cities, guards them, rarely marches out." },
  raider: { name: "Raider", text: "Keeps proud Communities and lives by sacking yours." },
  balanced: { name: "Balanced", text: "A few Cities, good garrisons, strikes when it's easy." },
};
export const barWord = (x: Site) => (x.tier === "city" ? n1(x.bar) : `${n1(x.bar)}%`);
