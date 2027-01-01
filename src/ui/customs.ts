import { CONFIG as C } from "../config.ts";
import { CUSTOMS, barOf, customCost, held, nextCost, replaces } from "../engine/customs.ts";
import { causes, habitsOf, mod, type Cause, type Effect, type EffectKey, type Habits } from "../engine/effects.ts";
import { whyNot } from "../engine/game.ts";
import * as R from "../engine/rules.ts";
import type { CustomBar, CustomId, GameState, Site } from "../engine/types.ts";
import { esc, n0, n1, pct } from "./text.ts";

/** Everything the player sees of customs. */
const by = (id: CustomId, on: EffectKey) => pct(Math.abs((C.customs.list[id].effects as readonly Effect[]).find((e) => e.on === on)!.by));
const fed = C.customs.fullAtLuxury;
export const CUSTOM: Record<CustomId, { text: string; why: string }> = {
  fallow: { text: `Trouble in Settlements at 100% takes ${by("fallow", "trouble")} less: fewer materials and less lost output.`, why: "Land that is rested now and then breaks less often." },
  wells: { text: `Your sites foul each other up to ${by("wells", "foul")} less, the more Extraction is doing the fouling. Rivals feel it in full.`, why: "Neighbours who share water learn to mind what they pour into it." },
  digging: { text: `Settlements make up to ${by("digging", "output")} more, growing with Extraction. Inherited Extraction drains ${by("digging", "extractionDrain")} slower.`, why: "Deeper pits give more, and take longer to heal." },
  guestright: { text: `Inherited Unity drains ${by("guestright", "unityDrain")} faster in Cities.`, why: "A people who owe every stranger a meal open up sooner." },
  bloodprice: { text: `Feuds in Communities at 100% take ${by("bloodprice", "trouble")} less: less grain, less lost output and less harm to the army.`, why: "A death paid for in goods need not be paid for in deaths." },
  sworn: { text: `Armies from Communities tire up to ${by("sworn", "tiring")} less far from home, growing with their Community's Unity.`, why: "Men bound by oath carry a piece of home with them." },
  granaries: { text: `Cities eat up to ${by("granaries", "appetite")} less grain, in full from Luxury ${fed}. A defunded City needs ${pct(C.defund.payShare * mod("defundShare", { tier: "city", bar: 0, buildings: [] as Site["buildings"] } as Site, ["granaries"]))} of its bill, not ${pct(C.defund.payShare)}.`, why: "Stores kept for everybody waste less, and carry a City through a bad year." },
  simpletable: { text: `Luxury grows ${by("simpletable", "luxuryGrowth")} slower, and Cities make ${by("simpletable", "ideas")} fewer Ideas.`, why: "When the great eat plainly, nobody feels owed a feast." },
  patronage: { text: `Cities make up to ${by("patronage", "culture")} more Culture, for a bill up to ${by("patronage", "bill")} higher. Both are in full from Luxury ${fed}.`, why: "Poets and builders cost money, and are remembered." },
};
const BAR_NAME: Record<CustomBar, string> = { extraction: "Extraction", unity: "Unity", luxury: "Luxury" };
export const customName = (id: CustomId) => C.customs.list[id].name;

const row = (a: string, b: string) => `<div class="row"><span>${a}</span><b>${b}</b></div>`;
/** How much of it is at work, in words. */
export const ripe = (c: Cause) => (Math.abs(c.at - 1) < 0.005 ? "" : c.e.fades || c.e.wears && !c.e.grows ? `, ${pct(c.at)} left` : c.kind === "legacy" && !c.e.grows ? `, at ${pct(c.at)}` : `, ${pct(c.at)} grown`);
/** One row for each custom, trait, building or memory that changes a figure, for its tooltip. */
export const causeRow = (c: Cause) => row(`${c.label}${ripe(c)}`, `× ${c.times.toFixed(2)}`);
export const because = (on: EffectKey, x: Site, habits: Habits, at?: number) => causes(on, x, habits, at).filter((c) => Math.abs(c.times - 1) > 0.004).map(causeRow).join("");
export const becauseOf = (s: GameState, on: EffectKey, x: Site, at?: number) => because(on, x, habitsOf(s, x.owner), at);

/** The cheapest custom still worth pointing out: one for a bar that has none. */
export const canAdopt = (s: GameState, p: number) => { const c = nextCost(s, p); return c !== null && s.players[p].ideas + 1e-9 >= c; };

export function customsPanel(s: GameState, me: number): string {
  const mine = held(s, me), next = nextCost(s, me), L = R.ledger(s, me), costs = C.customs.costs;
  const sect = (["extraction", "unity", "luxury"] as const).map((bar) => {
    const now = mine.find((id) => barOf(id) === bar);
    const opts = CUSTOMS.filter((id) => barOf(id) === bar).map((id) => {
      const a = { type: "custom", id } as const, why = whyNot(s, me, a), kept = id === now, cost = customCost(s, me, id);
      return `<div class="opt${kept ? " kept" : ""}"><div><b>${customName(id)}</b><p>${CUSTOM[id].text}</p></div>${kept ? "<em>Yours</em>" : `<span${why ? ` data-tip="why:${esc(why)}"` : ""}><button data-do="act" data-arg="${esc(JSON.stringify(a))}"${why ? " disabled" : ""}>${replaces(s, me, id) ? `Swap, ${cost}` : `${cost} Ideas`}</button></span>`}</div>`;
    }).join("");
    return `<section><h2>${BAR_NAME[bar]}</h2><p class="fine">${now ? `Your people keep ${customName(now)}.` : "No custom yet."}</p>${opts}</section>`;
  }).join("");
  return `<header><div><h1>Customs</h1><p>Lasting habits of your whole people</p></div><button class="quiet" data-do="close">Close</button></header>
    <section>${row("Ideas", n1(s.players[me].ideas))}${row("Next turn", `<span data-tip="calc:ideas:">${L.ideas > 0 ? `+${n1(L.ideas)}` : "0"}</span>`)}<p>${next === null ? `You have all three.` : `You can keep one for each bar. Your next costs <b>${n0(next)} Ideas</b>.`} ${next === costs[0] ? `After that, ${costs[1]} and then ${costs[2]}. ` : ""}Changing one for another on the same bar costs ${C.customs.swapCost}.</p>${L.ideas > 0 || s.players[me].ideas > 0 ? "" : `<p class="fine">Only Cities make Ideas, so you have a while to choose.</p>`}</section>${sect}`;
}
