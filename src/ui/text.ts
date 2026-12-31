import { CONFIG as C } from "../config.ts";
import type { BuildingId, Good, Personality, Site, SiteType, Tier } from "../engine/types.ts";

export const n0 = (x: number) => Math.round(x).toLocaleString("en-US");
export const n1 = (x: number) => (Math.abs(x) >= 100 ? n0(x) : String(Math.round(x * 10) / 10));
export const signed = (x: number, f = n0) => (x > 0 ? `+${f(x)}` : x < 0 ? `−${f(-x)}` : "0");
export const pct = (x: number) => `${Math.round(x * 100)}%`;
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
export const BUILDING: Record<BuildingId, { name: string; text: string }> = {
  deepworks: { name: "Deep works", text: "Extraction grows 50% faster." },
  tending: { name: "Tending crews", text: "Extraction grows 50% slower." },
  sideworks: { name: "Side works", text: "Adds 30% of its output again as a second good." },
  companytown: { name: "Company town", text: "Produces 10 instead of 5." },
  pridework: { name: "Pride work", text: "Unity grows 50% faster." },
  barracks: { name: "Barracks", text: `Its army is ${Math.round((C.slots.buildings.barracks.strengthMult - 1) * 100)}% stronger.` },
  austerity: { name: "Austere law", text: "Restraint. Luxury grows half as fast, for 15% less Culture and half the Ideas." },
  festival: { name: "Endless festival", text: "Double down. Luxury grows twice as fast." },
  monument: { name: "Great monument", text: `${C.slots.buildings.monument.cultureLump} Culture at once.` },
};
export const PERSONALITY: Record<Personality, { name: string; text: string }> = {
  builder: { name: "Builder", text: "Founds many Cities, guards them, rarely marches out." },
  raider: { name: "Raider", text: "Keeps proud Communities and lives by sacking yours." },
  balanced: { name: "Balanced", text: "A few Cities, good garrisons, strikes when it's easy." },
};
export const sideGood = (x: { type: SiteType }) => GOOD[C.siteTypes[x.type].sideGood];
export const barWord = (x: Site) => (x.tier === "city" ? n1(x.bar) : `${Math.round(x.bar)}%`);
