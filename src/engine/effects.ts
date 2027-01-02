import { BUILDINGS, CARD_LEGACIES, type Fx, type Legacy } from "../buildings.ts";
import { CONFIG as C } from "../config.ts";
import type { BuildingId, CustomId, GameState, LegacyId, PeopleId, Site, SiteType, Tier, TraitId } from "./types.ts";

/**
 * Lasting changes to the rules of a site, written as data in config. The formulas ask "what changes
 * this figure here?" and the tooltips ask the same question, so neither needs to know who is asking.
 * They come from the land, a people's customs, standing buildings and what old ones left behind.
 */
export type EffectKey =
  // Shares added to a figure
  | "output" | "culture" | "bill" | "appetite" | "ideas" | "defundShare"
  | "extractionGrowth" | "unityGrowth" | "luxuryGrowth" | "extractionDrain" | "unityDrain"
  | "trouble" | "foul" | "foulsFrom" | "fouledBy" | "draws" | "floodLoss" | "inherits"
  | "tiring" | "defence" | "attackerLoss" | "army" | "armyUpkeep" | "cityPay" | "garrisonDrain" | "heal" | "homeUnity" | "raiseHealth" | "songs" | "raiseCost" | "grace" /** turns at 100% before trouble */ | "cityDrill" /** Unity added to an army raised in a City */ | "obeliskCost"
  | "buildCost" | "repairCost" | "monumentCost" | "monumentCulture" | "foundCost" | "secession" | "prize"
  | "vein" /** what the land's vein gives in gold */
  | "sellPrice" | "healAll" | "cleanAll" | "hated" /** felt by the whole people, or by whoever attacks them */
  | "guards" /** walls of your other sites within reach */ | "rivalWells" /** rivals on the same aquifer */ | "drinks" /** everybody on it */ | "fumes" /** neighbours, whatever the bar */
  // Shares of output paid again in another good
  | "sideGold" | "sideMaterials" | "sideGrain"
  // Amounts
  | "crossing" | "pilgrims" /** Culture for each old Unity let go */ | "ideasFromUnity" | "give" /** of `good`, each turn */ | "now" /** once, when finished */ | "onFlood"
  | "unityStart" | "troubleFrom" | "extractionCap" | "canalReach" | "moves" | "slotBar" | "windfall" /** 0 to this much gold */ | "matchmaking" /** Unity for the nearest other Community */ | "lift" /** Unity a turn here */
  | "luxuryUse" /** Luxury above this makes no Culture */ | "oldGood" | "lender"
  // Felt by a whole people wherever they are, as shares or amounts
  | "foundReach" | "foundPrice" | "foundStart" | "buyPrice" | "raids" | "dread" /** armies coming against a place */ | "hungrier" /** stores of places they besiege */ | "freeCopies"
  // Switches
  | "loseTrait" | "fellsAt" | "unityHold" | "noRestraint" | "monumentAgain" | "foresight" | "remember"
  // War round
  | "stores" | "sortie" | "awe" | "slowsFoes"
  // Peoples
  | "festivals" | "drill" /** Unity added to an army bought here */ | "clears" /** debt in your Communities nearby */ | "hauling" /** Extraction an obelisk uses */ | "thought" /** one more great thought for a whole people */;
export interface Effect extends Omit<Fx, "in"> {
  /** Tiers it works in. */
  in: readonly Tier[];
  /** Kinds of land it works on, if not all. */
  types?: readonly SiteType[];
  // `by`: share added to the figure (0.2 is a fifth more, -0.4 is two fifths less), or an amount.
  // `grows`: grows with the site's own bar, in full at 100, or at Luxury 50 in a City. `fades`: the other way round.
  // `from`: nothing until this much on the bar, then grows evenly to full at 100. `cap`: the most it can come to, where it counts things.
  /** Fades as the site's `worn` rises. */
  wears?: boolean;
}
/** One reason a figure is not what it would be elsewhere. `at` is how much of it is at work, 0 to 1 (an Archive can double it). */
export interface Cause { id: CustomId | PeopleId | TraitId | BuildingId | LegacyId | "patron" | "creed"; kind: "land" | "people" | "custom" | "building" | "legacy" | "faith"; label: string; by: number; at: number; times: number; e: Effect }
/** What a whole people brings to every site: who they are, then the customs they keep. */
export type Habits = readonly (CustomId | PeopleId)[];

const NONE: Habits = [];
export const habitsOf = (s: GameState, p: number): Habits => {
  const q = s.players[p], own = q?.customs ?? NONE;
  return q?.people ? [q.people, ...own] : own;
};
export const ripeness = (x: Site) => Math.min(1, x.bar / (x.tier === "city" ? C.customs.fullAtLuxury : 100));
/** How much of an effect is at work, 0 to 1. */
const strength = (e: Effect, x: Site) => (e.grows ? ripeness(x) : e.fades ? 1 - ripeness(x) : e.from !== undefined ? Math.max(0, x.bar - e.from) / (100 - e.from) : 1) * (e.wears ? 1 - (x.worn ?? 0) : 1);

const ALL: readonly Tier[] = ["settlement", "community", "city"];
/** What every gift and scar is, by the building or the trouble that left it. */
export const LEGACY = Object.fromEntries([...Object.entries(BUILDINGS).filter(([, b]) => b.legacy).map(([id, b]) => [id, b.legacy!]), ...Object.entries(CARD_LEGACIES)]) as Record<LegacyId, Legacy>;
type Index = Partial<Record<EffectKey, Partial<Record<string, { label: string; list: Effect[] }>>>>;
/** Effects by the figure they touch, so the formulas, which ask constantly, can skip the rest. */
const index = (list: [string, string, readonly (Fx | Effect)[], readonly Tier[]][]): Index => {
  const out: Index = {};
  for (const [id, label, effects, tiers] of list) for (const e of effects) ((out[e.on] ??= {})[id] ??= { label, list: [] }).list.push({ ...e, in: e.in ?? tiers });
  return out;
};
const LAND = index(Object.entries(C.land.traits).map(([id, t]) => [id, t.name, t.effects as readonly Effect[], ALL]));
const CUSTOM = index(Object.entries(C.customs.list).map(([id, t]) => [id, t.name, t.effects as readonly Effect[], ALL]));
const PEOPLE = index(Object.entries(C.peoples).map(([id, t]) => [id, t.name, t.effects as readonly Effect[], ALL]));
const BUILT = index(Object.entries(BUILDINGS).map(([id, b]) => [id, b.name, b.effects, [b.tier]]));
const LEFT = index(Object.entries(LEGACY).map(([id, l]) => [id, l.name, l.effects, ALL]));
const FAITH = index([["patron", "", C.faith.patron.effects as readonly Effect[], ALL], ["creed", C.faith.creed.name, C.faith.creed.effects as readonly Effect[], ALL]]);
/** The god each kind of place keeps. */
export const GODS: Record<SiteType, string> = { mine: "The Smith Below", floodplain: "The River Mother", canal: "The Keeper of Measures", oasis: "The Lady of the Well" };
/** Whether its old god is still the one it prays to. */
export const keepsGod = (x: Site) => !!x.god && x.tier !== "settlement" && x.creed === undefined;
const NO_CAUSE: Cause[] = [];

export function causes(on: EffectKey, x: Site, habits: Habits, at?: number): Cause[] {
  const land = x.traits?.length ? LAND[on] : undefined, custom = habits.length ? CUSTOM[on] : undefined, folk = habits.length ? PEOPLE[on] : undefined;
  const built = x.buildings.length && !x.idle ? BUILT[on] : undefined, left = x.legacies?.length ? LEFT[on] : undefined;
  const holy = x.tier !== "settlement" && (x.god || x.creed !== undefined) ? FAITH[on] : undefined;
  if (!land && !custom && !folk && !built && !left && !holy) return NO_CAUSE;
  const out: Cause[] = [];
  const add = (from: Index[EffectKey], id: Cause["id"], kind: Cause["kind"], scale: number) => {
    const hit = from![id];
    if (hit) for (const e of hit.list) if (e.in.includes(x.tier) && (!e.types || e.types.includes(x.type))) {
      const g = (kind === "custom" && e.grows && at !== undefined ? at : strength(e, x)) * scale;
      out.push({ id, kind, label: hit.label || GODS[x.type], by: e.by, at: g, times: Math.max(0, 1 + e.by * g), e });
    }
  };
  if (land) for (const id of x.traits!) add(land, id, "land", 1);
  if (built) for (const id of x.buildings) add(built, id, "building", 1);
  if (left) for (const l of x.legacies!) add(left, l.id, "legacy", l.at);
  if (folk) for (const id of habits) add(folk, id, "people", 1);
  if (custom) for (const id of habits) add(custom, id, "custom", 1);
  if (holy) add(holy, x.creed !== undefined ? "creed" : "patron", "faith", 1);
  return out;
}
/** What their Ideas change for a whole people, wherever they are, as an amount. */
export const wide = (on: EffectKey, habits: Habits) => { let t = 0; const d = CUSTOM[on]; if (d) for (const id of habits) for (const e of d[id]?.list ?? []) t += e.by; return t; };
export const wideOf = (on: EffectKey, habits: Habits) => habits.filter((id) => CUSTOM[on]?.[id]).map((id) => CUSTOM[on]![id]!.label).join(" and ");
/** What the figure is multiplied by, all told. */
export const mod = (on: EffectKey, x: Site, habits: Habits = NONE, at?: number) => { let m = 1; for (const c of causes(on, x, habits, at)) m *= c.times; return m; };
/** For effects that are an amount in themselves, such as a share of output paid again in gold. */
export const extra = (on: EffectKey, x: Site, habits: Habits = NONE) => { let m = 0; for (const c of causes(on, x, habits)) m += c.by * c.at; return m; };
/** For switches. */
export const has = (on: EffectKey, x: Site) => causes(on, x, NONE).length > 0;
/** For whole steps, which a weak gift is too little for. */
export const steps = (on: EffectKey, x: Site) => causes(on, x, NONE).reduce((t, c) => t + (c.at >= 0.5 ? c.by : 0), 0);
/** What makes trouble bite harder or softer, packed into a tooltip's key. */
export const biters = (list: readonly Cause[]) => list.filter((c) => Math.abs(c.times - 1) > 0.004).map((c) => `${c.label}~${Math.round(c.times * 1000) / 1000}`).join("+");
