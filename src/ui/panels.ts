import { CONFIG as C } from "../config.ts";
import * as F from "../engine/formulas.ts";
import { cityOutlook, compare, treasury, type Path } from "../engine/forecast.ts";
import { whyNot } from "../engine/game.ts";
import * as R from "../engine/rules.ts";
import type { Action, Army, GameState, Good, HexKey, PeopleId, Personality, Site } from "../engine/types.ts";
import { good as icon, siteArt, works } from "./art.ts";
import type { Chart } from "./chart.ts";
import { mapColour, PANEL_COLOURS, panelColour } from "./colours.ts";
import { invaderLine, invaders, powersStat, snub } from "./powers.ts";
import { lineKey, troubleKey } from "./working.ts";
import { alarms, heldLine, kindLine, siegeCard, slipping, stateLine } from "./war.ts";
import { habitsOf, mod, type Habits } from "../engine/effects.ts";
import { ideaCard, ideaName, idle, thinking } from "./ideas.ts";
import { blessLine, faithCard } from "./faith.ts";
import * as H from "../engine/faith.ts";
import { landCard, landWords } from "./land.ts";
import { held } from "../engine/ideas.ts";
import { digCard, digLine } from "./crisis.ts";
import { chronicleList, cardTitle, foreseen, memoryCard, onward, slotCard, troubleCard } from "./buildings.ts";
import { fullName, offerOf, plan, slotsOpen, slotsUsed } from "../engine/build.ts";
import { BAR, barWord, esc, few, GOOD, n0, n1, nt, pct, PERSONALITY, signed, TIER, turns, TYPE, TYPE_RULE } from "./text.ts";
import { FLAGS, PEOPLE, PEOPLE_IDS, peopleFlag, peopleText, shortName } from "./peoples.ts";

export { battleDialog } from "./war.ts";
export type Charts = Record<string, Chart>;
const GOODS: Good[] = ["grain", "materials", "gold"];
const NOW = "#f7c62f", WAIT = "#e9d3e4";

export function button(label: string, act: string, arg = "", why: string | null = null, cls = ""): string {
  return `<button class="${cls}" data-do="${act}" data-arg="${esc(arg)}"${why ? " disabled" : ""}>${label}</button>${why ? `<small class="why">${esc(why)}</small>` : ""}`;
}
const doAct = (s: GameState, me: number, label: string, a: Action, cls = "") => button(label, "act", JSON.stringify(a), whyNot(s, me, a), cls);
const flag = (o: number) => `<i class="flag ${o < -1 ? `p${-2 - o}` : `f${o < 0 ? o : FLAGS[o]}`}" style="background:${panelColour(o)}"></i>`;
const chart = (c: Charts, id: string, spec: Chart) => { c[id] = spec; return `<div class="chart" data-chart="${id}" style="height:${spec.height}px"></div>`; };
/** A figure that shows its working in a tooltip. */
const tip = (text: string, key: string) => `<span data-tip="${key}">${text}</span>`;
const row = (a: string, b: string, cls = "") => `<div class="row ${cls}"><span>${a}</span><b>${b}</b></div>`;

/** When gold and grain run into trouble if nothing changes, as short lines that open their working. */
function ahead(s: GameState, me: number): { good: "gold" | "grain"; short: string; long: string }[] {
  const out: { good: "gold" | "grain"; short: string; long: string }[] = [], on = (t: number) => (t === s.turn ? "this turn" : `turn ${t}`);
  const hasCity = R.sitesOf(s, me).some((x) => x.tier === "city");
  for (const good of ["gold", "grain"] as const) {
    const o = treasury(s, me, good), key = `calc:store:${good}`;
    if (good === "gold" ? !hasCity : o.dry === null) continue;
    if (o.behind !== null) out.push({
      good, short: `${GOOD[good]} ${o.dry !== null ? `gone ${tip(on(o.dry), key)}` : `falls from ${tip(on(o.behind), key)}`}`,
      long: `${good === "gold" ? "Gold bills overtake your income" : "Your people eat more grain than you grow"} ${o.behind === s.turn ? "already" : `from ${tip(on(o.behind), key)}`}${o.dry !== null ? `, and your store runs out ${o.dry === s.turn ? `<b>${tip("this turn", key)}</b>` : `on <b>${tip(on(o.dry), key)}</b>`}` : ", but your store lasts to the end"}.`,
    });
  }
  return out;
}

// ---------- top bar ----------
export function topBar(s: GameState, me: number): string {
  const p = s.players[me], L = R.ledger(s, me);
  const goods = GOODS.map((g) => {
    const inc = L.income.filter((l) => l.good === g).reduce((t, l) => t + l.amount, 0), out = L.expenses.filter((l) => l.good === g).reduce((t, l) => t + l.amount, 0);
    return `<button class="stat" data-do="ledger" data-tip="calc:good:${g}" aria-label="${GOOD[g]} ${n1(p.goods[g])}, next turn plus ${n1(inc)}, minus ${n1(out)}. Open the ledger.">${icon(g)}<span><b>${n1(p.goods[g])}</b> <em>${GOOD[g]}</em><small><u class="in">+${n1(inc)}</u> <u class="out">−${n1(out)}</u></small></span></button>`;
  }).join("");
  const top = Math.max(1, ...s.players.map((x) => x.culture));
  // With many players the bar shows who leads, and you.
  const order = [...s.players].sort((a, b) => b.culture - a.culture || a.id - b.id), many = s.players.length > 3, shown = !many ? s.players : order.filter((x, i) => i < (order.findIndex((q) => q.id === me) < 3 ? 4 : 3) || x.id === me);
  const race = shown.map((x) => `<div class="racer${x.alive ? "" : " gone"}">${flag(x.id)}<span${x.alive ? ` class="ref" role="link" tabindex="0" data-tip="people:${x.id}"` : ""}>${many ? `${order.indexOf(x) + 1}. ` : ""}${x.id === me ? "You" : esc(shortName(x))}</span><i class="track"><i style="width:${(100 * x.culture) / top}%;background:${PANEL_COLOURS[x.id]}"></i></i><b data-tip="${many ? "calc:race:" : `calc:total:${x.id}`}">${n1(x.culture)}</b></div>`).join("");
  return `<div class="stats">${goods}<div class="stat still" data-tip="calc:score:">${icon("culture")}<span><b>${n1(p.culture)}</b> <em>Culture</em><small><u class="in">+${n1(L.culture)}</u></small></span></div>${s.creeds ? `<button class="stat" data-do="faith" data-tip="calc:faith:" aria-label="${n1(p.faith ?? 0)} Faith, next turn plus ${n1(L.faith)}. Open beliefs.">${icon("faith")}<span><b>${n1(p.faith ?? 0)}</b> <em>Faith</em><small><u class="in">+${n1(L.faith)}</u></small></span></button>` : ""}<button class="stat${thinking(s, me).length || idle(s, me).length ? " ripe" : ""}" data-do="ideas" data-tip="calc:ideas:" aria-label="${n1(p.ideas)} Learning, next turn plus ${n1(L.ideas)}. Open Ideas.">${icon("ideas")}<span><b>${n1(p.ideas)}</b> <em>Learning</em><small><u class="in">+${n1(L.ideas)}</u></small></span></button>${(() => { const a = ahead(s, me); return a.length ? `<div class="ahead" aria-label="What is coming"><small>${a.map((x) => x.short).join("</small><small>")}</small></div>` : ""; })()}${powersStat(s, me)}</div>
  <div class="race" aria-label="Culture race">${race}</div>
  <div class="turn"><div><b>Turn ${s.turn}</b><small>of ${C.match.turns}</small></div><button class="go" data-do="end">End turn</button><button class="quiet" data-do="menu" aria-label="Menu">Menu</button></div>`;
}

/** What will go wrong at the end of this turn, in plain words. */
export function warnings(s: GameState, me: number): string[] {
  const L = R.ledger(s, me), out: string[] = [], name = (k: HexKey) => s.sites[k].name;
  const by = (st: string) => Object.keys(L.cityPay).filter((k) => L.cityPay[k] === st).map(name);
  const share = (n: string) => pct(R.defundShare(s, R.sitesOf(s, me).find((x) => x.name === n)!)), f = by("forced"), u = by("unpaid");
  if (f.length) out.push(`You can't cover ${list(f)}. ${f.length > 1 ? "They" : "It"} will be defunded: ${share(f[0])} of the bill and no Culture.`);
  if (u.length) out.push(`You can't even pay ${share(u[0])} for ${list(u)}. ${u.length > 1 ? "Each has" : "It has"} a ${pct(C.defund.secessionChance)} chance to secede.`);
  if (L.unpaidArmies.length && R.seizes(s, me)) out.push(`${list(L.unpaidArmies.map((id) => { const a = s.armies.find((y) => y.id === id)!; return `The ${a.name} will seize ${name(a.home)}`; }))} for want of pay. Find the gold, or disband them first.`);
  else if (L.unpaidArmies.length) out.push(`The ${list(L.unpaidArmies.map((id) => s.armies.find((a) => a.id === id)!.name))} will disband for want of pay.`);
  const lent = by("lent");
  if (lent.length) out.push(`You can't cover ${list(lent)}, so its moneylenders will. They will want more back.`);
  if (L.idle.length) out.push(`No stores for the upkeep of ${list(L.idle.map(name))}. ${L.idle.length > 1 ? "Their" : "Its"} buildings will stand idle.`);
  if (L.hungry.length) {
    const c = L.hungry.filter((k) => s.sites[k].tier === "city").map(name), m = L.hungry.filter((k) => s.sites[k].tier !== "city").map(name);
    out.push(`There isn't enough grain. ${[c.length ? `${list(c)} will make half ${c.length > 1 ? "their" : "its"} Culture` : "", m.length ? `Unity will stop growing in ${list(m)}` : ""].filter(Boolean).join(", and ")}.`);
  }
  if (L.unfedArmies.length) out.push(`The ${list(L.unfedArmies.map((id) => s.armies.find((a) => a.id === id)!.name))} will go hungry and lose a fifth of its strength.`);
  if (L.unpaidTrouble.length) out.push(`No stores to settle the trouble at ${list(L.unpaidTrouble.map(name))}, so output there falls further.`);
  return [...out, ...slipping(s, me), ...snub(s, me)];
}
/** The red band: what goes wrong this turn, and places in danger. */
export const band = (s: GameState, me: number): string[] => [...warnings(s, me).filter((w) => !w.startsWith("An envoy")), ...alarms(s, me), ...invaders(s, me)];
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// ---------- nothing selected ----------
export function overview(s: GameState, me: number, news: { text: string; hex?: HexKey }[]): string {
  const waiting = R.ledger(s, me).waiting, mine = R.sitesOf(s, me), todo: { text: string; hex?: HexKey; rank: number }[] = [];
  for (const x of mine) {
    if (x.terms) todo.push({ hex: x.key, rank: -3, text: `<b>${x.name}</b> has been offered terms.` });
    else if (R.besiegers(s, x.key).length) todo.push({ hex: x.key, rank: -2, text: `<b>${x.name}</b> is under siege.` });
    if (x.held) todo.push({ hex: x.key, rank: 1, text: `<b>${x.name}</b> needs an army inside for ${turns(x.held.left)} more.` });
    const fouled = Object.keys(s.sites).filter((k) => s.sites[k].owner === me && R.pollutionSources(s, k).some((q) => q.from === x.key && q.via !== "aquifer")).length;
    if (x.trouble) todo.push({ hex: x.key, rank: 0, text: `<b>${x.name}</b> has been at 100% for ${turns(x.trouble)}. It costs ${tip(`${n1(F.troubleCost(x.trouble, R.biteOf(s, x)))} ${x.tier === "settlement" ? "materials" : "grain"}`, troubleKey(s, x))} a turn, and rising.` });
    else if (fouled) todo.push({ hex: x.key, rank: 1, text: `<b>${x.name}</b> is fouling ${fouled} of your other sites.` });
    else if (x.tier === "community" && x.bar >= C.advance.minimumBar) todo.push({ hex: x.key, rank: 3, text: `<b>${x.name}</b> could become a City.` });
    if (!whyNot(s, me, { type: "raise", site: x.key }) && x.tier === "community") todo.push({ hex: x.key, rank: 4, text: `<b>${x.name}</b> can raise an army.` });
    if (x.plot?.ending && x.bar >= 100) todo.push({ hex: x.key, rank: -2, text: `<b>${x.name}</b> will advance by itself in ${turns(x.plot.wait + 1)}, with a scar.` });
    if (x.card) todo.push({ hex: x.key, rank: -1, text: `<b>${x.name}</b> wants an answer: ${cardTitle(x).toLowerCase()}.` });
    const stuck = waiting.find((w) => w.hex === x.key), coming = foreseen(s, x);
    if (stuck) todo.push({ hex: x.key, rank: 2, text: `Work in <b>${x.name}</b> is waiting for ${plan(stuck.id).good}.` });
    if (coming && x.bar >= 80 && !x.trouble) todo.push({ hex: x.key, rank: 3, text: `An oracle sees what is coming to <b>${x.name}</b>: ${coming}.` });
    if (slotsUsed(x) < slotsOpen(x) && !x.wreck && offerOf(s, x).length > slotsUsed(x)) todo.push({ hex: x.key, rank: 5, text: `<b>${x.name}</b> has room for a building.` });
  }
  for (const a of R.armiesOf(s, me)) if (a.siege) { const x = s.sites[a.siege], f = R.siegeForecast(s, R.besiegers(s, a.siege), x); todo.push({ hex: a.siege, rank: 0, text: `Your siege of <b>${x.name}</b>: ${tip(pct(f[0]), `calc:wait:${x.key}:${R.besiegers(s, a.siege).map((y) => y.id).join("+")}:0`)} to take it today${f[1] > f[0] + 0.005 ? `, ${tip(pct(f[1]), `calc:wait:${x.key}:${R.besiegers(s, a.siege).map((y) => y.id).join("+")}:1`)} next turn` : ""}.` }); }
  for (const x of thinking(s, me)) todo.push({ hex: x.key, rank: -1, text: `A great thought is waiting in <b>${x.name}</b>.` });
  for (const id of idle(s, me)) todo.push({ rank: 2, text: `Your people know ${ideaName(id)}, and could live by it. <span class="ref" role="link" tabindex="0" data-do="ideas">Open Ideas</span>` });
  if (s.creeds && H.ownCreed(s, me) < 0) { const x = mine.find((y) => !whyNot(s, me, { type: "creed", site: y.key })); if (x) todo.push({ hex: x.key, rank: 2, text: `<b>${x.name}</b> could found a creed.` }); }
  for (const x of mine) for (const h of s.creeds ? H.preaching(s, x) : []) if (s.creeds![h.creed].by !== me && (x.belief?.[h.creed] ?? 0) >= 60) todo.push({ hex: x.key, rank: 3, text: `${esc(s.creeds![h.creed].name[0].toUpperCase() + s.creeds![h.creed].name.slice(1))} is close to winning over <b>${x.name}</b>.` });
  const soon = ahead(s, me);
  todo.sort((a, b) => a.rank - b.rank);
  const item = (t: { text: string; hex?: HexKey }) => `<li${t.hex ? ` data-hex-of="${t.hex}"` : ""}>${t.text}</li>`;
  const order = [...mine].sort((a, b) => ["city", "community", "settlement"].indexOf(a.tier) - ["city", "community", "settlement"].indexOf(b.tier) || b.bar - a.bar);
  return `${news.length ? `<section><h2>Last turn</h2><ul class="news">${news.slice(-9).map(item).join("")}</ul></section>` : s.turn > 1 ? "" : `<section><h2>You lead the ${esc(s.players[me].name)}</h2>${s.players[me].people ? peopleText(s.players[me].people!) : ""}<p>Select one of your three Settlements on the map. Its panel compares advancing it now with waiting five turns, which is the decision the whole game turns on.</p><p>Spend materials on new sites early. Each one you own makes the next dearer.</p></section>`}
  ${soon.length ? `<section><h2>If nothing changes</h2><ul class="news">${soon.map((x) => `<li>${x.long}</li>`).join("")}</ul></section>` : ""}
  ${todo.length ? `<section><h2>Worth a look</h2><ul class="news">${todo.slice(0, 7).map(item).join("")}</ul></section>` : ""}
  <section><h2>Your sites</h2><div class="sites">${order.map((x) => `<button data-do="select" data-arg="${x.key}" data-tip="site:${x.key}"><span>${x.name}</span><small>${TYPE[x.type]} ${TIER[x.tier]}</small>${miniBar(x)}<b>${n1(x.bar)}</b></button>`).join("")}</div></section>`;
}
const miniBar = (x: Site) => `<i class="track"><i class="${x.tier}" style="width:${Math.min(100, x.bar)}%"></i></i>`;

/** The market for one good: today's price, and a few amounts to sell or buy. */
function market(s: GameState, me: number, g: R.Traded): string {
  const have = s.players[me].goods[g], gold = s.players[me].goods.gold, level = F.priceLevel(R.glut(s, g)), at = C.trade.surplusPerGold / level;
  const mood = level > 1.05 ? "Scarce, so the price is up." : level < 0.95 ? "The market is flooded, so the price is down." : "The price is normal.";
  const go = (type: "sell" | "buy", n: number, label: string) => { const a = { type, good: g, amount: n } as const; return `<button data-do="act" data-arg="${esc(JSON.stringify(a))}" data-tip="calc:${type}:${g}:${n}"${whyNot(s, me, a) ? " disabled" : ""}>${label} for ${n1(type === "sell" ? R.saleGold(s, g, n, me) : R.buyGold(s, g, n, me))}</button>`; };
  const sells = [...new Set([30, 100, have].filter((n) => n <= have && n >= C.trade.lot))], buys = [10, 30, 100].filter((n) => R.buyGold(s, g, n, me) <= gold);
  return `<h3>Market</h3><p>${mood} You get 1 gold for every ${tip(n1(at), `calc:price:${g}`)} you sell, and ${tip(n1(at / R.markup(s, me)), `calc:price:${g}`)} for every gold you spend.</p>
    ${sells.length ? `<div class="btns">${sells.map((n) => go("sell", n, n === have ? `Sell all ${n1(n)}` : `Sell ${n}`)).join("")}</div>` : ""}${buys.length ? `<div class="btns buy">${buys.map((n) => go("buy", n, `Buy ${n}`)).join("")}</div>` : ""}`;
}

export function ledgerPanel(s: GameState, me: number): string {
  const L = R.ledger(s, me), p = s.players[me];
  const sect = GOODS.map((g) => {
    const lines = (xs: R.Line[], sign: 1 | -1) => xs.filter((l) => l.good === g).map((l) => { const k = lineKey(s, l, sign), v = signed(sign * l.amount, n1); return row(esc(l.label), k ? tip(v, k) : v); }).join("");
    const sell = g === "gold" ? "" : market(s, me, g), soon = ahead(s, me).find((x) => x.good === g);
    return `<section><h2>${icon(g)} ${GOOD[g]}</h2>${row("In store", n1(p.goods[g]))}${lines(L.income, 1)}${lines(L.expenses, -1)}${row("After this turn", n1(L.after[g]), "sum")}${soon ? `<p class="soon">${soon.long}</p>` : ""}${sell}</section>`;
  }).join("");
  return `<header><h1>Next turn's ledger</h1><button class="quiet" data-do="close">Close</button></header>${sect}`;
}

// ---------- a hex ----------
export function hexPanel(s: GameState, me: number, k: HexKey, army: Army | null, charts: Charts): string {
  const x = s.sites[k], h = s.map.hexes[k];
  const here = R.armyAt(s, k), shown = army ?? here ?? null;
  const armyPart = shown ? armyCard(s, me, shown, army !== null) : "";
  if (x) return `${army ? armyPart : ""}${sitePanel(s, me, x, charts)}${army ? "" : armyPart}`;
  if (h.spot && !R.hidden(s, me, k)) {
    const t = h.spot.type, cost = R.foundingCost(s, me, k), g = C.siteTypes[t].good, sources = R.pollutionSources(s, k).filter((q) => q.via !== "aquifer"), cut = R.pollutionCut(s, k), seep = R.seepInto(s, k);
    return `${armyPart}<header>${thumb(works[t])}<div><h1>${h.spot.poor ? "Dry well" : `Unclaimed ${TYPE[t]}`}</h1><p>${icon(g)} ${GOOD[g]}</p></div><button class="quiet" data-do="close">Close</button></header>
      ${landCard(h.spot)}<section><p>${h.spot.poor && t === "oasis" ? "It shares water with nobody. You see it now because you have nothing better in reach." : TYPE_RULE[t]}</p>${sources.length ? `<p class="bad">Already fouled by ${list(sources.map((q) => s.sites[q.from].name))}: output cut ${tip(pct(cut), `calc:dirt:${k}`)}.</p>` : ""}${seep > 0.05 ? `<p class="bad">Other oases here would push its Extraction up by ${tip(n1(seep), `calc:seep:${k}`)} a turn.</p>` : ""}
      ${row("Output at first", tip(`${n1(R.prospect(s, me, k, 0))} ${g} a turn`, `calc:first:${k}:0`))}${row("Output at 100", tip(n1(R.prospect(s, me, k, 100, true)), `calc:first:${k}:100:clean`))}
      <div class="btns">${doAct(s, me, `Found a Settlement for ${nt(cost)} materials`, { type: "found", site: k }, "go")}${R.plants(s, me) ? doAct(s, me, `Found a Community for ${nt(R.priceOf(s, me, { site: k, as: "community" }))} materials`, { type: "found", site: k, as: "community" }) : ""}</div>${R.plants(s, me) ? `<p class="fine">A Community founded outright has no debt and starts at ${C.peoples.antheriad.plants.unity}% Unity, but there is no Extraction to profit from. It makes a flat ${C.unity.communityOutput} ${g} a turn, before the land has its say, and eats ${C.food.community} grain. ${tip("Its price", `calc:found:${k}:community`)} is ${R.plants(s, me)} times that of a Settlement, and it can't become a City for its first ${C.peoples.antheriad.plants.settle} turns.</p>` : ""}<p class="fine">${tip("The price", `calc:found:${k}`)} rises by ${C.founding.costPerOwnedSite * (h.spot.poor ? C.hardGround.costMult : 1)} for every site you own.</p></section>`;
  }
  const dig = army ? "" : digCard(s, me, k);
  return (dig ? "" : armyPart) || `<header><h1>${h.terrain === "mountain" ? "Mountains" : h.terrain === "river" ? "The river" : "Open desert"}</h1><button class="quiet" data-do="close">Close</button></header><section><p>${h.terrain === "mountain" ? "No army can cross." : "Nothing to work here, but armies can pass."}</p></section>${dig}`;
}
const thumb = (art: string) => `<svg class="thumb" viewBox="-32 -40 64 60" aria-hidden="true">${art}</svg>`;

function bigBar(x: Site, habits: Habits): string {
  const marks = x.tier === "city" ? [] : [[C.advance.minimumBar, "advance"], ...(x.tier === "settlement" && x.type !== "oasis" ? [[F.foulsFrom(x, habits), "fouls"]] : [])] as [number, string][];
  const scale = x.tier === "city" ? Math.max(100, Math.ceil(x.bar / 50) * 50) : 100;
  return `<div class="bar"><div class="cap"><span>${BAR[x.tier]}</span><b>${barWord(x)}</b></div><div class="big"><i class="${x.tier}" style="width:${(100 * x.bar) / scale}%"></i>${marks.map(([v, t]) => `<s style="left:${v}%"><small>${t}</small></s>`).join("")}</div>
  ${x.debt > 0 ? `<div class="cap debt"><span>Inherited ${x.tier === "community" ? "Extraction" : "Unity"}</span><b>${n1(x.debt)}</b></div><div class="big thin"><i class="${x.tier === "community" ? "settlement" : "community"} hatch" style="width:${x.debt}%"></i></div>` : ""}</div>`;
}

function sitePanel(s: GameState, me: number, x: Site, charts: Charts): string {
  const own = x.owner === me, who = x.owner < -1 ? `Held by ${x.owner === -3 ? "the East" : "the West"}` : x.owner < 0 ? "Free City" : own ? "Yours" : esc(shortName(s.players[x.owner]));
  const head = `<header>${thumb(siteArt(x, mapColour(x.owner)))}<div><h1>${fullName(x).replace(x.name, `<span class="nm">${x.name}</span>`)}</h1><p>${flag(x.owner)} ${who} · ${TYPE[x.type]} ${TIER[x.tier]}</p>${landWords(x) ? `<p class="lands">${landWords(x)}</p>` : ""}</div><button class="quiet" data-do="close">Close</button></header>`;
  const facts = rightNow(s, x);
  let body = `<section>${bigBar(x, habitsOf(s, x.owner))}<ul class="facts">${facts.map((f) => `<li class="${f.bad ? "bad" : ""}">${f.text}</li>`).join("")}</ul></section>${own ? "" : landCard(x)}`;
  if (own) {
    body += siegeCard(s, me, x) + troubleCard(s, me, x) + digLine(s, me, x);
    body += obeliskCard(s, me, x);
    if (x.tier !== "city") body += advanceCard(s, me, x, charts);
    else body += cityCard(s, me, x, charts);
    body += ideaCard(s, me, x) + slotCard(s, me, x) + faithCard(s, me, x) + landCard(x) + memoryCard(s, x);
    const men = R.recruits(s, x);
    if (x.tier !== "settlement" && !R.armyHomedAt(s, x.key)) body += `<section><h2>Army</h2><p>${x.tier === "city" ? `A City army is paid in gold: ${C.army.cityPayBase} plus a fifth of Luxury, now ${tip(n1(R.cityPay(s, x)), `calc:cityarmy:${x.key}`)} a turn. ${men.bought ? `It arrives at ${pct(men.health)} health with ${n1(men.unity)} Unity, and city life won't wear that down. Leave it unpaid and it takes ${x.name} from you.` : "While it stands in a City its Unity drains away."}` : `Eats ${n1(C.army.grainUpkeep * mod("armyUpkeep", x, habitsOf(s, me)))} grain a turn. It carries the Community's Unity into battle.`}</p><div class="btns">${doAct(s, me, `${men.bought ? "Buy" : "Raise"} an army for ${nt(men.cost)} ${men.good}`, { type: "raise", site: x.key })}</div></section>`;
  } else {
    body += siegeCard(s, me, x) + `<section>${row("Defence here", `<span data-tip="calc:defence:${x.key}">${n1(R.defenceAt(s, x.key))}</span>`)}${x.tier === "city" ? row("Culture for sacking it", R.sackBan(x, me) ? "none" : `about ${tip(n1(R.outcome(x, 0, "sack", me).culture), `calc:loot:${x.key}`)}`) : ""}${x.truce?.with === me ? `<p>You sold it peace. You can't attack it for ${turns(x.truce.left)}.</p>` : ""}${x.raided ? `<p>It was raided lately, and isn't worth raiding again for ${turns(x.raided)}.</p>` : ""}<p class="fine">To attack or besiege it, select one of your armies, then this site.</p></section>${ideaCard(s, me, x)}${faithCard(s, me, x)}${memoryCard(s, x)}`;
  }
  return head + body;
}

function rightNow(s: GameState, x: Site): { text: string; bad?: boolean }[] {
  const out: { text: string; bad?: boolean }[] = [], g = C.siteTypes[x.type].good, cut = R.pollutionCut(s, x.key), src = R.pollutionSources(s, x.key), seep = R.seepInto(s, x.key);
  const habits = habitsOf(s, x.owner), next = F.stepBars(x, { seep, flood: 0, habits, lift: R.liftOf(s, x), quick: R.clearing(s, x) });
  if (x.wreck) return [{ text: `In ruins. ${tip(turns(x.wreck), `calc:ruin:${x.wreck}:${x.key}`)} of repairs left, at ${nt(R.repairCost(s, x))} materials each. It produces nothing until then.`, bad: true }];
  if (x.held) out.push({ bad: true, text: heldLine(s, x) });
  const shut = R.besiegers(s, x.key).length > 0;
  if (shut && x.tier !== "city") out.push({ bad: true, text: `Besieged. What it makes can't get out, so ${x.owner === 0 ? "you get" : "its owner gets"} none of it.` });
  if (x.truce && x.owner === 0) out.push({ text: `Peace was paid for. The ${esc(s.players[x.truce.with].name)} can't attack it for ${turns(x.truce.left)}.` });
  if (x.fief) { const a = R.armyHomedAt(s, x.key)!; out.push({ text: `Granted to the ${esc(a.name)}, who live off it. It pays ${x.owner === 0 ? "you" : "its owner"} <b data-tip="calc:output:${x.key}">nothing</b>.` }); if (x.bar < 100) out.push({ text: `Extraction grows <b data-tip="calc:growth:${x.key}">${n1(next.bar - x.bar)}</b> a turn, because they take all they can.` }); }
  else if (x.tier === "settlement") {
    out.push({ text: `Makes <b data-tip="calc:output:${x.key}">${n1(R.siteOutputNow(s, x))} ${g}</b> a turn, ${tip(`${signed((F.extractionMultiplier(x.bar) - 1) * 100)}%`, `calc:emult:${x.bar}`)} from Extraction.` });
    if (x.bar < 100) out.push({ text: `Extraction grows <b data-tip="calc:growth:${x.key}">${n1(next.bar - x.bar)}</b> a turn${seep > 0.05 ? `, ${tip(n1(seep), `calc:seep:${x.key}`)} of it seeping from other oases` : ""}.` });
  } else if (x.tier === "community") {
    out.push({ text: `Makes <b data-tip="calc:output:${x.key}">${n1(R.siteOutputNow(s, x))} ${g}</b> a turn. Unity grows <b data-tip="calc:growth:${x.key}">${n1(next.bar - x.bar)}</b>.` });
    out.push({ text: `Unity makes its army <b data-tip="calc:umult:${x.bar}">${pct(F.armyMultiplier(x.bar) - 1)}</b> stronger${x.bar < C.unity.armyUnlock ? `, but it can't raise one until ${C.unity.armyUnlock}%` : ""}.` });
    out.push({ text: `Its people eat ${tip(`${n1(R.mealOf(s, x))} grain`, `calc:meal:${x.key}`)} a turn.` });
    if (x.debt > 0) out.push({ bad: true, text: `The spoiled land is hard to live around: inherited Extraction slows Unity by <b data-tip="calc:dmult:${x.debt}:Extraction">${pct(1 - F.growthMultiplier(x.debt))}</b>. It drains ${tip(n1(x.debt - next.debt), `calc:drain:${x.debt}:${seep}:community:${x.key}`)} a turn, faster as it falls${seep > 0.05 ? ", but the aquifer keeps feeding it" : ""}.` });
    if (x.resent) out.push({ bad: true, text: `Its people resent the garrison that took them, which slows Unity by <b data-tip="calc:resent:${x.resent}">${pct(1 - F.growthMultiplier(x.resent))}</b>. It fades ${tip(n1(x.resent - (next.resent ?? 0)), `calc:resent:${x.resent}`)} a turn, faster as it falls.` });
  } else {
    out.push({ text: `Makes <b data-tip="calc:culture:${x.key}">${n1(R.cultureOf(s, x) * R.siegeShare(s, x))} Culture</b> a turn${shut ? " under siege," : ""} for <b data-tip="calc:bill:${x.key}">${n1(R.billOf(s, x))} gold</b>${x.owner < 0 ? "" : ` and <b data-tip="calc:meal:${x.key}">${n1(R.mealOf(s, x))} grain</b>`}. Luxury grows <b data-tip="calc:growth:${x.key}">${n1(next.bar - x.bar)}</b>.` });
    if (x.debt > 0) out.push({ text: `Its people are still parochial and slow to welcome strangers: inherited Unity slows Luxury by <b data-tip="calc:dmult:${x.debt}:Unity">${pct(1 - F.growthMultiplier(x.debt))}</b>. Less Culture, smaller bills. It drains ${tip(n1(x.debt - next.debt), `calc:drain:${x.debt}:0:city:${x.key}`)} a turn.` });
  }
  for (const y of x.owner < 0 ? [] : R.landYield(s, x, R.siteOutputNow(s, x))) if (y.amount > 0.05) out.push({ text: `${y.cause.kind === "land" ? (y.key.startsWith("calc:crossing") ? "Caravans bring" : "The land adds") : `${y.cause.label} ${/[^s]s$/.test(y.cause.label) ? "add" : "adds"}`} <b data-tip="${y.key}">${n1(y.amount)} ${y.good}</b> a turn.` });
  R.gives(s, x).forEach((g, i) => { if (Math.abs(g.amount) > 0.004) out.push({ text: `${g.cause.label}: <b data-tip="calc:give:${x.key}:${i}">${signed(g.amount, few)} ${g.good === "culture" ? "Culture" : g.good === "ideas" ? "Learning" : g.good}</b> a turn.` }); });
  if (x.loan?.left) out.push({ bad: true, text: `The moneylenders want <b data-tip="calc:loan:${x.key}">${n1(x.loan.each)} gold</b> a turn for ${turns(x.loan.left)} more.` });
  if (x.quiet) out.push({ text: `No trouble for ${turns(x.quiet)} more.` });
  if (x.relief) out.push({ text: `Since the crisis it costs ${pct(x.relief.off)} less, for ${turns(x.relief.left)} more.` });
  if (x.strike) out.push({ bad: true, text: `The workshops have stopped. No Culture for ${turns(x.strike)}.` });
  if (x.tier === "community" && F.kinCulture(x, habitsOf(s, x.owner)) > 0.004) out.push({ text: `Its festivals make <b data-tip="calc:kin:${x.key}">${few(F.kinCulture(x, habitsOf(s, x.owner)))} Culture</b> a turn.` });
  const hungry = x.owner === 0 ? R.ledger(s, 0).hungry.includes(x.key) : x.hungry;
  if (hungry) out.push({ bad: true, text: x.tier === "city" ? `Hungry. Without more grain it makes only <b data-tip="calc:culture:${x.key}">half its Culture</b> this turn.` : `Hungry. Without more grain its Unity doesn't grow this turn.` });
  if (x.trouble) out.push({ bad: true, text: `At 100% for ${turns(x.trouble)}. Trouble costs <b data-tip="${troubleKey(s, x)}">${n1(F.troubleCost(x.trouble, R.biteOf(s, x)))} ${x.tier === "settlement" ? "materials" : "grain"}</b> and cuts output ${tip(pct(F.troubleCut(x.trouble, x.unpaid, R.biteOf(s, x))), troubleKey(s, x))}. Worse every turn until you advance.` });
  if (cut > 0.005) out.push({ bad: true, text: `${list(src.map((q) => s.sites[q.from].name))} ${src.length > 1 ? "cut" : "cuts"} its ${x.tier === "city" ? "Culture" : "output"} by <b data-tip="calc:dirt:${x.key}">${pct(cut)}</b>.` });
  const harms = Object.keys(s.sites).filter((k) => k !== x.key && R.pollutionSources(s, k).some((q) => q.from === x.key && q.via !== "aquifer"));
  if (harms.length) out.push({ bad: true, text: `Fouling ${list(harms.map((k) => s.sites[k].name))} by ${tip(pct((R.extractionIn(x) - F.foulsFrom(x, habitsOf(s, x.owner))) * C.pollution.cutPerPoint * mod("foul", x, []) * (harms.every((k) => s.sites[k].owner === x.owner) ? R.easing(s, x) : 1)), `calc:harm:${x.key}`)}.` });
  if (x.type === "floodplain" && x.tier !== "city") { const f = R.turnsToFlood(s.turn); out.push({ text: `The river floods ${f === 0 ? `<b data-tip="calc:flood">at the end of this turn</b>` : `in <b data-tip="calc:flood">${turns(f)}</b>`}, washing away ${C.flood.strengths[0]} to ${C.flood.strengths[2]} ${x.tier === "community" ? "of the inherited Extraction" : "Extraction"}.` }); }
  return out;
}

/** The God-Kings' obelisks, for a people who raise them. */
function obeliskCard(s: GameState, me: number, x: Site): string {
  const o = x.tier === "settlement" && R.obelisk(s, x), n = x.obelisks ?? 0;
  if (!o) return "";
  if (o.culture <= 0) return `<section><h2>Obelisks</h2><p>${n} stand here. Nobody would look up at another one.</p></section>`;
  const after = Math.max(0, x.bar - o.bar);
  return `<section><h2>Raise an obelisk</h2><p>Worth ${tip(`${n1(o.culture)} Culture`, `calc:obelisk:${x.key}:culture`)} at once. It uses up ${tip(`${n1(o.bar)} Extraction`, `calc:obelisk:${x.key}:bar`)}${x.bar >= o.from ? `, so this place drops to ${n1(after)}% and output with it` : ""}.${n ? ` ${n === 1 ? "One stands" : `${n} stand`} here already.` : ""}</p><div class="btns">${doAct(s, me, `Raise it for ${nt(o.materials)} materials`, { type: "obelisk", site: x.key })}</div></section>`;
}

function advanceCard(s: GameState, me: number, x: Site, charts: Charts): string {
  const cmp = compare(s, x.key)!, { now, wait } = cmp, toCity = x.tier === "community", left = C.match.turns - s.turn + 1, g = C.siteTypes[x.type].good;
  const when = (n: number | null) => (n === null ? "not soon" : s.turn + n > C.match.turns ? "after the match" : `turn ${s.turn + n}`);
  const late = now.advanceIn > 0;
  const line = (label: string, key: string, f: (p: Path) => string, better?: (p: Path) => number) => {
    const b = better ? Math.sign(better(now) - better(wait)) : 0;
    return `<tr><th>${label}</th><td class="${b > 0 ? "win" : ""}">${tip(f(now), `calc:path:${x.key}:now:${key}`)}</td><td class="${b < 0 ? "win" : ""}">${tip(f(wait), `calc:path:${x.key}:wait:${key}`)}</td></tr>`;
  };
  const sum = (v: number[]) => v.slice(0, left).reduce((a, b) => a + b, 0), sides = (p: Path, k: Good) => p.sides.slice(0, C.forecast.outputWindow).reduce((a, b) => a + b[k], 0), W = C.forecast.outputWindow;
  const soon = (n: number | null) => -(n ?? 999);
  const rows = toCity
    ? line("Unity it inherits", "inherit", (p) => n1(p.barAtAdvance)) + line("Unity gone, Luxury at full pace", "clear", (p) => when(p.debtClear)) +
      line("Culture, next 50 turns", "culture", (p) => n1(p.culture), (p) => p.culture) + line("Gold bill, next 50 turns", "bill", (p) => n1(p.goldBill), (p) => -p.goldBill) +
      (left < C.forecast.cityWindow ? line("Culture before the match ends", `culture:${left}`, (p) => n1(sum(p.cultures)), (p) => sum(p.cultures)) + line("Gold before the match ends", `bill:${left}`, (p) => n1(sum(p.bills)), (p) => -sum(p.bills)) : "") +
      line("Grain it eats, next 50 turns", "grain", (p) => n1(p.meals.slice(0, C.forecast.cityWindow).reduce((a, b) => a + b, 0)), (p) => -p.meals.slice(0, C.forecast.cityWindow).reduce((a, b) => a + b, 0)) +
      line(`${GOOD[g]}, next ${W} turns`, "goods", (p) => n1(p.output), (p) => p.output)
    : line("Extraction it inherits", "inherit", (p) => n1(p.barAtAdvance)) + line("Debt cleared", "clear", (p) => when(p.debtClear), (p) => soon(p.debtClear)) +
      line(`First army (${C.unity.armyUnlock}% Unity)`, "army", (p) => when(p.firstArmy), (p) => soon(p.firstArmy)) + line(`Could be a City (${C.advance.minimumBar}%)`, "gate", (p) => when(p.nextGate), (p) => soon(p.nextGate)) +
      line(`${GOOD[g]}, next ${W} turns`, "goods", (p) => n1(p.output), (p) => p.output) + (wait.troubleCost ? line("Materials lost to trouble", "trouble", (p) => n1(p.troubleCost), (p) => -p.troubleCost) : "");
  const landRow = GOODS.map((k) => (sides(now, k) + sides(wait, k) > 0.5 ? line(`${k === g ? `More ${k}` : GOOD[k]} on the side, next ${W} turns`, `side:${k}`, (p) => n1(sides(p, k)), (p) => sides(p, k)) : "")).join("");
  const gap = (a: number | null, b: number | null) => (a !== null && b !== null ? b - a : null);
  let verdict: string;
  if (toCity) {
    const dc = now.culture - wait.culture, dg = now.goldBill - wait.goldBill;
    verdict = `Waiting costs <b data-tip="calc:gap:${x.key}:culture">${n1(dc)} Culture</b> over 50 turns and saves <b data-tip="calc:gap:${x.key}:bill">${n1(dg)} gold</b>. Either way its Unity starts draining once it is a City, so its army weakens at home.`;
  } else {
    const da = gap(now.firstArmy, wait.firstArmy), dout = wait.output - now.output;
    verdict = `Waiting ${dout >= 0 ? "earns" : "loses"} <b data-tip="calc:gap:${x.key}:goods">${n1(Math.abs(dout))} ${g}</b>${da !== null ? ` and delays its first army by <b data-tip="calc:gap:${x.key}:army">${turns(da)}</b>` : ""}.`;
  }
  let bill = "";
  if (toCity) {
    const spare = R.ledger(s, me).net.gold, over = now.bills.findIndex((b) => b > Math.max(0, spare) && b > 0);
    bill = `<h3>The bill you are signing, gold a turn</h3>` + chart(charts, "bill", {
      from: s.turn, unit: "gold a turn", height: 190, series: [{ name: "Now", colour: NOW, values: now.bills }, { name: "Wait 5", colour: WAIT, values: wait.bills, dash: true }],
      ...(spare > 0 ? { line: { value: spare, label: `spare today: ${n1(spare)}` } } : {}), mark: { turn: C.match.turns, label: "match ends" },
    }) + `<p class="fine">${spare <= 0 ? "You have no spare gold income today, so your stores would pay from the start." : over < 0 ? "Today's spare gold covers it for all 50 turns." : `It outgrows today's spare gold on turn ${s.turn + over}. After that it eats into your stores.`}</p>`;
  }
  const out = R.spread(s, x), moved = out.share ? `<p>Your clerks would move ${tip(`${n1(x.bar * out.share)} of its debt`, `calc:spread:${x.key}`)} to ${list(out.to.map((y) => y.name))}${out.to.some((y) => y.bar + (x.bar * out.share) / out.to.length >= 100) ? `, and <b class="bad">${list(out.to.filter((y) => y.bar + (x.bar * out.share) / out.to.length >= 100).map((y) => y.name))} would reach 100%</b>` : ""}.</p>` : "";
  return `<section class="decide"><h2>${toCity ? "Make it a City?" : "Make it a Community?"}</h2><p>${verdict}</p>${moved}
    <table><thead><tr><td></td><th>${late ? `${x.rooted && s.turn < x.rooted ? "As soon as it can" : `At ${C.advance.minimumBar}%`}, turn ${s.turn + now.advanceIn}` : "Advance now"}</th><th>${late ? "5 turns later" : "Wait 5 turns"}</th></tr></thead><tbody>${rows}${landRow}</tbody></table>${bill}${onward(s, x)}
    <div class="btns">${doAct(s, me, toCity ? "Advance to City" : "Advance to Community", { type: "advance", site: x.key }, "go")}</div>
    <p class="fine">${toCity ? `It will stop making ${g}, its people will eat more grain as it grows rich, and there is no way back.` : `Output drops to a flat ${C.unity.communityOutput} ${g}, its people eat ${C.food.community} grain a turn, and there is no way back.`}${x.buildings.length ? " Its buildings go, and leave only their gifts and scars." : ""}</p></section>`;
}

function cityCard(s: GameState, me: number, x: Site, charts: Charts): string {
  if (x.wreck) return "";
  const o = cityOutlook(s, x.key), left = Math.min(C.forecast.cityWindow, C.match.turns - s.turn + 1), bill = R.billOf(s, x), share = pct(R.defundShare(s, x));
  const sum = (v: number[]) => v.slice(0, left).reduce((a, b) => a + b, 0);
  return `<section class="decide"><h2>Its appetite</h2>${row("Next turn's bill", tip(`${n1(bill)} gold`, `calc:${x.defunded ? "defunded" : "bill"}:${x.key}`))}${row("Gold for each Culture", x.bar > 0 ? tip(n1(bill / Math.max(0.001, R.cultureOf(s, x))), `calc:rate:${x.key}`) : "-")}${row(`Next ${turns(left)}, fully paid`, tip(`${n1(sum(o.cultures))} Culture for ${n1(sum(o.bills))} gold`, `calc:outlook:${x.key}`))}
    ${left > 2 ? `<h3>Bill, gold a turn</h3>${chart(charts, "bill", { from: s.turn, unit: "gold a turn", height: 150, series: [{ name: "Bill", colour: NOW, values: o.bills.slice(0, left) }] })}` : ""}
    <p>${x.defunded ? `Defunded. You pay ${share} and get nothing, while Luxury keeps growing.` : `Defunding pays ${share} for no Culture or Learning, and Luxury keeps growing.`}</p>
    <div class="btns">${doAct(s, me, x.defunded ? "Restore funding" : "Defund city expenses", { type: "defund", site: x.key })}</div></section>`;
}

function armyCard(s: GameState, me: number, a: Army, commanding: boolean): string {
  const plot = s.sites[a.hex], grant = a.owner === me && plot?.owner === me && plot.tier === "settlement" && plot.key !== a.home && R.grantsLand(s, me) ? `<p>${plot.name} can be granted to this army. The land would feed it, and ${s.sites[a.home].name} could raise another. ${plot.name} would pay you nothing, not even from its buildings, and its Extraction would grow ${C.peoples.toghrani.grants.growth} times as fast. At 100% you would still pay for the trouble.</p><div class="btns">${doAct(s, me, `Grant ${plot.name} to this army`, { type: "grant", army: a.id, site: plot.key })}</div>` : "";
  if (a.power !== undefined) return `<section class="armycard" style="--c:${panelColour(a.owner)}"><h2>${flag(a.owner)} The ${esc(a.name)}</h2><p>Of ${a.power ? "the East" : "the West"}.</p>
    <div class="three"><div><b data-tip="calc:strength:${a.id}">${n1(R.strengthOf(s, a))}</b><small>strength</small></div><div><b>${pct(a.health)}</b><small>health</small></div><div><b>${R.movesOf(s, a)}</b><small>hexes a turn</small></div></div>
    ${invaderLine(s, me, a)}<p class="fine">To attack it, select one of your armies, then this hex.</p></section>`;
  if (a.hired !== undefined) { const own = a.owner === me; return `<section class="armycard" style="--c:${panelColour(a.owner)}"><h2>${flag(a.owner)} The ${esc(a.name)}</h2><p>Hired from ${a.hired ? "the East" : "the West"}${own ? "" : ` by the ${esc(s.players[a.owner].name)}`}.</p>
    <div class="three"><div><b data-tip="calc:strength:${a.id}">${n1(R.strengthOf(s, a))}</b><small>strength</small></div><div><b data-tip="calc:health:${a.id}">${pct(a.health)}</b><small>health</small></div><div><b data-tip="calc:unity:${a.id}">${n1(a.unity)}%</b><small>Unity</small></div></div>
    ${stateLine(s, a)}${kindLine(s, a)}<p>${own ? `It costs ${tip(`${n1(C.powers.hire.pay)} gold`, `calc:pay:${a.id}`)} a turn, and goes home if you miss a payment. ` : ""}It doesn't tire on the road, but heals only in ${s.sites[a.home].name}. It won't fight its own people.</p>
    ${own ? (commanding ? `<p class="cue">${a.moves ? "Pick a dashed hex to march, or a red one to attack or besiege." : "It has done all it can this turn."}</p><div class="btns">${button("Stop commanding", "army", "")}${button("Send it home", "act", JSON.stringify({ type: "disband", army: a.id }), null, "quiet")}</div>` : `<div class="btns">${button("Command this army", "army", String(a.id))}</div>`) : `<p class="fine">To attack it, select one of your armies, then this hex.</p>`}</section>`; }
  const own = a.owner === me, home = s.sites[a.home], pay = R.armyPay(s, a), wear = R.attrition(s, a);
  return `<section class="armycard" style="--c:${PANEL_COLOURS[a.owner]}"><h2>${flag(a.owner)} The ${esc(a.name)}</h2>
    <div class="three"><div><b data-tip="calc:strength:${a.id}">${n1(R.strengthOf(s, a))}</b><small>strength</small></div><div><b data-tip="calc:health:${a.id}">${pct(a.health)}</b><small>health</small></div><div><b data-tip="calc:unity:${a.id}">${n1(a.unity)}%</b><small>Unity</small></div></div>
    ${stateLine(s, a)}${kindLine(s, a)}${blessLine(s, me, a)}<p>From ${home.name}. ${a.granted !== undefined ? "It holds that land and lives off it. " : ""}${own && pay.amount > 0 ? `Costs ${tip(`${n1(pay.amount)} ${pay.good}`, `calc:pay:${a.id}`)} a turn. ` : ""}${s.sites[a.hex]?.owner === a.owner ? (s.sites[a.hex].tier === "city" ? "City life is draining its Unity." : a.hex === a.home ? `At home, it heals ${pct(R.healing(s, a))} a turn and recovers its Unity.` : "Sheltered here, so it isn't wearing down.") : a.blessed ? "Far from home, but blessed, so it isn't wearing down." : wear > 0.005 ? `This far from home it loses ${tip(pct(wear), `calc:wear:${a.id}`)} health a turn.` : "United enough to stay out with hardly any losses."}</p>${own && a.hex !== a.home && a.unity < C.unity.armyUnlock ? `<p class="cue">Its work is done and the men want to go home. They will hold their ground here, but health and Unity return only in ${home.name}.</p>` : ""}
    ${grant}${own ? (commanding ? `<p class="cue">${a.moves ? "Pick a dashed hex to march, or a red one to attack or besiege." : "It has done all it can this turn."}</p><div class="btns">${button("Stop commanding", "army", "")}${button("Disband", "act", JSON.stringify({ type: "disband", army: a.id }), null, "quiet")}</div>` : `<div class="btns">${button("Command this army", "army", String(a.id))}</div>`) : `<p class="fine">To attack it, select one of your armies, then this hex.</p>`}</section>`;
}

export const warnDialog = (w: string[], crisis = false) => `<h1>Before you end the turn</h1><ul class="warnlist">${w.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>${w.some((t) => !/^(No army|An envoy)/.test(t)) ? "<p>Trading at the market, in the ledger, may cover it.</p>" : ""}<div class="btns">${w.some((t) => t.startsWith("An envoy")) ? button("Make an offer", "powers", "", null, "go") : ""}${w.some((t) => !t.startsWith("An envoy")) ? button("Open the ledger", "ledger", "", null, w.some((t) => t.startsWith("An envoy")) ? "" : "go") : ""}${crisis ? button("Ways out", "crisis") : ""}${button("End turn anyway", "endNow")}</div>`;

// ---------- start, help, end ----------
export interface Choices { me: PeopleId; rivals: { temper: Personality; people: PeopleId | "" }[]; seed: string; /** Rivals: one or two chosen by hand, or three, five or seven left to chance. Missing means the ones listed. */ many?: number }
export const SIZES: [number, string][] = [[1, "One rival"], [2, "Two rivals"], [3, "Three rivals, large map"], [5, "Five rivals, huge map"], [7, "Seven rivals, huge map"]];
const TEMPERS: Personality[] = ["builder", "raider", "balanced"];
/** Everybody you will face. In large matches the map number decides who they are. */
export const rivalsOf = (c: Choices): Choices["rivals"] => ((c.many ?? 1) < 3 ? c.rivals.slice(0, c.many ?? 2) : Array.from({ length: c.many! }, (_, i) => ({ temper: TEMPERS[((Number(c.seed) || 1) + i) % 3], people: "" as const })));
/** Who everyone plays. Peoples left to chance follow from the map number, so a number always gives the same match. */
export function seats(c: Choices): PeopleId[] {
  const rivals = rivalsOf(c), out: PeopleId[] = [c.me], free = () => PEOPLE_IDS.filter((p) => !out.includes(p) && !rivals.some((r) => r.people === p));
  for (const [i, r] of rivals.entries()) out.push(r.people || free()[((Number(c.seed) || 1) * 7 + i * 3) % free().length]);
  return out;
}
export function startScreen(c: Choices, saved: boolean, learnt: number): string {
  const rival = (i: 0 | 1) => {
    const r = c.rivals[i] ?? { temper: "raider", people: "" }, word = i ? "Second" : "First";
    return `<label for="r${i + 1}" class="by-hand r${i + 1}">${word} rival<select id="r${i + 1}">${(Object.keys(PERSONALITY) as Personality[]).map((k) => `<option value="${k}"${k === r?.temper ? " selected" : ""}>${PERSONALITY[k].name}</option>`).join("")}</select></label><label for="q${i + 1}" class="by-hand r${i + 1}">Its people<select id="q${i + 1}"><option value="">By chance</option>${PEOPLE_IDS.map((p) => `<option value="${p}"${p === r?.people ? " selected" : ""}>${C.peoples[p].name}</option>`).join("")}</select></label>`;
  };
  const seedBox = `<label for="seed">Map number<input id="seed" inputmode="numeric" maxlength="9" value="${esc(c.seed)}"></label>`;
  return `<main class="start">${poster()}<div class="intro"><h1>Glory Under the Sun</h1><p class="lead">Every City was once a mine. Found settlements, work them until they become a people, and crown them before the debt comes due.</p>
    <div class="form"><fieldset class="folks"><legend>Your people</legend>${PEOPLE_IDS.map((p) => `<label class="folk" for="p-${p}"><input type="radio" name="me" id="p-${p}" value="${p}"${p === c.me ? " checked" : ""}>${peopleFlag(p)}<span><b>${C.peoples[p].name}</b><small>${PEOPLE[p].who}</small></span></label>`).join("")}</fieldset>
    <div id="mine" aria-live="polite">${mineText(c)}</div><label for="size">Rivals<select id="size">${SIZES.map(([n, t]) => `<option value="${n}"${n === c.many ? " selected" : ""}>${t}</option>`).join("")}</select></label>${seedBox}${rival(0)}${rival(1)}</div>
    <p class="fine" id="who">${rivalText(c)}</p>
    <div class="btns">${saved ? button("Continue your match", "resume", "", null, "go") : ""}${saved || learnt ? "" : button("Learn to play", "lessons", "", null, "go")}${button("Start a new match", "start", "", null, !saved && learnt ? "go" : "")}${saved || learnt ? button("Learn to play", "lessons") : ""}${button("Rules in brief", "help", "", null, "quiet")}</div></div></main>`;
}
export const mineText = (c: Choices) => `${peopleText(c.me)}<p class="why">${PEOPLE[c.me].why}</p>`;
export const rivalText = (c: Choices) => (c.many ?? 1) > 2 ? `Your rivals and their peoples follow from the map number. Two powers live beyond a map this size, one in the west and one in the east. They send envoys, take gifts, remember who gave what, and on turn ${C.powers.lands} they invade.` : [...new Set(rivalsOf(c).map((r) => r.temper))].map((r) => `<b>${PERSONALITY[r].name}.</b> ${PERSONALITY[r].text}`).join(" ");

const poster = () => {
  const rays = Array.from({ length: 24 }, (_, i) => `<path d="M0 0L${2000 * Math.cos((i * Math.PI) / 12)} ${2000 * Math.sin((i * Math.PI) / 12)}L${2000 * Math.cos(((i + 0.5) * Math.PI) / 12)} ${2000 * Math.sin(((i + 0.5) * Math.PI) / 12)}z"/>`).join("");
  const c = (tier: Site["tier"], x: number, y: number, k: number, type: Site["type"]) => `<g transform="translate(${x} ${y}) scale(${k})">${siteArt({ tier, type, lastPay: "full", defunded: false, wreck: 0 } as Site, "#08827a")}</g>`;
  return `<svg class="poster" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="1200" height="800" fill="#f2a541"/><g transform="translate(860 330)" fill="#f7bb5a">${rays}</g><circle cx="860" cy="330" r="150" fill="#fff0c4"/>
    <path d="M0 520Q200 430 420 500T860 480T1200 450V800H0z" fill="#d9813f"/><path d="M0 600Q260 510 560 580T1200 530V800H0z" fill="#b9582f"/>
    ${c("city", 860, 520, 5.4, "oasis")}<path d="M0 690Q300 590 640 640T1200 600V800H0z" fill="#7c2f3a"/>${c("community", 1050, 640, 2.7, "mine")}${c("settlement", 660, 660, 2.3, "oasis")}<path d="M0 760Q340 670 700 715T1200 690V800H0z" fill="#2c0f2b"/></svg>`;
};

export const help = () => `<h1>Rules in brief</h1><p>Have the most Culture after ${C.match.turns} turns. Only Cities make Culture, and every City starts as a Settlement.</p>
  <div class="life">${([["settlement", "Settlement", `Makes goods. <b>Extraction</b> climbs on its own and output climbs faster and faster with it. Above ${C.pollution.threshold} it fouls the neighbours, and at 100 trouble starts and keeps growing. Stories unfold there, which you can settle with gold or put off, until the place advances by itself.`], ["community", "Community", "Raises an army. <b>Unity</b> makes that army strong and tireless. The land you spoiled is hard to live around, so inherited Extraction holds Unity back until it drains."], ["city", "City", "Turns gold into Culture. <b>Luxury</b> never stops growing, and the bill grows faster than the Culture. Parochial loyalty resists the open life of a City, so inherited Unity holds Luxury back for a while."]] as const).map(([t, n, d]) => `<div>${thumb(siteArt({ tier: t, type: "mine", lastPay: "full", defunded: false, wreck: 0 } as Site, mapColour(0)))}<h3>${n}</h3><p>${d}</p></div>`).join("")}</div>
  <h3>Reading the map</h3><ul><li>The ring around a site is its bar. The pale notch marks ${C.advance.minimumBar}%, where it may advance. The dashed inner ring is inherited debt.</li><li>Dark stains mean a neighbour's Extraction is cutting that site. Smoke marks the culprit.</li><li>A red triangle is trouble at 100%. A struck-through coin is an unpaid City.</li><li>Pale blue ground joins oases on one aquifer.</li><li>A small round mark is what is special about the land. It gives one thing while the place is young and another once it is a City, and it stays for life. Every mine has a vein of something.</li></ul>
  <h3>Goods</h3><ul><li><b>Grain</b> feeds Communities, Cities and armies. A City eats more as its Luxury grows. When grain runs out, Unity stops growing and Cities make half their Culture. Above ${C.food.storeLimit} in store it slowly spoils.</li><li> <b>Materials</b> found sites, build and repair. <b>Gold</b> pays for Cities and their armies.</li><li>A <b>canal</b> can be dug on from its end, for gold and materials. Each hex opens land for one more Settlement.</li><li>When gold can't cover your Cities, the treasury is in <b>crisis</b>. There are desperate ways out, each once in a match.</li><li>Everyone shares one market. Each sale lowers the price and each purchase raises it, and it recovers over a few turns. So trade a little at a time. Tap a store at the top for the ledger and the market.</li><li><b>Buildings</b> are paid for a little each turn. When a site advances they are gone, but each leaves a <b>gift</b> or a <b>scar</b> that stays for life, stronger the fuller the bar was. A site's panel shows what it could build next, before you advance it.</li><li>The top bar shows the turn when gold or grain will run short if nothing changes.</li></ul>
  <h3>The two powers, on maps for four or more</h3><ul><li>An envoy comes every ${C.powers.visits.every} turns until turn ${C.powers.visits.last}, from the West and the East in turn. Everyone offers gold in secret, and nobody gets it back. The highest bid wins a prize, the best half gain reputation, and the lowest lose some.</li><li>Each power keeps an open list of whom it dislikes: a poor reputation counts most, then showing off your Luxury, then living close by.</li><li>On turn ${C.powers.lands} both land. If one or two peoples are clearly the most hated, the armies come for their Cities. Otherwise they split up and raid everybody near them. They go home after turn ${C.powers.ends}, but garrisons stay in the Cities the West has taken until somebody drives them out.</li></ul>
  <h3>Ideas and Faith</h3><ul><li>A Settlement at ${C.customs.thinkAt.extraction}% Extraction, a Community at ${C.customs.thinkAt.unity}% Unity or a City at ${C.customs.thinkAt.luxury} Luxury can have one <b>great thought</b> in its life. Each people has one for each bar, and an Idea that only they can think of. Each Idea can be thought of only once in the world, or once in each half of a large map.</li><li>Your people live by one Idea for each bar. Open places learn what their neighbours live by, so Ideas travel to you and to your rivals. The birthplace of an Idea that others take up makes a little Culture for ever.</li><li>Take a place and you learn what it knows. Sack it and that is forgotten, perhaps by everyone.</li><li>Cities make <b>Learning</b>, which pays for changing your mind and for teaching an Idea to a second place, so that it isn't lost.</li><li>Communities make <b>Faith</b>. It can heal the land, bless an army, call a pilgrimage or found a <b>creed</b>, which then spreads by itself, and binds armies together until Luxury wears it away.</li></ul>
  <h3>War</h3><ul><li>An army is the people of one Community, not a professional force. After a conquest they want to go home, and only there do they recover. What they are like depends on where they live: miners dig, farmers come in crowds, desert people don't tire.</li><li>Select an army's shield, then a dashed hex to march or a red one to attack. You always see the odds first. A beaten army isn't lost: it goes home, badly hurt.</li><li><b>Raid</b> to grab goods and leave. <b>Occupy</b> to keep the place, as long as an army stays in it for ${turns(C.war.holdTurns)}. <b>Sack</b> a City for a lump of Culture and leave ruins.</li><li>When the walls are too strong, <b>besiege</b> the place. Its stores run down and its defence with them, but waiting wears away your army's Unity. The bars show the chance to win after each turn.</li><li>Armies standing beside a fight join in, yours and theirs. They are stronger together, but they quarrel.</li><li>If your own City is besieged, attack the armies outside it, or pay them to go.</li></ul><h3>Finding things out</h3><ul><li>Point at any underlined word or number for a tooltip. Words inside it have tooltips too. Click a word to keep its tooltip open.</li><li>Click the name of any site, army or people to go to it on the map.</li></ul><p class="fine">Keys: E ends the turn, Esc lets go, L opens the ledger, I Ideas and F Faith.</p><div class="btns">${button("Got it", "closeDialog", "", null, "go")}</div>`;

export const menu = (s: GameState) => `<h1>Menu</h1><p>Map number ${s.seed}. The match is saved in this browser after every turn.</p><div class="btns">${button("Back to the match", "closeDialog", "", null, "go")}${button("Rules in brief", "help")}${button("Leave for the start screen", "leave", "", null, "quiet")}</div>`;

export const tutorialMenu = (lesson: string) => `<h1>Tutorial</h1><p>This is practice. Your saved match isn't touched.</p><div class="btns">${button("Back to the lesson", "closeDialog", "", null, "go")}${button("Restart this lesson", "lesson", lesson)}${button("All lessons", "lessons")}${button("Rules in brief", "help")}${button("Leave for the start screen", "leave", "", null, "quiet")}</div>`;

/** The result of a large match, one line for each people. */
const standings = (s: GameState, me: number) => `<table><thead><tr><td></td><th>Culture</th><th>Cities</th><th>Sacked</th><th>Bids won</th></tr></thead><tbody>${[...s.players].sort((a, b) => b.culture - a.culture).map((q, i) => `<tr><th>${i + 1}. ${flag(q.id)} ${q.id === me ? "You" : esc(shortName(q))}</th><td>${tip(n1(q.culture), `calc:total:${q.id}`)}</td><td>${R.sitesOf(s, q.id).filter((x) => x.tier === "city").length}</td><td>${s.stats.conquests.filter((a) => a.owner === q.id && a.kind === "sack").length}</td><td>${s.powers?.visits.filter((v) => v.winner === q.id).length ?? 0}</td></tr>`).join("")}</tbody></table>`;

export function endDialog(s: GameState, me: number, charts: Charts): string {
  const w = s.winner, p = s.players[me], margin = [...s.players].sort((a, b) => b.culture - a.culture);
  const st = s.stats, cnt = (f: (i: number) => number, as = n0) => s.players.map((q) => `<td>${as(f(q.id))}</td>`).join("");
  return `<h1>${w === me ? "Your glory outlasts them" : !p.alive ? "Your people are scattered" : `The ${esc(s.players[w!].name)} take the age`}</h1>
    <p>${w === me ? `You finish with ${n1(p.culture)} Culture${margin[1] && margin[1].id !== me ? `, ${n1(p.culture - margin[1].culture)} ahead of the ${esc(margin[1].name)}` : ""}.` : `You finish with ${n1(p.culture)} Culture to their ${n1(s.players[w!].culture)}.`}</p>
    ${s.history.length > 1 ? `<h3>Culture by turn</h3>${chart(charts, "end", { from: 1, unit: "Culture", height: 220, series: (s.players.length > 3 ? margin.filter((q, i) => i < 3 || q.id === me) : s.players).map((q) => ({ name: q.id === me ? "You" : shortName(q), colour: PANEL_COLOURS[q.id], values: s.history.map((h) => h.culture[q.id]) })) })}` : ""}
    ${s.players.length > 3 ? standings(s, me) : `<table><thead><tr><td></td>${s.players.map((q) => `<th>${q.id === me ? "You" : esc(shortName(q))}</th>`).join("")}</tr></thead><tbody>
    <tr><th>Culture</th>${cnt((i) => s.players[i].culture, n1)}</tr><tr><th>of it, from conquest</th>${cnt((i) => s.players[i].cultureFromConquest, n1)}</tr>${s.players.some((q) => q.small) ? `<tr><th>of it, from songs, Communities, buildings and gifts</th>${cnt((i) => { const m = s.players[i].small; return m ? m.songs + m.kin + m.works : 0; }, n1)}</tr>` : ""}<tr><th>Ideas first thought of</th>${cnt((i) => s.invented?.filter((v) => v.by === i).length ?? 0)}</tr>${s.creeds?.length ? `<tr><th>Places won by their creed</th>${cnt((i) => s.creeds!.find((c) => c.by === i)?.won.length ?? 0)}</tr>` : ""}<tr><th>Ideas they lived by</th>${s.players.map((q) => `<td>${held(s, q.id).map(ideaName).join("<br>") || "none"}</td>`).join("")}</tr><tr><th>Cities founded</th>${cnt((i) => st.advances.filter((a) => a.owner === i && a.to === "city").length)}</tr>
    <tr><th>Cities sacked</th>${cnt((i) => st.conquests.filter((a) => a.owner === i && a.kind === "sack").length)}</tr><tr><th>Turns a City went short</th>${cnt((i) => st.forcedTurns[i] + st.unpaidTurns[i])}</tr><tr><th>Cities lost to secession</th>${cnt((i) => st.secessions.filter((a) => a.owner === i).length)}</tr></tbody></table>`}
    ${(() => { const best = R.sitesOf(s, w ?? me).filter((x) => x.tier === "city").sort((a, b) => b.bar - a.bar)[0]; return best ? `<h3>The chronicle of ${fullName(best)}</h3>${chronicleList(s, best)}` : ""; })()}
    <div class="btns">${button("New match", "leave", "", null, "go")}${button("Look at the map", "closeDialog")}</div>`;
}
