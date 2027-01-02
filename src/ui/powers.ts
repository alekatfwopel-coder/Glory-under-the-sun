import { CONFIG as C } from "../config.ts";
import { whyNot } from "../engine/game.ts";
import * as W from "../engine/powers.ts";
import * as R from "../engine/rules.ts";
import type { Action, GameState, HexKey, Power, Prize, Visit } from "../engine/types.ts";
import { IDEA, ideaName } from "./ideas.ts";
import { PANEL_COLOURS, panelColour } from "./colours.ts";
import { shortName } from "./peoples.ts";
import { esc, n1, nt, pct, signed, turns } from "./text.ts";

/** Everything the player sees of the two powers: envoys and bids, what they think of everyone, soldiers for hire, and the invasion. */
const P = C.powers;
export const NAME = W.POWER_NAME;
export const Cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const tip = (text: string, key: string) => `<span data-tip="${key}">${text}</span>`;
const row = (a: string, b: string, cls = "") => `<div class="row ${cls}"><span>${a}</span><b>${b}</b></div>`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const go = (s: GameState, me: number, label: string, a: Action, cls = "") => { const no = whyNot(s, me, a); return `<button class="${cls}" data-do="act" data-arg="${esc(JSON.stringify(a))}"${no ? ` disabled data-tip="why:${esc(no)}"` : ""}>${label}</button>`; };
const who = (s: GameState, me: number, p: number) => (p === me ? "you" : `the ${esc(s.players[p].name)}`);
const Short = (s: GameState, me: number, p: number) => (p === me ? "You" : esc(shortName(s.players[p])));
const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** What a prize is, in words. */
export const prizeText = (w: Power, z: Prize): { name: string; text: string } => {
  const until = "Lasts until their next envoy, or until the invasion is over if none is left to come.";
  if (z === "trade") return w === 0 ? { name: "Trade", text: `Everything you sell fetches ${pct(P.sell)} more gold. ${until}` } : { name: "Passage", text: `All your armies march ${P.moves === 1 ? "one hex" : `${P.moves} hexes`} farther each turn. ${until}` };
  if (z === "soldiers") return { name: "Soldiers", text: `You may hire up to ${P.hire.most === 2 ? "two" : P.hire.most} armies, for ${P.hire.gold} gold each and ${P.hire.pay} a turn. ${w === 0 ? "They are strong against walls." : "They are fast, and strong in the open."} You can hire until their next envoy comes. Armies you have hired stay as long as they are paid.` };
  return { name: ideaName(z), text: `${IDEA[z].text} They teach it only once, and then it travels like any other Idea.` };
};
/** What the places in a bidding are worth, in words, for this many bidders. */
export function ladder(n: number): string {
  const q = W.places(n), none = q.good + 1, low = n - q.low + 1;
  return `<table><tbody><tr><th>The highest bid</th><td>${signed(P.rep.top, nt)} reputation, and the prize</td></tr><tr><th>${q.good === 2 ? "2nd" : `2nd to ${nth(q.good)}`}</th><td>${signed(P.rep.good, nt)}</td></tr>${q.none > 0 ? `<tr><th>${q.none === 1 ? nth(none) : `${nth(none)} to ${nth(low - 1)}`}</th><td>nothing</td></tr>` : ""}<tr><th>${q.low === 1 ? "The lowest" : `The lowest ${q.low === 2 ? "two" : q.low}`}, or less than ${P.least} gold</th><td>${signed(P.rep.bottom, nt)}</td></tr></tbody></table>`;
}
/** Steps offered as ready-made bids. */
const STEPS = [10, 25, 50, 100, 200, 400];
function envoyCard(s: GameState, me: number, w: Power): string {
  const mine = s.players[me].bid ?? 0, have = s.players[me].goods.gold + mine, n = s.players.filter((q) => q.alive).length;
  const offers = W.prizes(s, w, me);
  return `<section class="decide"><h2>An envoy of ${NAME[w]} is here</h2><p>Every people offers gold in a closed chest. All of them are opened when the turn ends, and nobody gets any back. Only the order counts, not how much you gave.</p>${ladder(n)}
    <h3>Your offer</h3><p>${mine ? `You have put <b>${mine} gold</b> in the chest. You can still change it.` : `You have offered nothing yet. You have ${n1(have)} gold.`}</p>
    <div class="bid"><input id="bid" type="number" inputmode="numeric" min="0" step="1" max="${Math.floor(have)}" value="${mine || ""}" placeholder="Gold" aria-label="Gold to offer"><button class="go" data-do="bid">${mine ? "Change it" : "Put it in the chest"}</button></div>
    <div class="btns">${STEPS.filter((v) => v <= have).map((v) => go(s, me, String(v), { type: "bid", gold: v })).join("")}${mine ? go(s, me, "Take it back", { type: "bid", gold: 0 }, "quiet") : ""}</div>
    <details><summary>What the winner may choose</summary>${offers.map((z) => { const t = prizeText(w, z); return `<div class="opt"><div><b>${t.name}</b><p>${t.text}</p></div></div>`; }).join("")}</details></section>`;
}
function prizeCard(s: GameState, me: number, v: Visit): string {
  return `<section class="decide"><h2>You gave the most. Choose your prize</h2><p>The envoy of ${NAME[v.power]} is waiting. If you don't choose by the end of turn ${v.turn + P.choose}, you get ${prizeText(v.power, "trade").name.toLowerCase()}.</p>${W.prizes(s, v.power, me).map((z) => { const t = prizeText(v.power, z); return `<div class="opt"><div><b>${t.name}</b><p>${t.text}</p></div>${go(s, me, "Choose", { type: "prize", power: v.power, prize: z }, "go")}</div>`; }).join("")}</section>`;
}
/** The places where hired soldiers could report. */
const posts = (s: GameState, me: number, w: Power): HexKey[] => R.sitesOf(s, me).filter((x) => !W.whyNotHire(s, me, w, x.key)).sort((a, b) => ["city", "community", "settlement"].indexOf(a.tier) - ["city", "community", "settlement"].indexOf(b.tier) || b.bar - a.bar).map((x) => x.key);
function dealCard(s: GameState, me: number, w: Power): string {
  const d = R.dealOf(s, me, w);
  if (!d) { const o = s.powers!.deals[w]; return o ? `<p class="fine">${Cap(who(s, me, o.by))} ${o.kind === "trade" ? `won their ${prizeText(w, "trade").name.toLowerCase()}` : "may hire their soldiers"}.</p>` : ""; }
  if (d.kind === "trade") return `<p class="cue">You won their ${prizeText(w, "trade").name.toLowerCase()}. ${w === 0 ? `Your sales fetch ${pct(P.sell)} more.` : `Your armies march ${P.moves} hex farther.`}</p>`;
  const at = posts(s, me, w).slice(0, 4), why = R.sitesOf(s, me).map((x) => W.whyNotHire(s, me, w, x.key)).find(Boolean);
  return `<p class="cue">You may hire their soldiers. ${d.hired} of ${P.hire.most} hired.</p>${d.hired < P.hire.most ? (at.length ? `<div class="btns">${at.map((k) => go(s, me, `To ${s.sites[k].name}, ${P.hire.gold} gold`, { type: "hire", power: w, site: k })).join("")}</div><p class="fine">They come at ${tip(n1(C.army.baseStrength * hiredMult()), "calc:hired:")} strength and cost ${P.hire.pay} gold a turn.</p>` : `<p class="fine">${why ?? ""}</p>`) : ""}`;
}
const hiredMult = () => 1 + P.hire.unity / C.army.unityLinear + P.hire.unity ** 2 / C.army.unitySquare;

/** The list of whom a power dislikes, with a bar for each people. */
function grudgeList(s: GameState, me: number, w: Power): string {
  const g = W.grudges(s, w), top = Math.max(1, g[0]?.total ?? 1);
  return `<div class="grudges">${g.map((x) => `<div class="racer"><span${x.player === me ? "" : ` class="ref" role="link" tabindex="0" data-tip="people:${x.player}"`}>${Short(s, me, x.player)}</span><i class="track"><i style="width:${Math.max(0, (100 * x.total) / top)}%;background:${PANEL_COLOURS[x.player]}"></i></i><b data-tip="calc:grudge:${w}:${x.player}">${n1(x.total)}</b></div>`).join("")}</div>`;
}
/** What the list would mean if they landed today. */
function omen(s: GameState, me: number, w: Power): string {
  const m = W.marked(s, w), half = w ? "eastern" : "western", D = P.dislike;
  const split = `everybody in the ${half} half would be raided, and nobody's Cities taken`;
  const words = m.main === null && m.second === null ? `Nobody is hated ${D.clear} points more than the rest, so ${split}.`
    : `${[m.main !== null ? `their main army would come for <b>${who(s, me, m.main)}</b>` : "", m.second !== null ? `${m.main !== null ? "their second" : "their second army would come"} for <b>${who(s, me, m.second)}</b>` : ""].filter(Boolean).join(", and ")}${m.main === null || m.second === null ? ". The others near them would be raided" : ""}.`;
  return `<p>${s.turn < P.lands ? "If they landed today: " : ""}${s.turn < P.lands ? words[0].toLowerCase() + words.slice(1) : words}</p>`;
}
function powerSection(s: GameState, me: number, w: Power): string {
  const next = W.nextVisit(s.turn, w), rep = W.reputation(s, w, me), landed = s.powers!.landed?.[w], last = [...s.powers!.visits].reverse().find((v) => v.power === w);
  const armies = s.armies.filter((a) => a.power === w);
  return `<section><h2><i class="flag p${w}" style="background:${panelColour(R.ownerOf(w))}"></i> ${Cap(NAME[w])}</h2>
    ${row("What they think of you", tip(`${n1(rep)} of 100`, `calc:rep:${w}`))}${next !== null ? row("Next envoy", next === s.turn ? "here now" : `turn ${next}`) : s.turn < P.lands ? row("They land", `turn ${P.lands}`) : ""}${dealCard(s, me, w)}
    ${landed && s.turn <= P.ends ? `<p>${landed.main === null && landed.second === null ? "They hate nobody above the rest, so they raid wherever they please." : `They came for ${list([landed.main, landed.second].filter((p): p is number => p !== null).map((p) => `<b>${who(s, me, p)}</b>`))}.`} They go home after turn ${P.ends}.</p>` : ""}
    ${armies.length ? `<ul class="memory">${armies.map((a) => `<li>The ${esc(a.name)}, strength ${tip(n1(R.strengthOf(s, a)), `calc:strength:${a.id}`)}${a.job!.kind === "garrison" ? `, holding ${s.sites[a.hex]?.name ?? "on"}` : a.job!.target === me ? ", and it has come for <b>you</b>" : `, come for ${who(s, me, a.job!.target)}`}.</li>`).join("")}</ul>` : ""}
    ${s.turn < P.lands ? `<h3>Whom they dislike</h3>${grudgeList(s, me, w)}${omen(s, me, w)}` : ""}
    ${last ? `<details${last.turn === s.turn - 1 ? " open" : ""}><summary>The last bids, turn ${last.turn}</summary>${visitTable(s, me, last)}</details>` : ""}</section>`;
}
function visitTable(s: GameState, me: number, v: Visit): string {
  const order = s.players.filter((q) => v.rank[q.id] > 0).sort((a, b) => v.rank[a.id] - v.rank[b.id] || a.id - b.id);
  return `<table><thead><tr><td></td><th>Gold</th><th>Reputation</th></tr></thead><tbody>${order.map((q) => `<tr><th>${v.rank[q.id]}. ${Short(s, me, q.id)}${v.winner === q.id && v.prize ? `, ${prizeText(v.power, v.prize).name.toLowerCase()}` : ""}</th><td>${v.bids[q.id]}</td><td>${signed(v.change[q.id], nt)}</td></tr>`).join("")}</tbody></table>`;
}
export function powersPanel(s: GameState, me: number): string {
  const w = W.envoyOn(s.turn), won = W.waiting(s, me), loan = s.powers!.loans[me];
  return `<header><div><h1>The two powers</h1><p>${s.turn < P.lands ? `Both will land on turn ${P.lands}` : s.turn <= P.ends ? "They are here" : "They have gone home"}</p></div><button class="quiet" data-do="close">Close</button></header>
    ${won ? prizeCard(s, me, won) : ""}${w !== null ? envoyCard(s, me, w) : ""}
    ${loan ? `<section><h2>What you owe</h2><p>${Cap(NAME[loan.power])} lent you ${P.loan.gold} gold. Pay back ${loan.owed} by turn ${P.lands}, or lose ${-P.loan.rep} reputation with them just as they land.</p><div class="btns">${go(s, me, `Pay back ${loan.owed} gold`, { type: "repay" })}</div></section>` : ""}
    ${W.POWERS.map((p) => powerSection(s, me, p)).join("")}
    <p class="fine" style="padding:0 18px 18px">Envoys come every ${turns(P.visits.every)} until turn ${P.visits.last}, from each power in turn. Pleasing one doesn't anger the other. On turn ${P.lands} both invade, each from its own side.</p>`;
}

/** The short button in the top bar. */
export function powersStat(s: GameState, me: number): string {
  if (!s.powers) return "";
  const now = W.envoyOn(s.turn), next = W.nextVisit(s.turn), big = now !== null ? "Envoy here" : next !== null ? `Envoy ${next}` : s.turn < P.lands ? `Landing ${P.lands}` : s.turn <= P.ends ? "Invasion" : "At peace";
  const rep = W.POWERS.map((w) => `<u>${w ? "E" : "W"} ${Math.round(W.reputation(s, w, me))}</u>`).join(" ");
  return `<button class="stat envoys${now !== null && !s.players[me].bid ? " calls" : ""}" data-do="powers" data-tip="calc:envoy:" aria-label="The two powers. ${big}."><svg class="ico" viewBox="0 0 16 16"><path d="M3 1V15" stroke="currentColor" stroke-width="1.6"/><path d="M4 2H13L10.5 5L13 8H4z" fill="${now !== null ? "#c1121f" : "#b9c4d4"}"/></svg><span><b>${big}</b><small>${rep}</small></span></button>`;
}
/** What the end of the turn would cost a player who forgot the envoy. */
export const snub = (s: GameState, me: number): string[] => { const w = s.powers && !s.over ? W.envoyOn(s.turn) : null; return w !== null && (s.players[me].bid ?? 0) < P.least ? [`An envoy of ${NAME[w]} is here and you have offered ${s.players[me].bid ? `less than ${P.least} gold` : "nothing"}. They will remember it: ${signed(P.rep.bottom, nt)} reputation.`] : []; };
/** Foreign soldiers near a player's land, for the red band. */
export const invaders = (s: GameState, me: number): string[] => {
  const near = s.armies.filter((a) => a.power !== undefined && a.job!.kind !== "garrison" && a.job!.target === me).map((a) => a.name);
  return near.length ? [`The ${list(near)} ${near.length > 1 ? "have" : "has"} come for you.`] : [];
};
/** An invader's line on its card. */
export const invaderLine = (s: GameState, me: number, a: { power?: Power; job?: { kind: string; target: number; took: number; most: number }; bag?: Partial<Record<string, number>>; hex: HexKey }): string => {
  const j = a.job!, loot = Object.entries(a.bag ?? {}).filter(([, n]) => n! > 0.05).map(([g, n]) => `${n1(n!)} ${g}`), t = Cap(who(s, me, j.target));
  const what = j.kind === "garrison" ? `It holds ${s.sites[a.hex]?.name ?? "this place"} until somebody drives it out.` : j.kind === "band" ? `It raids ${who(s, me, j.target)} for goods, and takes no Cities.`
    : `It came for ${who(s, me, j.target)}. It will ${a.power ? "sack" : "take"} ${j.most === 1 ? "one City" : `up to ${j.most} Cities`}${j.took ? `, and has had ${j.took}` : ""}.`;
  return `<p>${what}</p>${loot.length ? `<p>It carries ${list(loot)}. Whoever beats it in the open gets that.</p>` : ""}${j.kind !== "garrison" && j.target !== me ? `<p class="fine">${t} would be glad of help: beating it earns a song worth ${P.helpSong} Culture.</p>` : ""}`;
};
