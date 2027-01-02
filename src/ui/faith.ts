import { CONFIG as C } from "../config.ts";
import { GODS, keepsGod, type Effect } from "../engine/effects.ts";
import * as H from "../engine/faith.ts";
import * as F from "../engine/formulas.ts";
import { whyNot } from "../engine/game.ts";
import * as R from "../engine/rules.ts";
import type { Action, Army, GameState, Site } from "../engine/types.ts";
import { PANEL_COLOURS } from "./colours.ts";
import { esc, n1, nt, pct, signed, turns } from "./text.ts";

/** Everything the player sees of Faith, of old gods and of creeds. */
const T = C.faith, K = T.creed, P = T.patron;
const eff = (l: readonly Effect[], i: number) => pct(Math.abs(l[i].by));
const tip = (text: string, key: string) => `<span data-tip="${key}">${text}</span>`;
const row = (a: string, b: string) => `<div class="row"><span>${a}</span><b>${b}</b></div>`;
const go = (s: GameState, me: number, label: string, a: Action, cls = "") => { const why = whyNot(s, me, a); return `<span${why ? ` data-tip="why:${esc(why)}"` : ""}><button class="${cls}" data-do="act" data-arg="${esc(JSON.stringify(a))}"${why ? " disabled" : ""}>${label}</button></span>`; };
const opt = (name: string, text: string, btn: string) => `<div class="opt"><div><b>${name}</b><p>${text}</p></div>${btn}</div>`;
export const lower = (t: string) => t.replace(/^The/, "the");
export const upper = (t: string) => t[0].toUpperCase() + t.slice(1);
export const GOD_TEXT = `As a Community its Unity grows ${eff(P.effects, 0)} faster, and its army fights ${pct(P.home)} stronger within ${P.within} hexes of home. As a City its old Unity drains ${eff(P.effects, 1)} slower, but a temple can turn ${P.temple.gold} gold a turn into ${P.temple.culture} Culture.`;
export const CREED_TEXT = `Armies from believing places don't quarrel when they fight side by side, and are ${pct(K.order - 1)} stronger together, not ${pct(1 - C.war.hostOrder)} weaker. They tire ${pct(-K.tiring)} less far from home. In a City old Unity drains ${eff(K.effects, 0)} faster. But marching on a place of the same creed costs an army ${K.kin} Unity, and Luxury wears a creed away: at ${K.emptyAt} nothing is left of it.`;

const dot = (o: number) => `<i class="swatch" style="background:${PANEL_COLOURS[o]}"></i>`;
/** How each creed is doing: who follows it, where it goes next, and when. */
function creedTrack(s: GameState, me: number): string {
  if (!s.creeds?.length) return "";
  const own = H.ownCreed(s, me), places = Object.values(s.sites).filter((x) => x.tier !== "settlement" && !x.wreck);
  const moving = places.flatMap((x) => H.preaching(s, x).map((h) => { const had = x.belief?.[h.creed] ?? 0; return { x, h, had, left: h.rate > 0.05 ? Math.max(1, Math.ceil((100 - had) / h.rate - 1e-6)) : Infinity }; })).sort((a, b) => a.left - b.left);
  const line = (m: (typeof moving)[number]) => `<div class="opt"><div><b>${m.x.name}</b><i class="track"><i style="width:${m.had}%;background:${PANEL_COLOURS[s.creeds![m.h.creed].by]}"></i></i><p>${m.x.owner === me ? "Yours" : esc(s.players[m.x.owner].name)}. Hears it from ${m.h.from.name}${m.h.preacher ? ", with a preacher" : ""}. ${m.left > C.match.turns - s.turn ? "Too slow to join before the match ends." : `Joins in about ${tip(turns(m.left), `calc:belief:${m.x.key}:${m.h.creed}`)}.`}</p></div></div>`;
  const mine = moving.filter((m) => m.h.creed === own), lost = moving.filter((m) => m.h.creed !== own && m.x.owner === me);
  const tally = s.creeds.map((c, i) => row(`${dot(c.by)}${esc(upper(c.name))}`, `${places.filter((x) => x.creed === i).length} of ${places.length} places`)).join("");
  const won = own >= 0 ? s.creeds[own].won.length : 0;
  return `<section><h2>Who believes what</h2>${tally}<p class="fine">While this panel is open, the map shows it too. A filled drop is a creed, in its founder's colour. An empty drop is an old god. A ring fills as a creed wins a place over.</p></section>
    ${own >= 0 ? `<section><h2>Where your creed goes next</h2>${won ? `<p>It has earned you ${won * K.convert} Culture so far, from ${won} ${won === 1 ? "place" : "places"} of other peoples.</p>` : ""}${mine.length ? mine.slice(0, 6).map(line).join("") : "<p>Nowhere for now. Everyone within reach follows it, or your believers are too few or too rich to carry it farther.</p>"}</section>` : ""}
    ${lost.length ? `<section><h2>Other creeds reaching you</h2>${lost.slice(0, 6).map(line).join("")}</section>` : ""}`;
}

export function faithPanel(s: GameState, me: number): string {
  const q = s.players[me], L = R.ledger(s, me), own = H.ownCreed(s, me), places = Object.values(s.sites).filter((x) => x.tier !== "settlement");
  const makers = R.sitesOf(s, me).filter((x) => F.faith(x) > 0).map((x) => row(x.name, tip(signed(F.faith(x)), `calc:faithat:${x.key}`))).join("");
  const creeds = (s.creeds ?? []).map((c, i) => { const all = places.filter((x) => x.creed === i), mine = all.filter((x) => x.owner === me).length; return `<li><b>${esc(upper(c.name))}</b>, founded by ${c.by === me ? "you" : `the ${esc(s.players[c.by].name)}`} in ${s.sites[c.site].name} on turn ${c.turn}. ${all.length} ${all.length === 1 ? "place follows" : "places follow"} it${mine ? `, ${mine} of them yours` : ""}. It has won ${c.won.length} ${c.won.length === 1 ? "place" : "places"} from other peoples.</li>`; }).join("");
  const spot = R.sitesOf(s, me).filter((x) => x.tier === "community").sort((a, b) => H.creedPrice(s, a) - H.creedPrice(s, b) || b.bar - a.bar)[0];
  return `<header><div><h1>Faith</h1><p>What your people believe, and what it moves them to do</p></div><button class="quiet" data-do="close">Close</button></header>
    <section>${row("In store", tip(n1(q.faith ?? 0), "calc:faith:"))}${makers}${row("After this turn", tip(n1((q.faith ?? 0) + L.faith), "calc:faith:"))}<p class="fine">Communities make Faith from ${T.from}% Unity. Cities make none.</p></section>
    ${creedTrack(s, me)}
    <section><h2>What it can do</h2>
    ${opt("Call a pilgrimage", `${T.pilgrimage.culture} Culture at once. Each one you call makes the next ${T.pilgrimage.more} Faith dearer.`, go(s, me, `${nt(H.pilgrimPrice(s, me))} Faith`, { type: "pilgrimage" }))}
    ${opt("Found a creed", own >= 0 ? `Your people founded ${esc(s.creeds![own].name)}. A people founds only one.` : `In a Community at ${T.found.unity}% Unity. It costs ${T.found.more} more for each creed already in the world, and half as much on a holy hill.${spot ? ` Nearest to it is ${spot.name}, at ${n1(spot.bar)}%.` : ""}`, own >= 0 ? "" : `<em>${tip(`${nt(spot ? H.creedPrice(s, spot) : T.found.cost + T.found.more * (s.creeds?.length ?? 0))} Faith`, `calc:creedprice:${spot?.key ?? ""}`)}</em>`)}
    ${opt("Bless an army", `It doesn't tire for ${turns(T.bless.turns)}. Select the army.`, `<em>${T.bless.cost} Faith</em>`)}
    ${opt("Cleanse the land", `Takes ${T.cleanse.debt} inherited Extraction off a Community. Select the place.`, `<em>${T.cleanse.cost} Faith</em>`)}
    ${opt("Send a preacher", `Your own creed reaches one place ${T.preach.times === 2 ? "twice" : `${T.preach.times} times`} as fast for ${turns(T.preach.turns)}. Select the place, yours or a rival's.`, `<em>${T.preach.cost} Faith</em>`)}
    ${opt("Hold to the old god", `No creed gains ground in one place for ${turns(T.steadfast.turns)}. Select the place.`, `<em>${T.steadfast.cost} Faith</em>`)}</section>
    <section><h2>Creeds in the world</h2>${creeds ? `<ul class="memory">${creeds}</ul>` : "<p>Nobody has founded one yet. Every place still prays to its own god.</p>"}<p class="fine">A creed spreads by itself from believing places to their neighbours, and fastest from united Communities. Nobody is asked, and neither are you. Its founder gains ${K.convert} Culture for each place of another people it wins.</p></section>
    <section><h2>Old gods</h2><p>Every Community prays to the god of its land until it takes up a creed. ${GOD_TEXT}</p><h2>Creeds</h2><p>${CREED_TEXT}</p></section>`;
}

/** What one place believes, and what Faith can do there. */
export function faithCard(s: GameState, me: number, x: Site): string {
  if (!s.creeds || x.tier === "settlement" || x.wreck) return "";
  const own = x.owner === me, mine = H.ownCreed(s, me), god = lower(GODS[x.type]), coming = H.preaching(s, x), c = x.creed === undefined ? null : s.creeds[x.creed];
  const bits: string[] = [], acts: string[] = [];
  if (c) bits.push(`<p>It follows <b>${esc(c.name)}</b>, which the ${esc(s.players[c.by].name)} founded.${x.tier === "city" ? ` Its people still live by ${tip(pct(R.zealOf(x)), `calc:fervour:${x.key}`)} of it.` : ""}</p>`);
  else if (keepsGod(x)) bits.push(`<p>It prays to <b>${god}</b>, its old god.${x.steadfast ? ` It has sworn to hold to it for ${turns(x.steadfast)} more.` : ""}</p>`);
  for (const h of coming) { const v = x.belief?.[h.creed] ?? 0, left = h.rate > 0.05 ? Math.ceil((100 - v) / h.rate - 1e-6) : null; bits.push(`<div class="opt"><div><b>${esc(upper(s.creeds[h.creed].name))}</b> is reaching it<i class="track"><i style="width:${v}%"></i></i><p>From ${h.from.name}${h.preacher ? ", with a preacher" : ""}. ${tip(`${n1(v)} of 100`, `calc:belief:${x.key}:${h.creed}`)}, ${tip(signed(h.rate), `calc:belief:${x.key}:${h.creed}`)} a turn${left === null ? "" : `, so ${turns(left)} to go`}.</p></div></div>`); }
  if (own) {
    if (x.tier === "community") {
      const d = Math.min(x.debt, T.cleanse.debt);
      if (x.debt > 0) acts.push(opt("Cleanse the land", `Takes ${n1(d)} off its inherited Extraction.`, go(s, me, `${T.cleanse.cost} Faith`, { type: "cleanse", site: x.key })));
      if (mine < 0) acts.push(opt("Found a creed here", x.bar < T.found.unity ? `Needs ${T.found.unity}% Unity. It has ${n1(x.bar)}%.` : "It will spread to its neighbours by itself.", go(s, me, `${nt(H.creedPrice(s, x))} Faith`, { type: "creed", site: x.key })));
    } else if (keepsGod(x)) acts.push(opt(`Temple of ${god}`, x.temple ? `It costs ${tip(`${P.temple.gold} gold`, `calc:temple:${x.key}`)} a turn for ${P.temple.culture} Culture, while you can pay.` : `Would turn ${tip(`${P.temple.gold} gold`, `calc:temple:${x.key}`)} a turn into ${P.temple.culture} Culture. Close it whenever you like.`, go(s, me, x.temple ? "Close it" : "Open it", { type: "temple", site: x.key })));
    if (keepsGod(x) && coming.length && !x.steadfast) acts.push(opt("Hold to the old god", `No creed gains ground here for ${turns(T.steadfast.turns)}.`, go(s, me, `${T.steadfast.cost} Faith`, { type: "steadfast", site: x.key })));
  }
  if (mine >= 0 && coming.some((h) => h.creed === mine) && !x.preached) acts.push(opt("Send a preacher", `Your creed reaches it ${T.preach.times === 2 ? "twice" : `${T.preach.times} times`} as fast for ${turns(T.preach.turns)}.`, go(s, me, `${T.preach.cost} Faith`, { type: "preach", site: x.key })));
  return bits.length || acts.length ? `<section><h2>Belief</h2>${bits.join("")}${acts.join("")}</section>` : "";
}
/** Blessing an army, or how long its blessing lasts. */
export function blessLine(s: GameState, me: number, a: Army): string {
  if (!s.creeds) return "";
  if (a.blessed) return `<p>It is blessed, and won't tire for ${turns(a.blessed)}.</p>`;
  return a.owner === me ? `<div class="btns">${go(s, me, `Bless it for ${T.bless.cost} Faith`, { type: "bless", army: a.id })}<small>It won't tire for ${turns(T.bless.turns)}, however far from home.</small></div>` : "";
}
