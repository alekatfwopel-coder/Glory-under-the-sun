import { CONFIG as C } from "../config.ts";
import { whyNot } from "../engine/game.ts";
import * as R from "../engine/rules.ts";
import type { GameState, HexKey, Site, Way } from "../engine/types.ts";
import { lender } from "../engine/powers.ts";
import { Cap, NAME } from "./powers.ts";
import { landCard } from "./land.ts";
import { esc, n1, pct, turns } from "./text.ts";

/** The crisis of an empty treasury, and the digging of canals. */
const WAYS = ["letGo", "strip", "levy", "faithful", "borrow"] as const;
/** Borrowing needs somebody to borrow from. */
const open = (s: GameState) => WAYS.filter((w) => w !== "borrow" || s.powers);
const K = C.crisis;
const TITLE: Record<Way, string> = { letGo: "Let a City go", strip: "Strip the palaces", levy: "Tax the camps", faithful: "Ask the faithful", borrow: "Borrow from abroad" };
const why: Record<Exclude<Way, "borrow">, string> = {
  letGo: `It becomes a free City that anyone may take. Your other Cities cost ${pct(K.letGo.off)} less for ${turns(K.letGo.turns)}.`,
  strip: `One City loses ${pct(K.strip.share)} of its Luxury for good, and you get ${K.strip.gold} gold for every point. Its bill and its Culture fall with it.`,
  levy: `${K.levy.gold} gold at once. Every Settlement gains ${K.levy.extraction} Extraction, and every Community loses ${K.levy.unity} Unity.`,
  faithful: `For ${K.faithful.faith} Faith, Cities that follow your own creed cost ${pct(K.faithful.off)} less for ${turns(K.faithful.turns)}.`,
};
/** Who would lend, and on what terms. */
const loanText = (s: GameState, me: number) => `${Cap(NAME[lender(s, me)])}, who thinks better of you, would lend ${C.powers.loan.gold} gold. You owe ${C.powers.loan.owed} by turn ${C.powers.lands}. If you don't pay, you lose ${-C.powers.loan.rep} reputation with them on the day they land.`;
const btn = (s: GameState, me: number, way: Way, label: string, site?: HexKey, tip = "") => { const a = { type: "crisis", way, ...(site ? { site } : {}) } as const; return `<button data-do="act" data-arg="${esc(JSON.stringify(a))}"${tip ? ` data-tip="${tip}"` : ""}${whyNot(s, me, a) ? " disabled" : ""}>${label}</button>`; };

export const inCrisis = (s: GameState, me: number) => !s.over && !!s.creeds && R.shortOf(s, me).length > 0 && open(s).some((w) => !s.players[me].ways?.includes(w));

export function crisisPanel(s: GameState, me: number): string {
  const cities = R.sitesOf(s, me).filter((x) => x.tier === "city").sort((a, b) => b.bar - a.bar), short = R.shortOf(s, me), used = s.players[me].ways ?? [];
  const each = (w: Way, label: (x: Site) => string, tip: (x: Site) => string) => cities.map((x) => btn(s, me, w, label(x), x.key, tip(x))).join("");
  const reason = (w: Way) => whyNot(s, me, { type: "crisis", way: w, ...(w === "letGo" || w === "strip" ? { site: cities[0]?.key } : {}) });
  const body = (w: Way) => w === "letGo" ? each(w, (x) => `${x.name}, a bill of ${n1(R.billOf(s, x))}`, (x) => `calc:bill:${x.key}`) : w === "strip" ? each(w, (x) => `${x.name}, for ${n1(R.stripGold(x))} gold`, (x) => `calc:strip:${x.key}`) : btn(s, me, w, w === "levy" ? `Take ${K.levy.gold} gold` : w === "borrow" ? `Borrow ${C.powers.loan.gold} gold` : `Ask, for ${K.faithful.faith} Faith`);
  return `<header><h1>The treasury is empty</h1><button class="quiet" data-do="close">Close</button></header>
    <section><p>And everyone knows it.</p><p>${short.length ? `You can't cover ${short.map((k) => s.sites[k].name).join(" and ")} this turn. There are ways out, but each can be used only once in a match.` : "For now, your gold covers your Cities."} Selling goods in the ledger costs you less, if you have any.</p></section>
    ${open(s).map((w) => { const no = reason(w); return `<section class="way${used.includes(w) ? " used" : ""}"><h2>${TITLE[w]}</h2><p>${w === "borrow" ? loanText(s, me) : why[w]}</p>${used.includes(w) ? `<p class="fine">Already used.</p>` : `<div class="btns">${body(w)}</div>${no && short.length ? `<p class="fine">${no}</p>` : ""}`}</section>`; }).join("")}
    <p class="fine" style="padding:0 18px 18px">Or do nothing. Cities you can't pay are defunded, and those you can't pay even then may break away.</p>`;
}

// ---------- canals ----------
/** Canals this people could lead on, with the hexes the water could reach next. */
export const diggable = (s: GameState, me: number): Map<HexKey, number> => new Map(s.map.canals.flatMap((_, c) => R.digs(s, me, c).map((k): [HexKey, number] => [k, c])));
export function digCard(s: GameState, me: number, k: HexKey): string {
  const c = diggable(s, me).get(k);
  if (c === undefined) return "";
  const cost = R.digCost(s, c), a = { type: "dig", canal: c, to: k } as const, no = whyNot(s, me, a), t = R.dugLand(s, k);
  return `<section class="decide"><h2>Lead the canal here</h2><p>Canal diggers could bring the water to this hex. It opens land for one more canal Settlement, and your Ideas and creed travel along the water.</p>    <div class="btns"><button class="go" data-do="act" data-arg="${esc(JSON.stringify(a))}" data-tip="calc:dig:${c}"${no ? " disabled" : ""}>Dig for ${n1(cost.gold)} gold and ${n1(cost.materials)} materials</button></div>${no ? `<p class="why">${no}</p>` : ""}<p class="fine">Founding the Settlement is paid for separately, and anyone in reach may do it. The next hex of this canal will cost ${C.digging.more} times as much.</p></section>${landCard({ type: "canal", traits: [t] })}`;
}
/** On a canal site: whether the water could go on, and for how much. */
export function digLine(s: GameState, me: number, x: Site): string {
  const c = s.map.hexes[x.key].spot?.canal;
  if (x.type !== "canal" || c === undefined || !s.creeds) return "";
  const to = R.digs(s, me, c), cost = R.digCost(s, c);
  return to.length ? `<section><h2>Dig on</h2><p>This canal could be led one hex farther, for <span data-tip="calc:dig:${c}">${n1(cost.gold)} gold and ${n1(cost.materials)} materials</span>. Choose where:</p><div class="btns">${to.map((k) => `<button data-do="select" data-arg="${k}">${C.land.traits[R.dugLand(s, k)].name}</button>`).join("")}</div></section>` : "";
}
