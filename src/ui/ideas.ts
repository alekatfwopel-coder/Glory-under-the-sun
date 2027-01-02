import { CONFIG as C } from "../config.ts";
import { causes, habitsOf, mod, type Cause, type Effect, type EffectKey, type Habits } from "../engine/effects.ts";
import { whyNot } from "../engine/game.ts";
import * as I from "../engine/ideas.ts";
import * as R from "../engine/rules.ts";
import type { Action, CustomBar, CustomId, GameState, Site } from "../engine/types.ts";
import { esc, full, n0, n1, nt, pct, signed, turns } from "./text.ts";

/** Everything the player sees of Ideas: what they do, who lives by them, and how they travel. */
const by = (id: CustomId, on: EffectKey) => pct(Math.abs((C.customs.list[id].effects as readonly Effect[]).find((e) => e.on === on)!.by));
const amount = (id: CustomId, on: EffectKey) => nt((C.customs.list[id].effects as readonly Effect[]).find((e) => e.on === on)!.by);
const fed = C.customs.fullAtLuxury;
export const IDEA: Record<CustomId, { text: string; why: string }> = {
  fallow: { text: `Trouble in Settlements at 100% takes ${by("fallow", "trouble")} less: fewer materials and less lost output.`, why: "Land that is rested now and then breaks less often." },
  wells: { text: `Your sites foul each other up to ${by("wells", "foul")} less, the more Extraction is doing the fouling. Rivals feel it in full.`, why: "Neighbours who share water learn to mind what they pour into it." },
  digging: { text: `Settlements make up to ${by("digging", "output")} more, growing with Extraction. Inherited Extraction drains ${by("digging", "extractionDrain")} slower.`, why: "Deeper pits give more, and take longer to heal." },
  furnace: { text: `Settlements on mines make up to ${by("furnace", "sideGold")} of their output again as gold, growing with Extraction.`, why: "Ore is heavy and cheap. What comes out of the fire is neither." },
  calendar: { text: `Every flood brings ${amount("calendar", "onFlood")} grain to each of your floodplains and canals, in Settlements and Communities.`, why: "Whoever knows the day the river rises has already sown." },
  starroads: { text: `You can found ${amount("starroads", "foundReach")} hex farther from your sites, for ${by("starroads", "foundPrice")} less.`, why: "The sand moves every night. The stars come back to the same place." },
  guestright: { text: `Inherited Unity drains ${by("guestright", "unityDrain")} faster in Cities.`, why: "A people who owe every stranger a meal open up sooner." },
  bloodprice: { text: `Feuds in Communities at 100% take ${by("bloodprice", "trouble")} less: less grain, less lost output and less harm to the army.`, why: "A death paid for in goods need not be paid for in deaths." },
  sworn: { text: `Armies from Communities tire up to ${by("sworn", "tiring")} less far from home, growing with their Community's Unity.`, why: "Men bound by oath carry a piece of home with them." },
  hillwatch: { text: `Walls of your Communities are up to ${by("hillwatch", "defence")} stronger, growing with Unity.`, why: "A boy on a hill with a fire ready is worth twenty men asleep." },
  harvest: { text: `Your armies cost ${by("harvest", "armyUpkeep")} less to keep.`, why: "Every house puts a measure aside, and nobody asks whose son will eat it." },
  ancestors: { text: `Songs of your armies' victories are worth twice the Culture, and festivals in Communities make ${by("ancestors", "festivals")} more.`, why: "The dead are good company, and they know all the words." },
  granaries: { text: `Cities eat up to ${by("granaries", "appetite")} less grain, in full from Luxury ${fed}. A defunded City needs ${pct(C.defund.payShare * mod("defundShare", { tier: "city", bar: 0, buildings: [] as Site["buildings"] } as Site, ["granaries"]))} of its bill, not ${pct(C.defund.payShare)}.`, why: "Stores kept for everybody waste less, and carry a City through a bad year." },
  simpletable: { text: `Luxury grows ${by("simpletable", "luxuryGrowth")} slower, and Cities make ${by("simpletable", "ideas")} less Learning.`, why: "When the great eat plainly, nobody feels owed a feast." },
  patronage: { text: `Cities make up to ${by("patronage", "culture")} more Culture, for a bill up to ${by("patronage", "bill")} higher. Both are in full from Luxury ${fed}.`, why: "Poets and builders cost money, and are remembered." },
  writtenlaw: { text: `A City left unpaid is ${by("writtenlaw", "secession")} less likely to secede.`, why: "People will put up with a great deal if they can read where it says so." },
  script: { text: `All you sell at the market fetches ${by("script", "sellPrice")} more gold.`, why: "A price that is written down is harder to talk away." },
  siegecraft: { text: `When you besiege a place, its stores run out ${by("siegecraft", "hungrier")} faster.`, why: "It is learned from the inside first, by people eating their donkeys." },
  castles: { text: `Walls of your Communities and Cities are ${by("castles", "defence")} stronger.`, why: "They brought a man who had built nine of them, and had been thrown out of eight." },
  banking: { text: `Cities cost ${by("banking", "bill")} less gold.`, why: "The gold is in one town, the promise is in another, and somehow both can be spent." },
  post: { text: `All your armies march ${amount("post", "moves")} hex farther each turn.`, why: "A fresh horse every thirty miles, and no questions asked of the rider." },
  fear: { text: `Your armies fight ${by("fear", "dread")} stronger against places.`, why: "Half the work is done by the people who got away." },
  longride: { text: "New armies start at full health.", why: "They were born in the saddle, so there is nobody to train." },
  bills: { text: `Buying at the market costs ${nt(C.trade.buyMarkup * 0.75)} times the selling price, not ${C.trade.buyMarkup}.`, why: "The gold stays in the chest. Only the paper travels." },
  furrow: { text: `Your sites foul their neighbours from ${nt(C.pollution.threshold * 1.125)} Extraction, not ${C.pollution.threshold}.`, why: "Plough it longer and shallower, and the poison stays where it was." },
  oath: { text: `A Community can stand at 100% Unity for ${amount("oath", "grace")} turns before feuds begin.`, why: "They all swore on the same stone. It holds, for a while." },
  barracks: { text: `Armies raised in a City start with ${amount("barracks", "cityDrill")} more Unity, and city life wears it down ${by("barracks", "garrisonDrain")} slower.`, why: "Take boys from forty villages, and teach them there is only one." },
  shareout: { text: `Your raids carry off ${by("shareout", "raids")} more.`, why: "Each man rides home with his own share, so each man looks harder." },
  ledgers: { text: `Buildings and repairs cost ${by("ledgers", "buildCost")} less.`, why: "You would be amazed how many bricks were never there." },
  fire: { text: `Anyone who attacks your Cities loses ${by("fire", "attackerLoss")} more health.`, why: "Water makes it worse. Nobody will say what is in it." },
  muster: { text: `Raising or buying an army costs ${by("muster", "raiseCost")} less.`, why: "Every name is on the roll, with what he was given and what he owes." },
  cord: { text: `Monuments and obelisks cost ${by("cord", "monumentCost")} less.`, why: "Forty men with a wet string can lay a floor a mile wide, and get it flat." },
  charter: { text: `New Settlements start at ${amount("charter", "foundStart")} Extraction.`, why: "The founders left home with a contract, a list of tools and no return fare." },
  paper: { text: `Cities make up to ${by("paper", "ideas")} more Learning, in full from Luxury ${fed}, and teaching an Idea to another place is free.`, why: "It is made of rags, and it is lighter than any stone they ever carved." },
};
const BAR_NAME: Record<CustomBar, string> = { extraction: "Extraction", unity: "Unity", luxury: "Luxury" };
export const ideaName = (id: CustomId) => C.customs.list[id].name;
/** Where it comes to people, or whose alone it is. */
const BORN: Record<string, string> = { mine: "mines", floodplain: "floodplains", canal: "canals", oasis: "oases", crossing: "caravan crossings", pasture: "horse pasture", highrock: "high rock", holyhill: "holy hills", ruins: "old ruins", clay: "clay banks", besieged: "any City that has been besieged" };
export const bornOf = (id: CustomId) => { const d = I.idea(id); return d.power !== undefined ? `${d.power ? "The East" : "The West"} teaches it, to one people only.` : d.people ? `Only the ${C.peoples[d.people].name} can think of it.` : `It comes to people on ${(d.born ?? []).map((b) => BORN[b]).join(" and ")}.`; };
export const ideaTip = (id: CustomId, s: GameState | null) => {
  const v = s && I.invention(s, id, 0), x = v && s.sites[v.site];
  return `${IDEA[id].text}</p><p>${IDEA[id].why}</p><p>An Idea for ${BAR_NAME[I.barOf(id)]}. ${bornOf(id)}${v && x ? ` ${v.lost ? "It is lost: nobody alive remembers it." : `${v.from !== undefined ? `${v.from ? "The East" : "The West"} taught it to the ${esc(s.players[v.by].name)} in ${x.name}` : `The ${esc(s.players[v.by].name)} thought of it in ${x.name}`} on turn ${v.turn}.`}` : ""}`;
};

const tip = (text: string, key: string) => `<span data-tip="${key}">${text}</span>`;
const row = (a: string, b: string) => `<div class="row"><span>${a}</span><b>${b}</b></div>`;
/** How much of it is at work, in words. */
export const ripe = (c: Cause) => (Math.abs(c.at - 1) < 0.005 ? "" : c.e.fades || c.e.wears && !c.e.grows ? `, ${pct(c.at)} left` : c.kind === "legacy" && !c.e.grows ? `, at ${pct(c.at)}` : `, ${pct(c.at)} grown`);
/** One row for each Idea, trait, building or memory that changes a figure, for its tooltip. */
export const causeRow = (c: Cause) => row(`${c.label}${ripe(c)}`, `× ${full(c.times)}`);
export const because = (on: EffectKey, x: Site, habits: Habits, at?: number) => causes(on, x, habits, at).filter((c) => Math.abs(c.times - 1) > 0.004).map(causeRow).join("");
export const becauseOf = (s: GameState, on: EffectKey, x: Site, at?: number) => because(on, x, habitsOf(s, x.owner), at);

/** Own places where a great thought is waiting to be had. */
export const thinking = (s: GameState, p: number) => R.sitesOf(s, p).filter((x) => I.thoughts(s, x).length > 0);
/** Ideas they know and have room to live by, for nothing. */
export const idle = (s: GameState, p: number) => I.known(s, p).filter((id) => !I.held(s, p).includes(id) && !I.replaces(s, p, id));
const go = (s: GameState, me: number, label: string, a: Action, cls = "") => { const why = whyNot(s, me, a); return `<span${why ? ` data-tip="why:${esc(why)}"` : ""}><button class="${cls}" data-do="act" data-arg="${esc(JSON.stringify(a))}"${why ? " disabled" : ""}>${label}</button></span>`; };
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function ideasPanel(s: GameState, me: number): string {
  const mine = I.held(s, me), know = I.known(s, me), L = R.ledger(s, me), ready = thinking(s, me), room = I.room(s, me);
  const opt = (id: CustomId) => {
    const kept = mine.includes(id), at = I.knownAt(s, me, id), old = I.replaces(s, me, id), cost = I.practiseCost(s, me, id);
    return `<div class="opt${kept ? " kept" : ""}"><div><b>${ideaName(id)}</b><p>${IDEA[id].text}</p><p class="fine">${at.length === 1 ? `Known only in ${at[0].name}. Lose that place and you lose the Idea.` : `Known in ${list(at.map((x) => x.name))}.`}</p></div>${kept ? "<em>You live by it</em>" : go(s, me, old ? `Change, ${nt(cost)}` : "Live by it", { type: "custom", id })}</div>`;
  };
  const sect = (["extraction", "unity", "luxury"] as const).map((bar) => {
    const here = know.filter((id) => I.barOf(id) === bar).sort((a, b) => Number(mine.includes(b)) - Number(mine.includes(a))), left = I.thoughtsLeft(s, me, bar), at = C.customs.thinkAt[bar];
    const more = [left.any ? "one of any kind" : "", left.own ? ideaName(left.own) : ""].filter(Boolean);
    return `<section><h2>${BAR_NAME[bar]}</h2>${here.map(opt).join("") || "<p>You know no Idea for it yet.</p>"}<p class="fine">${more.length ? `Your people can still think of ${list(more)}, in a ${bar === "extraction" ? "Settlement" : bar === "unity" ? "Community" : "City"} at ${at}${bar === "luxury" ? " Luxury" : `% ${BAR_NAME[bar]}`}.` : "Your people have had all their own thoughts about it. They can still learn from others."}</p></section>`;
  }).join("");
  const coming = R.sitesOf(s, me).flatMap((x) => { const now = I.hearings(s, x); return (Object.entries(x.hears ?? {}) as [CustomId, number][]).map(([id, v]) => ({ x, id, v, rate: now.find((h) => h.id === id)?.rate ?? 0 })); }).sort((a, b) => b.v - a.v);
  const all = s.invented ?? [], world = all.map((v) => {
    const x = s.sites[v.site], fame = R.fameOf(s, x), lives = s.players.filter((q) => I.held(s, q.id).includes(v.id) && I.invention(s, v.id, q.id) === v);
    return `<li><b>${ideaName(v.id)}</b>, ${v.from !== undefined ? `taught by ${v.from ? "the East" : "the West"}` : "first thought of"} in ${x.name} on turn ${v.turn}. ${v.lost ? `<span class="bad">It is lost.</span>` : lives.length ? `${list(lives.map((q) => (q.id === me ? "You" : `The ${esc(q.name)}`)))} ${lives.length > 1 || lives[0].id === me ? "live" : "lives"} by it.` : "Nobody lives by it."}${fame ? ` ${x.name} makes ${tip(`${full(fame)} Culture`, `calc:fame:${x.key}`)} a turn for its fame.` : ""}</li>`;
  }).join("");
  const unborn = I.IDEAS.filter((id) => !I.taken(s, id, me) && (s.powers || I.idea(id).power === undefined) && (!I.idea(id).people || s.players.some((q) => q.people === I.idea(id).people)));
  return `<header><div><h1>Ideas</h1><p>What your people know, and what they live by</p></div><button class="quiet" data-do="close">Close</button></header>
    <section>${ready.length ? `<p class="cue">A great thought is waiting in ${list(ready.map((x) => x.name))}. Select the place to hear it.</p>` : ""}<p>Your people can live by <b>${room} Ideas at once</b>, one for each bar${room > 3 ? " and one more on any bar" : ""}. The first on a bar is free, and changing it costs ${C.customs.swapCost} Learning. Only the Ideas you live by travel to your neighbours.</p>
    ${row("Learning", tip(n1(s.players[me].ideas), "calc:ideas:"))}${row("Next turn", tip(signed(L.ideas), "calc:ideas:"))}</section>${sect}
    ${coming.length ? `<section><h2>On its way to you</h2>${coming.map(({ x, id, v, rate }) => `<div class="opt"><div><b>${ideaName(id)}</b><i class="track"><i style="width:${v}%"></i></i><p>${x.name} has ${tip(`${n1(v)} of 100`, `calc:hear:${x.key}:${id}`)}${rate > 0 ? `, and gains ${tip(n1(rate), `calc:hear:${x.key}:${id}`)} a turn.` : ", but no longer hears of it."}</p></div></div>`).join("")}</section>` : ""}
    <section><h2>In the world</h2>${world ? `<ul class="memory">${world}</ul>` : "<p>Nobody has thought of anything yet.</p>"}${unborn.length ? `<details><summary>Not yet thought of</summary>${unborn.map((id) => `<div class="opt"><div><b>${ideaName(id)}</b><p>${IDEA[id].text}</p><p class="fine">${BAR_NAME[I.barOf(id)]}. ${bornOf(id)}</p></div></div>`).join("")}</details>` : ""}</section>`;
}

/** What one place thinks, knows and hears. */
export function ideaCard(s: GameState, me: number, x: Site): string {
  const own = x.owner === me, now = I.thoughts(s, x), born = R.birthOf(s, x), knows = x.knows ?? [], hears = I.hearings(s, x), at = I.thinksAt(x);
  let out = "";
  if (own && now.length) out += `<section class="decide card"><h2>A great thought</h2><p>Somebody in ${x.name} has been staring at the same thing for a year, and now sees it differently. A place has one such thought in its life. What is it about?</p>${now.map((id) => `<div class="opt"><div><b>${ideaName(id)}</b><p>${IDEA[id].text}</p>${I.idea(id).people ? `<p class="fine">Only your people could think of this. It doesn't use up your one thought for ${BAR_NAME[I.barOf(id)]}.</p>` : ""}</div>${go(s, me, "This", { type: "think", site: x.key, id }, "go")}</div>`).join("")}<p class="fine">Nobody else can then be the first to think of it. There is no hurry, but a rival may get there before you.</p></section>`;
  const bits: string[] = [], bar = I.BAR_OF[x.tier];
  if (born) { const fame = R.fameOf(s, x); bits.push(`<p><b>The birthplace of ${ideaName(born.id)}.</b> ${fame ? `Other peoples live by it, so ${x.name} makes ${tip(`${full(fame)} Culture`, `calc:fame:${x.key}`)} a turn for whoever holds it.` : born.lost ? "But nobody remembers it now." : `Once another people lives by it, ${x.name} will make ${C.customs.fame.first} Culture a turn.`}</p>`); }
  if (own && !x.thought && !now.length && !x.wreck) { const maybe = I.thoughts(s, { ...x, bar: Math.max(x.bar, at) }); if (maybe.length) bits.push(`<p>At ${at}${bar === "luxury" ? " Luxury" : `% ${BAR_NAME[bar]}`} it can have a great thought: ${list(maybe.map(ideaName)).replace(/ and ([^,]*)$/, " or $1")}.</p>`); }
  if (knows.length) bits.push(`<p>Its people know ${list(knows.map(ideaName))}.</p>`);
  for (const h of hears) { const v = x.hears?.[h.id] ?? 0, left = h.rate > 0.05 ? Math.ceil((100 - v) / h.rate - 1e-6) : null; bits.push(`<div class="opt"><div><b>${ideaName(h.id)}</b> is reaching it<i class="track"><i style="width:${v}%"></i></i><p>From ${list(h.from.slice(0, 2).map((y) => y.name))}. ${tip(`${n1(v)} of 100`, `calc:hear:${x.key}:${h.id}`)}, ${tip(signed(h.rate), `calc:hear:${x.key}:${h.id}`)} a turn${left === null ? "" : `, so ${turns(left)} to go`}.</p></div></div>`); }
  const teach = own && !x.wreck ? I.known(s, me).filter((id) => !knows.includes(id)) : [], cost = own ? I.copyCost(s, me) : 0;
  if (teach.length) bits.push(`<details><summary>Teach it what others of yours know</summary>${teach.map((id) => `<div class="opt"><div><b>${ideaName(id)}</b><p>${(() => { const n = I.knownAt(s, me, id).length; return n === 1 ? "Known in only one place, so it is easily lost." : `Known in ${n0(n)} of your places.`; })()}</p></div>${go(s, me, cost ? `${nt(cost)} Learning` : "Teach it", { type: "copy", site: x.key, id })}</div>`).join("")}</details>`);
  return out + (bits.length ? `<section><h2>Ideas here</h2>${bits.join("")}</section>` : "");
}
