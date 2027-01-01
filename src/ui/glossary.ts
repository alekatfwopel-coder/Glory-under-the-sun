import { CONFIG as C } from "../config.ts";
import * as F from "../engine/formulas.ts";
import * as R from "../engine/rules.ts";
import type { Army, BuildingId, GameState, Site } from "../engine/types.ts";
import { BAR, barWord, BUILDING, esc, n0, n1, pct, PERSONALITY, TIER, turns, TYPE, TYPE_RULE } from "./text.ts";
import { num, troubleKey, working } from "./working.ts";
import { CUSTOMS, barOf, held } from "../engine/customs.ts";
import { ROUGH, TRAITS, landWords, traitName, traitTip } from "./land.ts";
import { CUSTOM, customName } from "./customs.ts";

/**
 * Every tooltip in the game. A tooltip's own words are linked in turn, which is what makes them nest.
 * Keys look like term:unity, site:4,1, army:3, people:1, spot:3,2 or calc:output:4,1.
 */
export interface Tip { title: string; body: string }

interface Term { words: string; title: string; body: () => string }
const T = C.threshold, last = C.flood.strengths.length - 1;
export const TERMS: Record<string, Term> = {
  settlement: { words: "[Ss]ettlements?", title: "Settlement", body: () => "The first tier, and the only one you can found. It makes goods, more and more as Extraction climbs. Advance it and it becomes a Community." },
  community: { words: "Communit(?:y|ies)", title: "Community", body: () => `The second tier. It makes a flat ${C.unity.communityOutput} goods a turn, eats ${C.food.community} grain and can field one army. Its bar is Unity. Advance it and it becomes a City.` },
  city: { words: "Cit(?:y|ies)", title: "City", body: () => "The last tier, and the only source of Culture. It makes no goods. Its bar is Luxury, and the gold and grain it demands never stop rising." },
  extraction: { words: "Extraction", title: "Extraction", body: () => `A Settlement's bar: how hard the land is worked. It climbs ${C.extraction.growth} a turn by itself, and output climbs faster and faster with it. Above ${C.pollution.threshold} it causes pollution. At 100 trouble starts. Whatever has built up when you advance is inherited as debt.` },
  unity: { words: "Unity", title: "Unity", body: () => `A Community's bar: how strongly its people hold together, and how wary they are of outsiders. It grows ${C.unity.growth} a turn when there is no debt. At ${C.unity.armyUnlock}% an army can form. More Unity means more strength, and an army that can stay out longer. An army has Unity of its own, which it regains only at home.` },
  luxury: { words: "Luxury", title: "Luxury", body: () => `A City's bar: what its people have come to expect. It rises about ${C.luxury.growth} a turn and has no ceiling. Culture rises in step with it, but the gold bill rises faster. Only losing the City in war brings it down.` },
  culture: { words: "Culture", title: "Culture", body: () => `What wins the match: the most after ${C.match.turns} turns. Cities make it, ${n1(F.culturePerTurn(10))} a turn for every 10 Luxury. Taking somebody else's City pays a lump of it.` },
  ideas: { words: "Ideas", title: "Ideas", body: () => `What people think of when a City leaves them time to. Each City makes 1 for every ${n0(1 / C.luxury.ideasPerLuxury)} Luxury each turn. They buy customs.` },
  custom: { words: "[Cc]ustoms?", title: "Customs", body: () => `Lasting habits of a whole people, at every site they hold. You can keep three, one for each bar. They cost ${C.customs.costs.join(", then ")} Ideas, and ${C.customs.swapCost} to change one for another.` },
  grain: { words: "[Gg]rain", title: "Grain", body: () => `Comes from floodplains and canals. Everybody eats it: ${C.food.community} a turn for a Community, ${C.army.grainUpkeep} for its army, and ${C.food.cityBase} or more for a City, rising with its Luxury. Above ${C.food.storeLimit} in store, ${pct(C.food.spoilage)} of the excess spoils each turn. It can be traded at the market.` },
  materials: { words: "[Mm]aterials", title: "Materials", body: () => `Come from mines. They found Settlements, put up buildings and repair damage. They can be traded at the market.` },
  gold: { words: "[Gg]old", title: "Gold", body: () => "Comes from oases, and poorly from selling grain and materials at the market. It pays for Cities and their armies." },
  market: { words: "[Mm]arkets?", title: "The market", body: () => `Every people trades in the same one. At the normal price, 1 gold is paid for ${C.trade.surplusPerGold} grain or materials, and buying costs ${C.trade.buyMarkup} times as much. Every ${C.trade.halving} sold halves the price, whoever sells them, and every ${C.trade.halving} bought doubles it. Each turn ${pct(C.trade.recovery)} of the change wears off, so steady trade pays better than one great sale.` },
  hunger: { words: "[Hh]ung(?:er|ry)", title: "Hunger", body: () => `When grain runs out, Communities eat first, then armies, then Cities. A hungry Community's Unity stops growing, a hungry City makes ${pct(C.food.hungryCulture)} of its Culture, and a hungry army loses ${pct(C.army.unfedDamage)} of its health.` },
  debt: { words: "[Dd]ebts?|[Ii]nherited|[Ii]nherits?", title: "Inherited debt", body: () => `What made the old place work gets in the way of the new one. Extraction leaves spoiled land that is hard to live around, so Unity is slow to form. Unity leaves parochial loyalty that keeps strangers out, so a City is slow to open up and its Luxury lags. Each point slows the new bar by 1%. It drains ${n1(F.flush(100))} a turn at 100 and ${n1(F.flush(10))} at 10, so the end goes quickly.` },
  parochial: { words: "[Pp]arochial", title: "Parochial loyalty", body: () => "Trust in your own people and distrust of everyone else. It binds a Community together, and holds a City back, because a City thrives on newcomers and many peoples living side by side. It loosens with time." },
  strength: { words: "[Ss]trength", title: "Strength", body: () => `What an army brings to a fight: ${C.army.baseStrength}, times its health, times a bonus from Unity (${pct(F.armyMultiplier(50) - 1)} at 50, ${pct(F.armyMultiplier(100) - 1)} at 100), and more again if its home has Barracks.` },
  health: { words: "[Hh]ealth", title: "Health", body: () => `How whole an army is. Battles, hunger and long marches wear it down. It heals ${pct(C.army.healPerTurn)} a turn, and only at home.` },
  home: { words: "[Hh]ome(?:ward)?", title: "An army's home", body: () => `These armies are not professional soldiers. They are the people of one Community, who ride out for a purpose and then want to go home. Only there do they heal and recover their Unity, up to ${C.army.unityPerTurnAtHome} a turn. The further from home they are, the faster they lose health.` },
  garrison: { words: "[Gg]arrison(?:s|ed)?", title: "Garrison", body: () => "An army standing in a site. Its whole strength is added to the walls. If it loses, it is destroyed and the site falls. In a City, a garrison's Unity drains away." },
  walls: { words: "[Ww]alls", title: "Walls", body: () => `What a site defends itself with when nobody is there: ${C.combat.siteDefence.settlement} for a Settlement, ${C.combat.siteDefence.community} for a Community, more with its Unity, and ${C.combat.siteDefence.city} for a City.` },
  pollution: { words: "[Pp]ollut(?:ion|es)|[Ff]oul(?:s|ed|ing)?", title: "Pollution", body: () => `Every point of Extraction above ${C.pollution.threshold} cuts neighbouring sites' output by ${pct(C.pollution.cutPerPoint)}, whoever owns them. In a City it cuts Culture. Debt counts too. A canal harms only what lies downstream. Oases share an aquifer instead.` },
  trouble: { words: "[Tt]rouble|[Ff]euds?", title: "Trouble at 100%", body: () => `A full bar breaks things. Each turn costs ${T.costBase} plus ${T.costPerTurn} for every turn spent there, in materials for a Settlement or grain for a Community, and cuts output by another ${pct(T.outputCutPerTurn)}. Advancing the site ends it.` },
  flood: { words: "[Ff]loods?(?:ed|ing)?", title: "Flood", body: () => `Every ${C.flood.period} turns the river washes ${C.flood.strengths[0]} to ${C.flood.strengths[last]} Extraction off every floodplain at once. It washes away inherited Extraction as well.` },
  aquifer: { words: "[Aa]quifers?", title: "Aquifer", body: () => `Water shared by neighbouring oases, drawn as pale blue ground. Each oasis gains ${n1(C.aquifer.seepPerPoint * 100)}% of the others' Extraction every turn, whoever owns them.` },
  mine: { words: "[Mm]ines?", title: "Mine", body: () => `Makes materials. ${TYPE_RULE.mine}` },
  floodplain: { words: "[Ff]loodplains?", title: "Floodplain", body: () => `Makes grain. ${TYPE_RULE.floodplain}` },
  canal: { words: "[Cc]anals?", title: "Canal", body: () => `Makes grain. ${TYPE_RULE.canal}` },
  oasis: { words: "[Oo]as[ie]s", title: "Oasis", body: () => `Makes gold. ${TYPE_RULE.oasis}` },
  defund: { words: "[Dd]efund(?:s|ed|ing)?", title: "Defunding a City", body: () => `Pay ${pct(C.defund.payShare)} of its bill and get no Culture or Ideas. Luxury keeps growing, so the bill you return to is bigger. You can choose it, and then can't change it for ${C.defund.cooldown} turns. It also happens by itself when gold runs short.` },
  secede: { words: "[Ss]ecede[sd]?|[Ss]ecession|[Ff]ree Cit(?:y|ies)", title: "Secession", body: () => `If you can't pay even ${pct(C.defund.payShare)} of a City's bill, it has a ${pct(C.defund.secessionChance)} chance each turn to break away and become a free City. Anyone may take it. You may retake it, but not sack it.` },
  occupy: { words: "[Oo]ccup(?:y|ies|ied|ying)", title: "Occupy", body: () => `Take the site and keep it. The army spends all its Unity: it has won what it came for and now wants to go home. In a City, Luxury falls ${pct(C.conquest.occupyLuxuryLoss)} and you gain a little Culture.` },
  sack: { words: "[Ss]ack(?:s|ed|ing)?", title: "Sack", body: () => `Only for Cities. You gain ${n0(C.conquest.culturePerLuxury * C.conquest.sackPayout)} Culture for each point of its Luxury, and it lies in ruins. You don't hold it. Your army loses only ${pct(C.conquest.sackUnityLoss)} of its Unity and can go on.` },
  ruins: { words: "[Rr]uins", title: "Ruins", body: () => `A sacked City makes nothing until its owner has paid ${C.conquest.repairTurns} turns of repairs at ${C.conquest.repairCost} materials. Its Luxury then starts again from zero.` },
};
for (const [id, b] of Object.entries(BUILDING)) {
  const d = C.slots.buildings[id as BuildingId];
  TERMS[id] = { words: `[${b.name[0]}${b.name[0].toLowerCase()}]${b.name.slice(1)}`, title: b.name, body: () => `${b.text} A ${TIER[d.tier]} building, ${d.cost} ${d.good}.${d.tier === "city" ? "" : " Lost when the site advances."}` };
}

for (const id of CUSTOMS) TERMS[`custom-${id}`] = { words: customName(id).replace(/^The /, "(?:[Tt]he )?"), title: customName(id), body: () => `${CUSTOM[id].text} ${CUSTOM[id].why}</p><p>A custom for ${barOf(id)[0].toUpperCase() + barOf(id).slice(1)}.` };

for (const t of TRAITS) TERMS[`land-${t}`] = { words: `[${traitName(t)[0]}${traitName(t)[0].toLowerCase()}]${traitName(t).slice(1)}`, title: traitName(t), body: () => traitTip(t) };
TERMS.rough = { words: "[Hh]ard ground|[Dd]ry wells?", title: "Hard ground", body: () => `A poor place, for when the good land is gone. ${ROUGH} You only see it once you have no ordinary place left in reach.` };

const ME = 0;
const line = (a: string, b: string) => `<div class="row"><span>${a}</span><b>${b}</b></div>`;
const whose = (s: GameState, o: number) => (o < 0 ? "Free" : o === ME ? "Your" : `${esc(s.players[o].name)}`);

/** The site a people's name leads to: its grandest. */
export const seat = (s: GameState, p: number): Site | undefined => {
  const rank = { city: 2, community: 1, settlement: 0 };
  return R.sitesOf(s, p).sort((a, b) => rank[b.tier] - rank[a.tier] || b.bar - a.bar)[0];
};

function siteTip(s: GameState, x: Site): Tip {
  const a = R.armyAt(s, x.key), g = C.siteTypes[x.type].good;
  const makes = x.wreck ? "It lies in ruins." : x.tier === "city" ? `Makes ${num(n1(R.cultureOf(s, x)), `calc:culture:${x.key}`)} Culture a turn for ${num(n1(R.billOf(s, x)), `calc:bill:${x.key}`)} gold.` : `Makes ${num(n1(R.siteOutputNow(s, x)), `calc:output:${x.key}`)} ${g} a turn.`;
  return {
    title: x.name,
    body: `<p>${whose(s, x.owner)} ${TYPE[x.type]} ${TIER[x.tier]}. ${makes}</p>${landWords(x) ? line("The land", landWords(x)) : ""}${line(BAR[x.tier], barWord(x))}${x.debt > 0 ? line("Inherited debt", n0(x.debt)) : ""}${x.trouble ? line("Trouble at 100%", num(turns(x.trouble), troubleKey(s, x))) : ""}${line("Defence", num(n1(R.defenceAt(s, x.key)), `calc:defence:${x.key}`))}${a ? `<p>Garrisoned by the ${esc(a.name)}.</p>` : "<p>No garrison.</p>"}`,
  };
}
function armyTip(s: GameState, a: Army): Tip {
  const at = s.sites[a.hex], home = s.sites[a.home];
  return {
    title: `The ${esc(a.name)}`,
    body: `<p>${whose(s, a.owner)} army, from ${home.name}. ${a.hex === a.home ? "It is at home." : at ? `It is standing in ${at.name}.` : "It is out in the open."}</p>${line("Strength", num(n1(R.strengthOf(s, a)), `calc:strength:${a.id}`))}${line("Health", num(pct(a.health), `calc:health:${a.id}`))}${line("Unity", num(`${n0(a.unity)}%`, `calc:unity:${a.id}`))}`,
  };
}

export function lookUp(s: GameState | null, key: string): Tip | null {
  const [kind, a, ...rest] = key.split(":");
  if (kind === "term") return TERMS[a] ? { title: TERMS[a].title, body: `<p>${TERMS[a].body()}</p>` } : null;
  if (kind === "why") return { title: "Not yet", body: `<p>${esc(key.slice(4))}</p>` };
  if (!s) return null;
  if (kind === "site") return s.sites[a] ? siteTip(s, s.sites[a]) : null;
  if (kind === "army") { const y = s.armies.find((z) => z.id === Number(a)); return y ? armyTip(s, y) : null; }
  if (kind === "spot") { const p = s.map.hexes[a]?.spot; return p && !R.hidden(s, ME, a) ? { title: p.poor ? "Dry well" : `Unclaimed ${TYPE[p.type]}`, body: `<p>${p.poor ? `Hard ground. ${ROUGH}` : TYPE_RULE[p.type]}</p>${(p.traits ?? []).map((t) => `<p><b>${traitName(t)}.</b> ${traitTip(t)}</p>`).join("")}${line("To found here", num(`${R.foundingCost(s, ME, a)} materials`, `calc:found:${a}`))}` } : null; }
  if (kind === "people") {
    const p = s.players[Number(a)], mine = R.sitesOf(s, p.id), n = (t: Site["tier"]) => mine.filter((y) => y.tier === t).length, top = seat(s, p.id);
    return { title: esc(p.name), body: `<p>${p.id === ME ? "Your people." : `A rival. ${PERSONALITY[p.personality].name}: ${PERSONALITY[p.personality].text}`}${top ? ` Their greatest site is ${top.name}.` : " They hold no land."}</p>${line("Culture", num(n0(p.culture), `calc:total:${p.id}`))}${line("Settlements", String(n("settlement")))}${line("Communities", String(n("community")))}${line("Cities", String(n("city")))}${line("Armies", String(R.armiesOf(s, p.id).length))}${held(s, p.id).length ? `<p>They keep ${held(s, p.id).map(customName).join(", ")}.</p>` : ""}` };
  }
  if (kind === "calc") return working(s, a, rest);
  return null;
}

/** Every proper noun on the map today, with where it leads. */
export function names(s: GameState): Map<string, string> {
  const m = new Map<string, string>();
  for (const p of s.players) if (p.alive) m.set(p.name, `people:${p.id}`);
  for (const x of Object.values(s.sites)) m.set(x.name, `site:${x.key}`);
  for (const a of s.armies) m.set(a.name, `army:${a.id}`);
  return m;
}
