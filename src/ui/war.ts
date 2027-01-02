import { CONFIG as C } from "../config.ts";
import * as F from "../engine/formulas.ts";
import { whyNot } from "../engine/game.ts";
import { distance } from "../engine/hex.ts";
import * as R from "../engine/rules.ts";
import { extra, habitsOf } from "../engine/effects.ts";
import type { Action, Army, Choice, GameState, HexKey, Site } from "../engine/types.ts";
import { taken } from "./working.ts";
import { esc, n1, nt, pct, TIER, turns, TYPE } from "./text.ts";

/** Everything the player sees of war: what an army is, a fight before it is fought, and sieges. */
const W = C.war, K = W.kinds;
export const KIND: Record<R.Kind, { name: string; text: string; from: string }> = {
  sappers: { name: "Sappers", from: "a mine", text: `They know how to dig. In a siege, stores run out up to ${pct(K.sappers)} faster.` },
  levy: { name: "Field levy", from: "a floodplain", text: `There are a great many of them, so they fight up to ${pct(K.levy)} stronger. But they worry about their fields, and tire ${pct(K.levyTiring)} faster far from home.` },
  barge: { name: "Bargemen", from: "a canal", text: "They were born on boats, so a river costs them nothing when they attack across it." },
  camel: { name: "Camel riders", from: "an oasis", text: `They are at home in the desert, and tire up to ${pct(-K.camel)} less far from home.` },
  castle: { name: "Castle-breakers", from: "the West", text: `They bring engines and ladders, and fight ${pct(C.powers.kinds.castle.siege)} stronger against walls.` },
  steppe: { name: "Horse archers", from: "the East", text: `They ride ${C.powers.kinds.steppe.moves} hexes a turn, and fight ${pct(C.powers.kinds.steppe.open)} stronger in the open.` },
  riders: { name: "Horse riders", from: "horse pasture", text: `They move a hex further, and fight up to ${pct(K.riders)} stronger on open sand.` },
};
const tip = (text: string, key: string) => `<span data-tip="${key}">${text}</span>`;
const bold = (text: string, key: string) => `<b data-tip="${key}">${text}</b>`;
const doing = (s: GameState, me: number, label: string, a: Action, cls = "") => { const why = whyNot(s, me, a); return `<button class="${cls}" data-do="act" data-arg="${esc(JSON.stringify(a))}"${why ? " disabled" : ""}>${label}</button>${why ? `<small class="why">${esc(why)}</small>` : ""}`; };
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// ---------- an army ----------
export function kindLine(s: GameState, a: Army): string {
  const k = KIND[R.kindOf(s, a)];
  return `<p>${k.name}, from ${k.from}. ${k.text}</p>`;
}
/** Whether it is besieging, beaten or fresh from a host. */
export function stateLine(s: GameState, a: Army): string {
  if (a.siege) { const x = s.sites[a.siege]; return `<p class="cue">Besieging ${x.name}. Waiting costs it ${tip(`${n1(R.campToll(s, R.besiegers(s, a.siege)))} Unity`, `calc:camp:${a.siege}`)} a turn, and at 0 it goes home.</p>`; }
  if (a.spent === "beaten") return `<p class="bad">Beaten. It must go home before it can attack again.</p>`;
  if (a.spent === "host") return `<p>It fought beside another army, and quarrelled over the spoils. It must go home before it joins another host. It can still attack alone.</p>`;
  return "";
}

// ---------- waiting out a siege ----------
/** The chance to take the place now and after each turn of waiting, as a row of bars. */
export function waiting(s: GameState, by: Army[], x: Site): string {
  const left = C.match.turns - s.turn, steps = R.siegeSteps(s, by, x, Math.min(15, left)), ids = by.map((a) => a.id).join("+"), best = steps.reduce((m, y, i) => (y.chance > steps[m].chance + 0.005 ? i : m), 0);
  const ended = steps.length <= Math.min(15, left), empty = steps.findIndex((y) => y.stores <= 0.001), good = steps.findIndex((y) => y.chance >= 0.9), say = good > 0 ? good : best;
  const words = best === 0 ? (steps[0].chance > 0.97 ? "Waiting wins you nothing. You could storm it today." : "Waiting wins you nothing here. They can last longer than your men will.") : `Now: ${tip(pct(steps[0].chance), `calc:wait:${x.key}:${ids}:0`)}. Wait ${turns(say)}: <b>${tip(pct(steps[say].chance), `calc:wait:${x.key}:${ids}:${say}`)}</b>.`;
  return `<div class="wait" role="img" aria-label="Chance to win after each turn of siege">${steps.map((y, t) => `<i data-tip="calc:wait:${x.key}:${ids}:${t}" class="${t === say && best > 0 ? "best" : ""}"><s style="height:${Math.max(3, Math.round(84 * y.chance))}px"></s><small>${t === 0 ? "now" : t}</small></i>`).join("")}${ended ? `<em>their Unity<br>runs out</em>` : ""}</div>
    <p>${words}${empty > 0 ? ` Its stores are empty after ${turns(empty)}.` : ""}</p>`;
}
/** Stores as a bar, with what eats them. */
const storesBar = (s: GameState, x: Site, by: Army[]) => { const st = x.stores ?? 1, eat = R.storesEaten(s, x, by); return `<div class="cap"><span data-tip="term:stores">Stores</span><b>${tip(pct(st), `calc:stores:${x.key}`)}</b></div><div class="big thin"><i class="stores" style="width:${100 * st}%"></i></div><p>${by.length ? `They fall by ${tip(pct(eat), `calc:stores:${x.key}`)} a turn, so they last <b>${turns(Math.max(0, Math.ceil(st / eat - 1e-6)))}</b>. The emptier they are, the weaker its defence.` : `They fill up by ${pct(W.storesRefill)} a turn.`}</p>`; };

/** A besieged place's panel: yours, or one you are starving. */
export function siegeCard(s: GameState, me: number, x: Site): string {
  const by = R.besiegers(s, x.key);
  if (x.terms && x.owner === me) return termsCard(s, me, x) + (by.length ? siegeInfo(s, me, x, by) : "");
  return by.length ? siegeInfo(s, me, x, by) : (x.stores ?? 1) < 0.995 ? `<section>${storesBar(s, x, [])}</section>` : "";
}
function siegeInfo(s: GameState, me: number, x: Site, by: Army[]): string {
  const who = list(by.map((a) => `the ${esc(a.name)}`));
  if (by[0].owner === me) {
    const lead = by[0], t = x.terms;
    return `<section class="decide"><h2>Your siege</h2>${storesBar(s, x, by)}${waiting(s, by, x)}
      <h3>Offer terms</h3>${t ? `<p>${x.owner === me ? "" : "They are thinking about your offer, and answer by the end of the turn."}</p>` : `<p>A besieged people may prefer to talk. They answer by the end of the turn.</p>
      <div class="btns">${x.owner >= 0 ? `<div>${doing(s, me, `Ask for tribute, ${n1(R.tributeOf(s, x))} gold`, { type: "terms", army: lead.id, kind: "tribute" })}<small>${tip("How much", `calc:tribute:${x.key}`)}. You lift the siege and can't attack it for ${W.truceTurns} turns.</small></div><div>${doing(s, me, "Ask them to open the gates", { type: "terms", army: lead.id, kind: "yield" })}<small>It changes hands whole. You gain no Culture, and your army keeps half its Unity.</small></div>` : ""}</div>`}
      <p class="fine">To storm it, command ${who} and select ${x.name}. March away to lift the siege.</p></section>`;
  }
  if (x.owner !== me) return `<section><h2>Under siege</h2><p>By ${who}.</p>${storesBar(s, x, by)}</section>`;
  const help = R.armiesOf(s, me).filter((a) => a.hex !== x.key && a.spent !== "beaten").sort((a, b) => distance(a.hex, x.key) - distance(b.hex, x.key)).slice(0, 4);
  const inside = R.armyAt(s, x.key), foe = by[0];
  const odds = (a: Army) => bold(pct(R.winChance(R.fightStrength(s, a, foe.hex, true), R.defenceAt(s, foe.hex))), `calc:relief:${a.id}:${foe.hex}`);
  return `<section class="decide"><h2>Under siege</h2><p>By ${who}. Nothing gets out: it sends you no goods, ${x.tier === "city" ? `makes ${pct(W.siegeCulture)} of its Culture, ` : ""}and still costs what it costs.</p>${storesBar(s, x, by)}
    ${inside ? `<p>The ${esc(inside.name)} inside could sally out against the ${esc(foe.name)}: ${odds(inside)} to win.</p>` : ""}
    ${help.length ? `<h3>Who could break it</h3><ul class="memory">${help.map((a) => `<li>The ${esc(a.name)}, ${turns(Math.max(1, Math.ceil((distance(a.hex, foe.hex) - 1) / R.movesOf(s, a))))} away: ${odds(a)} to win.</li>`).join("")}</ul><p class="fine">Attack the besiegers themselves. They fight ${pct(W.camp)} better from behind their ditch, but the armies beside them help each other, and so do yours.</p>` : inside ? "" : `<p class="bad">You have no other army that could break it.</p>`}</section>`;
}
function termsCard(s: GameState, me: number, x: Site): string {
  const t = x.terms!, a = s.armies.find((b) => b.id === t.army);
  if (!a) return "";
  const by = R.besiegers(s, x.key), last = Math.max(0, ...R.siegeForecast(s, by, x, 12)), gold = R.tributeOf(s, x);
  const pays = t.kind === "tribute";
  return `<section class="decide card"><h2>They offer terms</h2><p>The ${esc(a.name)} will ${pays ? `ride home if you pay ${bold(`${n1(gold)} gold`, `calc:tribute:${x.key}`)}` : `burn nothing if you open the gates`}.</p>
    <div class="forks"><div class="fork"><ul><li>${pays ? `You pay ${n1(gold)} gold` : `${x.name} becomes theirs, whole`}</li><li>${pays ? `The siege is lifted, and they can't attack it for ${turns(W.truceTurns)}` : "They gain no Culture, and nobody is killed"}</li></ul>${doing(s, me, pays ? "Pay them" : "Open the gates", { type: "reply", site: x.key, yes: true })}</div>
    <div class="fork"><ul><li>The siege goes on</li><li>At best they will have a ${pct(last)} chance to take it, if nobody comes to help</li></ul>${doing(s, me, "Refuse", { type: "reply", site: x.key, yes: false })}</div></div><p class="fine">Silence at the end of the turn counts as a refusal.</p></section>`;
}
/** What is happening to your places because of war, for the red band. */
export function alarms(s: GameState, me: number): string[] {
  const out: string[] = [];
  for (const x of R.sitesOf(s, me)) {
    const by = R.besiegers(s, x.key);
    if (x.terms) out.push(`${x.name} has been offered terms, and they want an answer this turn.`);
    else if (by.length) { const n = Math.max(0, Math.ceil((x.stores ?? 1) / R.storesEaten(s, x, by) - 1e-6)); out.push(`${x.name} is under siege by the ${by[0].name}. ${n ? `Its stores last ${turns(n)}.` : "Its stores are empty."}`); }
  }
  return out;
}
/** What will be lost at the end of the turn for want of an army. */
export function slipping(s: GameState, me: number): string[] {
  return R.sitesOf(s, me).filter((x) => x.held && R.armyAt(s, x.key)?.owner !== me).map((x) => `No army is holding ${x.name}, so it will go back to ${x.held!.from < 0 ? "its own people" : `the ${s.players[x.held!.from].name}`}.`);
}
export const heldLine = (s: GameState, x: Site) => (x.held ? `Just taken. An army must stay inside for <b>${turns(x.held.left)}</b> more, or it goes back to ${x.held.from < 0 ? "its own people" : `the ${esc(s.players[x.held.from].name)}`}.` : "");

// ---------- a fight, before it is fought ----------
export function battleDialog(s: GameState, a: Army, to: HexKey, alone = false): string {
  const me = a.owner, b = R.previewBattle(s, a, to, { alone })!, x = b.site, foe = R.armyAt(s, to), friends = R.attackOf(s, { ...a, hex: b.from }, to).armies.slice(1);
  const at = alone ? "1" : "", who = x ? x.name : `the ${foe!.name}`, sieging = a.siege === to;
  const odds = b.chance > 0.97 ? "Near certain" : b.chance > 0.75 ? "Likely" : b.chance > 0.45 ? "Even" : b.chance > 0.1 ? "Unlikely" : "Hopeless";
  const go = (label: string, choice: Choice, cls = "go") => doing(s, me, label, { type: "attack", army: a.id, to, choice, ...(alone ? { alone } : {}) }, cls);
  // Every figure below opens its own working.
  const of = (what: string, choice: string, text: string) => tip(text, `calc:${what}:${a.id}:${to}:${choice}:${at}`);
  const col = (title: string, gain: string[], cost: string[], btn: string) => `<div class="fork"><h3>${title}</h3><h4>You gain</h4><ul>${gain.map((t) => `<li>${t}</li>`).join("")}</ul><h4>It costs</h4><ul>${cost.map((t) => `<li>${t}</li>`).join("")}</ul>${btn}</div>`;
  const keeps = R.keepsUnity(s, me), home = "The men have won what they came for and want to go home", cut = x ? R.pollutionCut(s, x.key) : 0, hold = `An army must stay in it for ${turns(R.holdTurns(s, me))}, or it goes back`;
  const spent = keeps ? `${of("spend", "occupy", n1(b.unity * (1 - keeps)))} of the army's ${n1(b.unity)} Unity${x && R.leavesBehind(s, me, x) ? `, which ${R.leavesBehind(s, me, x) === "resent" ? `turns into resentment in ${x.name}` : `stays in ${x.name} as inherited debt`}` : ""}` : `All of the army's Unity (${of("spend", "occupy", n1(b.unity))}). ${home}`;
  let forks = `<div class="btns">${go("Attack", "occupy")}</div>`;
  if (x) {
    const raid = R.previewBattle(s, a, to, { alone, raid: true })!, l = R.loot(s, x, me), o = b.occupy!, k = b.sack, cols: string[] = [];
    const toll = R.quarrelOf(s, s.armies.filter((y) => b.armies.includes(y.id))), quarrel = toll > 0 ? [`${of("quarrel", "", `${n1(toll)} Unity`)} from each army, in quarrels over the spoils`] : [];
    if (!x.wreck) cols.push(col("Raid", [`<b>${tip(`${n1(l.amount)} ${l.good}`, `calc:haul:${x.key}`)}</b> carried off`, `${of("chance", "raid", pct(raid.chance))} to win, because you only need to get in and out`], [`${pct(W.raidUnityLoss)} of the army's Unity`, `Nothing is taken over. Its ${x.tier === "city" ? `Luxury falls by ${W.raidLuxury}` : `${x.tier === "community" ? "Unity" : "Extraction"} falls by ${W.raidBar}`}`, `It can't be raided again for ${turns(W.raidRest)}`, ...quarrel], go("Raid it", "raid")));
    if (x.tier !== "city") cols.push(col("Occupy", [`${x.name}, a ${TYPE[x.type]} ${TIER[x.tier]} at ${n1(x.bar)}%`, `${tip(`${n1(F.siteOutput(taken(x), cut, habitsOf(s, me)))} ${C.siteTypes[x.type].good}`, `calc:outputafter:${x.key}`)} a turn`], [spent, hold, ...(x.tier === "community" ? [tip("Half the Community's own Unity", `calc:halved:${x.key}`)] : []), ...(x.debt > 0 ? [`${tip(n1(x.debt), `calc:dmult:${x.debt}:Extraction`)} inherited Extraction comes with it`] : []), ...quarrel], go("Attack and occupy", "occupy")));
    else {
      cols.push(col("Occupy", [`${x.name} itself, ${x.wreck ? "in ruins" : `making ${tip(`${n1(R.cultureOf(s, taken(x)))} Culture`, `calc:cultureafter:${x.key}`)} a turn`}`, `<b>${of("take", "occupy", `${n1(o.culture)} Culture`)}</b> at once`], [spent, hold, `A bill of ${tip(`${n1(R.billOf(s, taken(x)))} gold`, `calc:billafter:${x.key}`)} a turn, and growing`, `Its Luxury falls from ${n1(x.bar)} to ${tip(n1(o.luxuryAfter), `calc:fall:${x.key}`)}`, ...quarrel], go("Attack and occupy", "occupy")));
      cols.push(k ? col("Sack", [`<b>${of("take", "sack", `${n1(k.culture)} Culture`)}</b> at once`, `${x.name} makes nothing for ${tip(`${C.conquest.repairTurns} turns`, "calc:ruin")} or more`], [`${of("spend", "sack", n1(b.unity - k.armyUnity))} of the army's ${n1(b.unity)} Unity`, "You don't hold the City", "Its Luxury is gone, so there is nothing to sack again for a long time", ...quarrel], go("Attack and sack", "sack")) : `<div class="fork off"><h3>Sack</h3><p>${esc(b.sackBan!)}</p></div>`);
    }
    forks = `<div class="forks">${cols.join("")}</div>`;
    if (x.tier !== "settlement" && !x.wreck) {
      const by = [...R.besiegers(s, to).filter((y) => y.owner === me && y.id !== a.id), R.encamped(s, a, to)];
      const camp = `<section class="siege"><h3>${sieging ? "Keep waiting" : "Besiege it"}</h3><p>${sieging ? "You are already starving it out." : "Camp outside and let hunger do the work. Nothing gets out, and its defence weakens as its stores run down."} Each turn costs the army ${nt(W.siegeUnity)} Unity${R.campToll(s, by) > W.siegeUnity ? `, and ${nt(R.campToll(s, by) - W.siegeUnity)} more because armies quarrel in camp` : ""}.</p>
        ${waiting(s, by, x)}${sieging ? `<div class="btns">${doing(s, me, "Ask for tribute", { type: "terms", army: a.id, kind: "tribute" })}${doing(s, me, "Ask them to open the gates", { type: "terms", army: a.id, kind: "yield" })}</div>` : `<div class="btns">${doing(s, me, "Lay siege", { type: "besiege", army: a.id, to }, "go")}</div>`}</section>`;
      // When storming it is a poor bet, waiting comes first.
      forks = b.chance < 0.5 ? camp + forks : forks + camp;
    }
  }
  const aid = R.defenders(s, to).filter((y) => y.id !== foe?.id).length, awe = x && !sieging ? extra("awe", x) : 0;
  return `<h1>Attack ${esc(who)}?</h1><div class="odds"><div>${bold(n1(b.attack), `calc:force:${a.id}:${to}:${at}`)}<small>${b.armies.length > 1 ? `your host of ${b.armies.length}` : `your ${esc(a.name)}`}</small></div><div class="chance"><b>${of("chance", "", pct(b.chance))}</b><small>${odds}</small></div><div>${bold(n1(b.defence), `calc:defence:${to}`)}<small>${x ? (foe ? `${esc(x.name)}, and the ${esc(foe.name)}` : "no garrison") : `the ${esc(foe!.name)}`}${aid ? `, with ${aid} beside it` : ""}</small></div></div>
    ${friends.length ? `<p>${list(friends.map((f) => `The ${esc(f.name)}`))} ${friends.length > 1 ? "stand" : "stands"} beside it and ${alone ? "could" : "will"} join in. ${R.shared(s, [a, ...friends]) > 0 ? `They share a creed, so together they have ${pct(R.hostOrder(s, [a, ...friends]))} of their added strength and hardly quarrel.` : `Armies that fight side by side keep ${pct(W.hostOrder)} of their strength, lose Unity, and must go home before they join another host.`} <button class="link" data-do="alone" data-arg="${alone ? "" : "1"}">${alone ? "Call them in" : "Go alone instead"}</button></p>` : ""}
    ${awe ? `<p class="bad">Nobody may draw a blade in its Sanctuary. Attacking or besieging it costs the army ${n1(awe)} Unity at once.</p>` : ""}
    ${R.kinship(s, a, to) && !sieging ? `<p class="bad">They follow the same creed as your army. Marching on them costs it ${nt(R.kinship(s, a, to))} Unity at once.</p>` : ""}
    <p>Each side's strength can swing by ${pct(C.combat.luck)}. Win, and your army should keep about ${of("keep", "", pct(b.healthAfter))} health. Lose, and it goes straight home with ${of("limp", "", pct(a.health * (1 - Math.min(0.9, (W.beatenLoss + W.beatenPerHex * distance(b.from, a.home)) * R.toll(s, x)))))} left.</p>${forks}<div class="btns end"><button class="quiet" data-do="closeDialog" data-arg="">Call it off</button></div>`;
}
