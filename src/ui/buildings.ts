import { STORIES, type Story, type StoryId } from "../stories.ts";
import { BUILDINGS, type Answer, type Building, type Count, type Fx } from "../buildings.ts";
import { CONFIG as C } from "../config.ts";
import { advanced, again, bynameOf, leaves, offerFor, offerOf, plan, slotAt, slotsOpen, slotsUsed, started, installment, cardOf, storiesFor, chapterOf } from "../engine/build.ts";
import { has, LEGACY, type EffectKey } from "../engine/effects.ts";
import { whyNot } from "../engine/game.ts";
import * as R from "../engine/rules.ts";
import type { BuildingId, GameState, LegacyId, Site, Tier } from "../engine/types.ts";
import { BAR, esc, n1, nt as n0, pct, TIER, turns } from "./text.ts";

/** Everything the player sees of buildings, of what they leave behind, and of troubles that want an answer. */

// ---------- effects in words ----------
const P = (v: number) => pct(Math.abs(v));
const q = (v: number) => String(Math.round(Math.abs(v) * 100) / 100);
const hi = (v: number, up = "higher", down = "lower") => `${P(v)} ${v > 0 ? up : down}`;
const plus = (v: number) => (v > 0 ? "+" : "−") + q(v);
const GOODS: Record<string, string> = { grain: "grain", materials: "materials", gold: "gold", culture: "Culture", ideas: "Learning" };
const COUNTED: Record<Count["of"], string> = { cities: "other City of yours",
  sites: "of your other sites", communities: "of your other Communities", kinds: "kind of land you hold", gifts: "gift it remembers", sacked: "City you have sacked",
  downstream: "canal site downstream, whoever holds it", rivalArmies: "rival army", chronicle: "line in its chronicle",
};
const per = (e: Fx) => (e.per ? ` for each ${COUNTED[e.per.of]}${e.per.within ? ` within ${e.per.within} hexes` : ""}${e.cap !== undefined ? `, at most ${q(e.cap)}` : ""}` : "");
type Say = (v: number, e: Fx, t: Tier, up: string) => string;
const WORDS: Record<EffectKey, Say> = {
  output: (v, _, __, u) => `Output is ${u}${hi(v)}`,
  culture: (v, _, __, u) => `Culture is ${u}${hi(v)}`,
  bill: (v, _, __, u) => `Its gold bill is ${u}${hi(v)}`,
  appetite: (v) => `Its people eat ${hi(v, "more", "less")} grain`,
  ideas: (v, _, __, u) => `It makes ${u}${hi(v, "more", "less")} Learning`,
  defundShare: (v) => `When defunded it needs ${hi(v, "more", "less")} gold`,
  extractionGrowth: (v) => `Extraction grows ${hi(v, "faster", "slower")}`,
  unityGrowth: (v, _, __, u) => `Unity grows ${u}${hi(v, "faster", "slower")}`,
  luxuryGrowth: (v) => `Luxury grows ${hi(v, "faster", "slower")}`,
  extractionDrain: (v) => `Inherited Extraction drains ${hi(v, "faster", "slower")}`,
  unityDrain: (v) => `Inherited Unity drains ${hi(v, "faster", "slower")}`,
  trouble: (v) => (v >= 1 ? "Trouble at 100% costs double" : `Trouble at 100% costs ${hi(v, "more", "less")}`),
  foul: (v) => `It fouls its neighbours ${hi(v, "more", "less")}`,
  foulsFrom: (v) => `It fouls its neighbours from ${n0(C.pollution.threshold * (1 + v))} Extraction, not ${C.pollution.threshold}`,
  fouledBy: (v) => (v <= -1 ? "Nobody else's pollution reaches it" : `Pollution costs it ${hi(v, "more", "less")}`),
  draws: (v) => `It pushes ${v >= 1 ? "twice as much" : hi(v, "more", "less")} Extraction into the other oases on its aquifer`,
  floodLoss: (v) => `Floods wash away ${hi(v, "more", "less")} Extraction`,
  inherits: (v) => `Advancing passes on ${hi(v, "more", "less")} Extraction as debt`,
  tiring: (v) => `Its army tires ${hi(v, "more", "less")} far from home`,
  defence: (v) => `Its walls are ${hi(v, "stronger", "weaker")}`,
  attackerLoss: (v) => (v >= 1 ? "Attackers lose twice as much health" : `Attackers lose ${hi(v, "more", "less")} health`),
  army: (v) => `Its army is ${hi(v, "stronger", "weaker")}`,
  armyUpkeep: (v) => `Its army costs ${hi(v, "more", "less")} to keep`,
  cityPay: (v) => (v <= -1 ? "Its army needs no gold" : `Its army needs ${hi(v, "more", "less")} gold`),
  garrisonDrain: (v) => `A garrison's Unity drains ${hi(v, "faster", "slower")} here`,
  heal: (v) => `Its army heals ${hi(v, "faster", "slower")} at home`,
  homeUnity: (v) => `Its army regains Unity ${hi(v, "faster", "slower")} at home`,
  raiseHealth: (v) => `A new army starts at ${pct(Math.min(1, C.army.startHealth * (1 + v)))} health, not ${pct(C.army.startHealth)}`,
  songs: (v) => `Songs of its army's victories are worth ${v >= 1 ? "twice" : hi(v, "more", "less")} the Culture`.replace(/(more|less) the/, "$1"),
  buildCost: (v) => `Buildings here cost ${hi(v, "more", "less")}`,
  repairCost: (v) => `Repairs here cost ${hi(v, "more", "less")}`,
  monumentCost: (v) => `A Monument costs ${hi(v, "more", "less")} here`,
  monumentCulture: (v) => `A Monument gives ${hi(v, "more", "less")} Culture here`,
  foundCost: (v) => `New Settlements within ${C.slots.supplyRange} hexes cost ${hi(v, "more", "less")}`,
  secession: (v) => (v <= -1 ? "It never secedes" : `Left unpaid, its chance to secede is ${hi(v)}`),
  prize: (v) => `Whoever sacks it gains ${hi(v, "more", "less")} Culture`,
  vein: (v) => `The gold from its vein is ${hi(v)}`,
  sellPrice: (v) => `All you sell at the market fetches ${hi(v, "more", "less")} gold`,
  healAll: (v) => `All your armies heal ${hi(v, "faster", "slower")} at home`,
  cleanAll: (v) => `Pollution costs all your sites ${hi(v, "more", "less")}`,
  hated: (v) => `Armies attacking you are ${hi(v, "stronger", "weaker")}`,
  guards: (v) => `Walls of your other sites within ${C.slots.guardRange} hexes are ${hi(v, "stronger", "weaker")}`,
  rivalWells: (v) => `Rivals on the same aquifer make ${hi(v, "more", "less")}`,
  drinks: (v) => `Other oases on its aquifer make ${P(v)} less. With no aquifer, it needs ${C.slots.dryCost} grain a turn instead`,
  fumes: (v) => `Every neighbouring site loses ${P(v)} to its fumes`,
  sideGold: (v, _, __, u) => `It makes ${u}${P(v)} of its output again as gold`,
  sideMaterials: (v, _, __, u) => `It makes ${u}${P(v)} of its output again as materials`,
  sideGrain: (v, _, __, u) => `It makes ${u}${P(v)} of its output again as grain`,
  crossing: (v) => `${plus(v)} gold a turn for each of your other sites nearby`,
  pilgrims: (v) => `Each point of old Unity that drains away gives ${q(v)} Culture`,
  ideasFromUnity: (v) => `Each point of old Unity that drains away gives ${q(v)} Learning`,
  give: (v, e, _, u) => (v < 0 ? `It needs ${q(v)} ${GOODS[e.good!]} a turn` : `${u ? "Up to " : ""}${plus(v)} ${GOODS[e.good!]} a turn${per(e)}`),
  now: (v, e, t) => (e.good === "bar" ? `${BAR[t]} ${v > 0 ? "jumps" : "falls"} ${q(v)} when it is finished` : `${v < 0 ? "Costs you " : ""}${q(v)} ${GOODS[e.good!]}${per(e)}, once, when it is finished`),
  onFlood: (v, e) => `Every flood brings ${q(v)} ${e.good === "bar" ? "Unity" : GOODS[e.good!]}`,
  unityStart: (v) => `The Community starts with ${n0(v)}% Unity`,
  troubleFrom: (v) => `Trouble starts at ${n0(100 + v)}%, not 100%`,
  extractionCap: (v) => `Extraction stops at ${n0(v)}%, so trouble never comes`,
  canalReach: (v) => `It fouls canal sites ${q(v)} hex further downstream`,
  moves: (v) => (v < 0.5 ? "Too faint to speed its army" : `Its army moves ${Math.round(v)} hex further each turn`),
  slotBar: (v) => `Building slots open ${n0(v)} Luxury later`,
  windfall: (v) => `0 to ${q(v)} gold a turn, as luck has it`,
  matchmaking: (v) => `Your nearest other Community gains ${q(v)} Unity a turn`,
  lift: (v, e) => `${plus(v)} Unity a turn${per(e)}`,
  luxuryUse: (v) => `Luxury above ${n0(v)} makes no Culture`,
  oldGood: (v) => `It makes ${q(v)} a turn of what it made before it was a City, or ${q(v / 2)} if that is gold`,
  lender: (v) => `Once every ${C.slots.lender.rest} turns, a bill you can't meet is paid for you. You repay it ${q(v)} times over, in ${C.slots.lender.turns} turns`,
  loseTrait: () => "What the land gave here is gone for good",
  fellsAt: (v) => `If Extraction reaches ${n0(v)}%, the cedars are gone for good`,
  unityHold: () => "Its Unity can't be taken by raiders or conquerors",
  noRestraint: () => "No building of restraint can go up here afterwards",
  monumentAgain: () => `A Monument can be built here again and again, each ${pct(C.slots.monumentAgain)} dearer, and takes no more slots`,
  foresight: () => "You see how strong the next flood will be, and what trouble is coming here",
  remember: () => "Its strongest gift and its strongest scar count double",
  stores: (v) => `Under siege its stores last ${hi(v, "longer", "less long")}`,
  sortie: (v) => `Its garrison is ${hi(v, "stronger", "weaker")} when it attacks besiegers`,
  awe: (v) => `An army that attacks or besieges it loses ${n0(v)} Unity at once`,
  clears: (v) => `Inherited Extraction drains ${hi(v, "faster", "slower")} in your Communities within ${C.peoples.farhavid.spreads.within} hexes`,
  hauling: (v) => `An obelisk here uses up ${hi(v, "more", "less")} Extraction`,
  festivals: (v) => `Festivals make ${hi(v, "more", "less")} Culture`,
  drill: (v) => `An army bought here arrives with ${q(v)} more Unity`,
  raiseCost: (v) => `Raising an army costs ${hi(v, "more", "less")}`,
  grace: (v) => `Trouble waits ${turns(v)} at 100%`,
  cityDrill: (v) => `Armies raised here start with ${q(v)} more Unity`,
  obeliskCost: (v) => `Obelisks cost ${hi(v, "more", "less")} materials`,
  thought: () => "Your people can have one more great thought, for any bar",
  foundReach: (v) => `You can found ${q(v)} hex farther away`,
  foundPrice: (v) => `New places cost ${hi(v, "more", "less")} to found`,
  foundStart: (v) => `New Settlements start at ${q(v)} Extraction`,
  buyPrice: (v) => `Buying at the market costs ${hi(v, "more", "less")}`,
  raids: (v) => `Raids carry off ${hi(v, "more", "less")}`,
  dread: (v) => `Your armies fight ${hi(v, "stronger", "weaker")} against places`,
  hungrier: (v) => `Places you besiege run out of stores ${hi(v, "faster", "slower")}`,
  freeCopies: () => "Teaching an Idea to another place is free",
  slowsFoes: (v) => `Rival armies within ${C.slots.guardRange} hexes move ${q(v)} hex less`,
};
/** One effect in words. `at` is how strongly it counts, for memories. */
export function fxText(e: Fx, t: Tier, at = 1): string {
  const up = e.grows || e.fades || e.from !== undefined ? "up to " : "", bar = BAR[t];
  const tail = e.grows ? (t === "city" ? `, in full from Luxury ${C.customs.fullAtLuxury}` : `, growing with ${bar}`) : e.fades ? (t === "city" ? `, fading to nothing at Luxury ${C.customs.fullAtLuxury}` : `, fading to nothing at 100% ${bar}`) : e.from !== undefined ? `, from ${e.from}% ${bar}` : "";
  return WORDS[e.on](e.by * at, e, t, up) + tail;
}
const sentence = (xs: string[]) => xs.map((x) => `${x}.`).join(" ");
export const buildingText = (id: BuildingId) => sentence(plan(id).effects.map((e) => fxText(e, plan(id).tier)));
/** What a memory does, as strong as it is. */
export function legacyText(id: LegacyId, at = 1): string {
  const list = LEGACY[id].effects, where = (e: Fx) => (!e.in || e.in.length > 1 ? "" : e.in[0] === "city" ? "as a City" : "as a Community");
  const one = list.every((e) => where(e) === where(list[0])) ? where(list[0]) : null;
  const say = (e: Fx, w: string) => `${w ? `${w[0].toUpperCase()}${w.slice(1)}: ` : ""}${fxText(e, e.in?.[0] ?? "city", at)}`;
  return sentence(list.map((e, i) => say(e, one === null ? where(e) : i ? "" : one)));
}
const bare = (t: string) => t.replace(/^The /, "");
/** The line that names a building's gift or scar. */
const leavesLine = (id: BuildingId) => { const l = plan(id).legacy; return l ? `<p class="${l.kind}">Leaves the ${l.kind} <b>${bare(l.name)}</b>. ${legacyText(id)}</p>` : ""; };
const kindOf = (b: Building) => (b.people ? `Only the ${C.peoples[b.people].name} can build it.` : b.trait ? `Only on ${C.land.traits[b.trait].name.toLowerCase()}.` : "");
export const buildingTip = (id: BuildingId) => {
  const b = plan(id), up = C.slots.upkeep[b.tier];
  return `<i>${b.line}</i></p><p>${buildingText(id)}</p>${leavesLine(id)}<p>A ${TIER[b.tier]} building. ${kindOf(b)} ${b.cost} ${b.good}, paid over ${turns(b.turns)}${up ? `, then ${up} materials a turn` : ""}.${b.unique ? " One for each people." : ""}`;
};
const LEFT_BY = (id: LegacyId) => (id in BUILDINGS ? `Left by ${/s$/.test(plan(id as BuildingId).name) ? "" : "a "}${bare(plan(id as BuildingId).name)}.` : "Left by how a trouble was answered.");
export const legacyTip = (id: LegacyId) => `${LEGACY[id].kind === "gift" ? "A gift of the past" : "A scar of the past"}. ${legacyText(id)}</p><p>${LEFT_BY(id)}${id in BUILDINGS ? " That is at its strongest. It counts for less if the place advanced with a low bar: advance at 60% and it has 60% of this strength, for good." : ""}`;
export const LEGACIES = Object.keys(LEGACY) as LegacyId[];
export const legacyName = (id: LegacyId) => LEGACY[id].name;

// ---------- the panel ----------
const tip = (text: string, key: string) => `<span data-tip="${key}">${text}</span>`;
const actOn = (s: GameState, me: number, label: string, a: Parameters<typeof whyNot>[2], cls = "") => { const why = whyNot(s, me, a); return `<span${why ? ` data-tip="why:${esc(why)}"` : ""}><button class="${cls}" data-do="act" data-arg="${esc(JSON.stringify(a))}"${why ? " disabled" : ""}>${label}</button></span>`; };
/** What it gives once, as a number with its working, where that depends on the place. */
const boon = (s: GameState, x: Site, id: BuildingId) => {
  const g = R.boons(s, x, id).findIndex((y) => y.good === "culture"), e = plan(id).effects.find((y) => y.on === "now" && y.good === "culture");
  return g < 0 || !e || (e.per === undefined && id !== "monument") ? "" : ` Here that is ${tip(`${n1(R.boons(s, x, id)[g].amount)} Culture`, `calc:boon:${x.key}:${id}:${g}`)}.`;
};

export function slotCard(s: GameState, me: number, x: Site): string {
  if (x.wreck) return "";
  const at = slotAt(x), open = slotsOpen(x), works = x.works ?? [], fresh = works.filter((w) => !x.buildings.includes(w.id)), L = R.ledger(s, me);
  const slots = at.map((t, i) => {
    const b = x.buildings[i], w = fresh[i - x.buildings.length];
    return b ? `<li class="full">${plan(b).name}${x.monuments && b === "monument" ? `, ${x.monuments + 1} times` : ""}</li>` : w ? `<li class="open">Building</li>` : `<li class="${i < open ? "open" : ""}">${i < open ? "Empty slot" : `Opens at ${t}`}</li>`;
  }).join("");
  const going = works.map((w) => {
    const b = plan(w.id), left = Math.ceil((w.cost - w.paid) / (w.cost / w.turns) - 1e-6), stuck = L.waiting.some((y) => y.hex === x.key && y.id === w.id);
    return `<div class="opt"><div><b>${b.name}</b><i class="track"><i style="width:${(100 * w.paid) / w.cost}%"></i></i><p>${stuck ? `<span class="bad">Waiting for ${b.good}.</span> ` : ""}${turns(left)} to go, at ${tip(`${n1(installment(w))} ${b.good}`, `calc:work:${x.key}:${w.id}`)} a turn.</p></div>${actOn(s, me, "Abandon", { type: "abandon", site: x.key, building: w.id }, "quiet")}</div>`;
  }).join("");
  const opts = offerOf(s, x).filter((id) => !started(x, id) || again(x, id)).map((id) => {
    const b = plan(id), price = R.buildCost(s, x, id), change = price / b.cost - 1;
    const less = Math.abs(change) > 0.02 ? ` ${tip(change < 0 ? "Cheaper here" : "Dearer now", `calc:build:${x.key}:${id}`)}, by ${pct(Math.abs(change))}.` : "";
    return `<div class="opt"><div><b>${b.name}</b><p>${buildingText(id)}${boon(s, x, id)}${less}</p>${leavesLine(id)}</div>${actOn(s, me, `${n0(price)} ${b.good}<small>over ${turns(b.turns)}</small>`, { type: "build", site: x.key, building: id })}</div>`;
  }).join("");
  const up = R.upkeep(s, x).filter((l) => l.key?.startsWith("calc:upkeep"))[0];
  const note = x.idle ? `<p class="bad">Nobody paid for their upkeep, so nothing here works until somebody does.</p>` : up ? `<p class="fine">${x.buildings.length > 1 ? "They need" : "It needs"} ${tip(`${n1(up.amount)} ${up.amount === 1 ? "load of materials" : "materials"}`, up.key!)} a turn.</p>` : "";
  const free = slotsUsed(x) < open;
  return `<section class="builds"><h2>Buildings</h2><ul class="slots">${slots}</ul>${note}${going}${opts && slotsUsed(x) < at.length || offerOf(s, x).some((id) => again(x, id)) ? `<details ${free ? "open" : ""}><summary>What its people know how to build</summary>${opts}</details>` : ""}</section>`;
}

/** What advancing now would leave behind, and what could be built afterwards. */
export function onward(s: GameState, x: Site): string {
  const at: Site = { ...x, bar: Math.max(x.bar, C.advance.minimumBar) }, next = advanced(at), left = leaves(at), to = TIER[next.tier];
  const mem = left.map((l) => `<li class="${LEGACY[l.id].kind}">${LEGACY[l.id].kind === "gift" ? "The gift" : "The scar"} <b>${bare(LEGACY[l.id].name)}</b>, at ${pct(l.at)}. ${legacyText(l.id, l.at)}</li>`).join("");
  const name = bynameOf(next), lost = (x.works ?? []).map((w) => plan(w.id).name);
  return `${mem ? `<h3>What its buildings leave behind</h3><ul class="memory">${mem}</ul><p class="fine">They count for more the fuller the bar when you advance, and stay for life.${name && name !== x.byname ? ` People would call it ${x.name} ${name}.` : ""}</p>` : ""}
    ${lost.length ? `<p class="bad">Work on ${lost.join(" and ")} would be abandoned, and what was paid is lost.</p>` : ""}
    <h3>What the ${to} could build</h3><p class="offer">${offerFor(s, next).map((id) => `<span class="term" data-tip="term:${id}" tabindex="0" role="button">${plan(id).name}</span>`).join(", ")}.</p>`;
}

/** What the place remembers, and its written history. */
export function memoryCard(s: GameState, x: Site): string {
  const mem = (x.legacies ?? []).map((l) => `<li class="${LEGACY[l.id].kind}"><b>${bare(LEGACY[l.id].name)}</b>${l.at < 0.995 || l.at > 1.005 ? `, at ${pct(l.at)}` : ""}. ${legacyText(l.id, l.at)}</li>`).join("");
  const told = chronicleList(s, x);
  return mem || told ? `<section>${mem ? `<h2>What it remembers</h2><ul class="memory">${mem}</ul>` : ""}${told ? `<details><summary>Its chronicle</summary>${told}</details>` : ""}</section>` : "";
}
export function chronicleList(s: GameState, x: Site): string {
  const list = R.chronicle(s, x);
  return list.length ? `<ul class="chronicle">${list.map((e) => `<li><b>Turn ${e.turn}</b> ${esc(e.text)}</li>`).join("")}</ul>` : "";
}

// ---------- troubles that want an answer ----------
function answerText(s: GameState, x: Site, o: Answer): string[] {
  const out: string[] = [], bar = BAR[x.tier];
  if (o.pay) out.push(`Costs ${o.pay[1]} ${o.pay[0]}`);
  if (o.leavesCreed) out.push("Its people give up their creed, and go back to their old god");
  if (o.halfBill) out.push(`Costs half its bill again, ${tip(`${n1(R.billOf(s, x) / 2)} gold`, `calc:half:${x.key}`)}`);
  if (o.bar) out.push(`${bar} ${o.bar > 0 ? "rises" : "falls"} by ${Math.abs(o.bar)}`);
  if (o.slack) out.push(`Half its output for ${turns(o.slack)}`);
  if (o.strike) out.push(`No Culture for ${turns(o.strike)}`);
  if (o.fine) out.push(`Its next ${o.fine} bills are ${pct(C.cards.fine)} higher`);
  if (o.army) { const a = R.armyHomedAt(s, x.key); out.push(a ? `The ${esc(a.name)} loses ${pct(o.army)} of its health` : "Its army would be hurt, if it had one"); }
  if (o.downstream) out.push(`Canal sites just downstream gain ${o.downstream} Extraction`);
  if (o.leaves) out.push(`Leaves the ${LEGACY[o.leaves].kind} <b>${bare(LEGACY[o.leaves].name)}</b>. ${legacyText(o.leaves)}`);
  return out;
}
export function troubleCard(s: GameState, me: number, x: Site): string {
  const c = cardOf(x), story = x.tier !== "city";
  if (!c) return storyList(x);
  const last = c.answers[1].label, at = story ? chapterOf(x, x.card!.id as StoryId) : 0, t: Story | null = story ? STORIES[x.card!.id as StoryId] : null;
  const calm = (n: number) => (n ? [`No trouble for ${turns(n)}`] : ["Trouble goes on, and grows"]);
  const then = (i: 0 | 1) => (!t ? [] : i === 0 ? ["Closes this story for good", ...calm(C.stories.calm)] : at < 2 ? [...calm(C.stories.putOff[at]), `Later comes the ${at === 0 ? "second" : "last"} chapter, which is worse`] : [...calm(C.stories.putOff[at]), `<b class="bad">In ${turns(C.stories.every)} it becomes a ${x.tier === "settlement" ? "Community" : "City"}, ready or not</b>`, `Leaves the scar <b>${bare(LEGACY[t.scar].name)}</b>. ${legacyText(t.scar)}`]);
  const col = (i: 0 | 1) => { const o = c.answers[i], a = { type: "answer", site: x.key, answer: i } as const, why = whyNot(s, me, a); return `<div class="fork"><ul>${[...answerText(s, x, o), ...then(i)].map((w) => `<li>${w}</li>`).join("")}</ul><button data-do="act" data-arg="${esc(JSON.stringify(a))}"${why ? " disabled" : ""}>${o.label}</button>${why ? `<small class="why">${esc(why)}</small>` : ""}</div>`; };
  return `<section class="decide card">${t ? `<p class="chapter">${t.name}, chapter ${at + 1} of 3</p>` : ""}<h2>${c.title}</h2><p>${c.text}</p><div class="forks">${col(0)}${col(1)}</div><p class="fine">${x.card!.turn < s.turn ? `If you end this turn without an answer, it will be “${last}”.` : `You have until the end of next turn. Silence counts as “${last}”.`}</p></section>${storyList(x)}`;
}
/** Where a place's stories stand, and how long it has. */
function storyList(x: Site): string {
  const p = x.plot, up = x.tier === "settlement" ? "Community" : "City";
  if (!p || x.tier === "city") return "";
  const seen = (o: { id: StoryId; at: number; settled?: boolean }) => o.at > 0 || !!o.settled || x.card?.id === o.id, full = x.trouble > 0 || !!x.quiet;
  const word = (o: { id: StoryId; at: number; settled?: boolean }) => (o.settled ? "settled" : p.ending === o.id ? "about to end badly" : x.card?.id === o.id ? `chapter ${o.at + 1} of 3, waiting for you` : `chapter ${o.at} of 3 put off`);
  const wait = p.wait + 1, when = p.ending || p.open.every((o) => o.settled)
    ? `<p class="bad">${p.ending ? `It becomes a ${up} in ${turns(wait)}, with a scar. Advance it yourself before then and there is no scar.` : `Everything here is settled, and it wants to be a ${up}. It becomes one by itself in ${turns(wait)}.`}</p>`
    : `<p>${full ? `The next chapter comes in ${turns(wait)}.` : "The stories wait while it is below 100, and go on from here when it is full again."}</p>`;
  return `<section class="stories"><h2>What is stirring here</h2><ul>${p.open.map((o) => `<li class="${o.settled ? "done" : p.ending === o.id ? "bad" : ""}"><i class="pips" aria-hidden="true">${[0, 1, 2].map((n) => `<b class="${o.settled ? "ok" : n < o.at ? "on" : ""}"></b>`).join("")}</i>${seen(o) ? `<span>${STORIES[o.id].name}</span><small>${word(o)}</small>` : "<span>Something else</span><small>not yet begun</small>"}</li>`).join("")}</ul>${when}</section>`;
}
export const cardTitle = (x: Site) => cardOf(x)?.title ?? "";
/** The first story an oracle sees coming, if this place is about to have one. */
export function foreseen(s: GameState, x: Site): string | null {
  return !has("foresight", x) || x.card || x.plot || x.tier === "city" ? null : storiesFor(s, x).map((id) => STORIES[id].name.toLowerCase()).join(", ");
}
