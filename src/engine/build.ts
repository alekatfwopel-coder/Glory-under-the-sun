import { BUILDINGS, CARDS, type Building, type Card } from "../buildings.ts";
import { CONFIG as C } from "../config.ts";
import { chapterCard, STORIES, STORY_IDS, type Story, type StoryId } from "../stories.ts";
import { extra, has, LEGACY, mod } from "./effects.ts";
import { chance } from "./hash.ts";
import { armiesOf, armyHomedAt, sitesOf } from "./rules.ts";
import type { BuildingId, CardId, GameState, LegacyId, PeopleId, Site, TraitId } from "./types.ts";

/** Buildings: what a place is offered, how work goes on, and what is left when it advances. */
export const IDS = Object.keys(BUILDINGS) as BuildingId[];
export const plan = (id: BuildingId): Building => BUILDINGS[id];
export const giftsAt = (x: Site) => (x.legacies ?? []).filter((l) => LEGACY[l.id].kind === "gift").length;

function open(s: GameState, x: Site, id: BuildingId): boolean {
  const b = plan(id);
  if (b.tier !== x.tier || b.war || b.people || (b.trait && !x.traits?.includes(b.trait))) return false;
  if (!b.trait && x.tier === "settlement" && b.family !== "any" && b.family !== x.type) return false;
  switch (b.needs) {
    case "vein": return !!x.traits?.some((t) => (C.land.traits[t].effects as readonly { on: string }[]).some((e) => e.on === "sideGold"));
    case "gift": return giftsAt(x) > 0;
    case "gifts2": return giftsAt(x) > 1;
    case "sacked": return s.stats.conquests.some((c) => c.owner === x.owner && c.kind === "sack");
    case "army": return !!armyHomedAt(s, x.key) || armiesOf(s, x.owner).length > 0;
    default: return true;
  }
}
/** A short, local choice, always the same for the same place, past and tier. */
export function offerFor(s: GameState, x: Site): BuildingId[] {
  const o = C.slots.offer, fit = IDS.filter((id) => open(s, x, id)), by = (fam: string) => fit.filter((id) => plan(id).family === fam)
    .map((id) => ({ id, at: chance(s.seed, x.key, x.tier, id) })).sort((a, b) => a.at - b.at).map((y) => y.id);
  const pick = x.tier === "settlement" ? [...by(x.type).slice(0, o.own), ...by("any").slice(0, o.any)]
    : [...new Set(fit.map((id) => plan(id).family))].filter((f) => f !== "trait").flatMap((f) => by(f).slice(0, o.family));
  return [...pick, ...by("trait")];
}
/** What one people alone can build. It goes with whoever holds the place. */
export const ownWork = (p: PeopleId): BuildingId => IDS.find((id) => plan(id).people === p)!;
export const offerOf = (s: GameState, x: Site): BuildingId[] => {
  const who = s.players[x.owner]?.people, mine = who && ownWork(who), list = x.offer ?? offerFor(s, x);
  return mine && plan(mine).tier === x.tier ? [mine, ...list] : list;
};

// ---------- advancing ----------
/** What its finished buildings would leave behind if it advanced now. */
export const leaves = (x: Site) => x.buildings.filter((id) => plan(id).legacy).map((id) => ({ id, at: Math.round(x.bar) / 100 }));
const TRAIT_NAME: Record<TraitId, string> = {
  highrock: "on the Rock", ruins: "of the Ruins", holyhill: "under the Hill", copper: "of the Copper Hills", salt: "the White", marble: "the Pale",
  pitch: "of the Black Springs", pigment: "the Red", turquoise: "the Blue", cedar: "of the Cedars", clay: "of the Tablets", ford: "at the Ford",
  pasture: "of the Horses", spring: "of the Sweet Water", crossing: "of the Roads", incense: "the Fragrant",
};
/** The name its strongest memory gives it, the newest if two are equal, or else the land. */
export function bynameOf(x: Site): string | undefined {
  const top = (x.legacies ?? []).reduce<{ id: keyof typeof LEGACY; at: number } | null>((m, l) => (!m || l.at >= m.at ? l : m), null);
  return top ? LEGACY[top.id].byname : x.traits?.length ? TRAIT_NAME[x.traits[0]] : undefined;
}
export const fullName = (x: Site) => (x.byname ? `${x.name} ${x.byname}` : x.name);

/** The site on the first turn of its next tier. */
export function advanced(x: Site): Site {
  const left = leaves(x), next: Site = {
    ...x, tier: x.tier === "settlement" ? "community" : "city", debt: x.bar * mod("inherits", x), bar: 0, resent: undefined, trouble: 0, unpaid: false, buildings: [], works: [],
    defunded: false, idle: false, lastPay: null, ...(left.length ? { legacies: [...(x.legacies ?? []), ...left] } : {}),
  };
  delete next.eased; delete next.steadfast; delete next.fief; delete next.rooted; delete next.offer; delete next.card; delete next.plot; delete next.quiet; delete next.slack;
  if (next.tier === "community") next.bar = Math.min(100, extra("unityStart", next));
  const name = bynameOf(next);
  if (name) next.byname = name;
  return next;
}

// ---------- building ----------
/** Materials a turn to keep a site's finished buildings working. */
export const upkeepRate = (x: Site) => C.slots.upkeep[x.tier] * x.buildings.length;
export const started = (x: Site, id: BuildingId) => x.buildings.includes(id) || !!x.works?.some((w) => w.id === id);
/** A great monument beyond the first stands beside it and takes no slot of its own. */
export const again = (x: Site, id: BuildingId) => id === "monument" && x.buildings.includes(id) && !x.works?.some((w) => w.id === id) && has("monumentAgain", x);
export const slotsUsed = (x: Site) => x.buildings.length + (x.works ?? []).filter((w) => !x.buildings.includes(w.id)).length;
export const slotAt = (x: Site) => C.slots.unlockAt[x.tier].map((t) => t + Math.round(extra("slotBar", x)));
export const slotsOpen = (x: Site) => slotAt(x).filter((t) => x.bar >= t).length;
/** Why this can't be started here, or null. Money is never the reason: work that can't be paid for waits. */
export function whyNotBuild(s: GameState, x: Site, id: BuildingId): string | null {
  const b = plan(id) as Building | undefined;
  if (!b || b.tier !== x.tier) return "Wrong kind of site.";
  if (started(x, id) && !again(x, id)) return x.buildings.includes(id) ? "Already built." : "Already being built.";
  if (!offerOf(s, x).includes(id)) return "Nobody here knows how.";
  if (x.wreck) return "In ruins.";
  if (b.family === "restraint" && has("noRestraint", x)) return "The Palace won't hear of it.";
  if (b.unique && sitesOf(s, x.owner).some((y) => started(y, id))) return "One is enough for a whole people.";
  if (again(x, id)) return null;
  const at = slotAt(x), used = slotsUsed(x);
  return used >= at.length ? "Every slot is used." : used >= slotsOpen(x) ? `Next slot opens at ${at[used]}.` : null;
}
/** What one turn's share of the work costs. */
export const installment = (w: { cost: number; turns: number; paid: number }) => Math.min(w.cost - w.paid, w.cost / w.turns);
/** Puts this turn's payments into the works, and finishes those that are paid for. Only the site changes; gifts to the whole people are the caller's job. */
export function work(x: Site, paid: readonly BuildingId[]): { site: Site; done: BuildingId[] } {
  if (!x.works?.length || !paid.length) return { site: x, done: [] };
  const done: BuildingId[] = [], site: Site = { ...x, buildings: [...x.buildings] };
  site.works = x.works.map((w) => (paid.includes(w.id) ? { ...w, paid: w.paid + installment(w) } : w)).filter((w) => {
    if (w.paid < w.cost - 1e-6) return true;
    done.push(w.id);
    return false;
  });
  for (const id of done) {
    if (site.buildings.includes(id)) site.monuments = (site.monuments ?? 0) + 1; else site.buildings.push(id);
    for (const e of plan(id).effects) {
      if (e.on === "now" && e.good === "bar") site.bar = Math.max(0, site.tier === "city" ? site.bar + e.by : Math.min(100, site.bar + e.by));
      if (e.on === "loseTrait") { const t = plan(id).trait; site.traits = site.traits?.filter((y) => y !== t); }
      if (e.on === "remember" && site.legacies) for (const kind of ["gift", "scar"] as const) {
        const top: { id: LegacyId; at: number } | undefined = site.legacies.filter((l) => LEGACY[l.id].kind === kind).sort((a, b) => b.at - a.at)[0];
        if (top) site.legacies = site.legacies.map((l): { id: LegacyId; at: number } => (l === top ? { ...l, at: l.at * 2 } : l));
      }
    }
  }
  return { site, done };
}

// ---------- troubles with choices ----------
/** What a place is asking, whether it is a City's trouble or a chapter of a story. */
export const cardOf = (x: Site): Card | null => (!x.card ? null : x.card.id in STORIES ? chapterCard(x.card.id as StoryId, chapterOf(x, x.card.id as StoryId)) : CARDS[x.card.id as CardId]);
export const chapterOf = (x: Site, id: StoryId) => Math.min(2, x.plot?.open.find((o) => o.id === id)?.at ?? 0);
/** The card a City's riches bring up at the end of this turn, if any. */
export function cardDue(x: Site): CardId | null {
  if (x.owner < 0 || x.wreck || x.card || x.tier !== "city") return null;
  return (Object.keys(CARDS) as CardId[]).find((c) => { const { luxury: l, creed } = CARDS[c] as Card; return (!creed || x.creed !== undefined) && l !== undefined && x.bar >= l && !x.cards?.includes(c); }) ?? null;
}
/** The stories a place will have: its own land's if it has one, and others that fit its tier. Always the same for the same place. */
export function storiesFor(s: GameState, x: Site): StoryId[] {
  const fit = STORY_IDS.filter((id) => { const t: Story = STORIES[id]; return t.tier === x.tier && (!t.land || t.land === x.type); });
  const own = (id: StoryId) => ((STORIES[id] as Story).land ? 0 : 1);
  return fit.map((id) => ({ id, at: own(id) + chance(s.seed, x.key, x.tier, id) / 2 })).sort((a, b) => a.at - b.at).slice(0, C.stories.open).map((o) => o.id);
}
