import { CONFIG as C } from "../config.ts";
import * as F from "../engine/formulas.ts";
import * as R from "../engine/rules.ts";
import type { Army, BuildingId, GameState, Good, Site } from "../engine/types.ts";
import { BAR, barWord, BUILDING, esc, GOOD, n0, n1, pct, PERSONALITY, signed, TIER, turns, TYPE, TYPE_RULE } from "./text.ts";

/**
 * Every tooltip in the game. A tooltip's own words are linked in turn, which is what makes them nest.
 * Keys look like term:unity, site:4,1, army:3, people:1, spot:3,2 or calc:output:4,1.
 */
export interface Tip { title: string; body: string }

interface Term { words: string; title: string; body: () => string }
const T = C.threshold, last = C.flood.strengths.length - 1;
export const TERMS: Record<string, Term> = {
  settlement: { words: "[Ss]ettlements?", title: "Settlement", body: () => "The first tier, and the only one you can found. It makes goods, more and more as Extraction climbs. Advance it and it becomes a Community." },
  community: { words: "Communit(?:y|ies)", title: "Community", body: () => `The second tier. It makes a flat ${C.unity.communityOutput} goods a turn and can field one army. Its bar is Unity. Advance it and it becomes a City.` },
  city: { words: "Cit(?:y|ies)", title: "City", body: () => "The last tier, and the only source of Culture. It makes no goods. Its bar is Luxury, and the gold it demands never stops rising." },
  extraction: { words: "Extraction", title: "Extraction", body: () => `A Settlement's bar: how hard the land is worked. It climbs ${C.extraction.growth} a turn by itself, and output climbs faster and faster with it. Above ${C.pollution.threshold} it causes pollution. At 100 trouble starts. Whatever has built up when you advance is inherited as debt.` },
  unity: { words: "Unity", title: "Unity", body: () => `A Community's bar: how strongly its people hold together, and how wary they are of outsiders. It grows ${C.unity.growth} a turn when there is no debt. At ${C.unity.armyUnlock}% an army can form. More Unity means more strength, and an army that can stay out longer. An army has Unity of its own, which it regains only at home.` },
  luxury: { words: "Luxury", title: "Luxury", body: () => `A City's bar: what its people have come to expect. It rises about ${C.luxury.growth} a turn and has no ceiling. Culture rises in step with it, but the gold bill rises faster. Only losing the City in war brings it down.` },
  culture: { words: "Culture", title: "Culture", body: () => `What wins the match: the most after ${C.match.turns} turns. Cities make it, ${n1(F.culturePerTurn(10))} a turn for every 10 Luxury. Taking somebody else's City pays a lump of it.` },
  ideas: { words: "Ideas", title: "Ideas", body: () => "Cities bank these alongside Culture. They are only counted in this version. Later they will buy technology." },
  grain: { words: "[Gg]rain", title: "Grain", body: () => `Comes from floodplains and canals. Raises and feeds Community armies, ${C.army.grainUpkeep} a turn each. Surplus sells at ${C.trade.surplusPerGold} for 1 gold.` },
  materials: { words: "[Mm]aterials", title: "Materials", body: () => `Come from mines. They found Settlements, put up buildings and repair damage. Surplus sells at ${C.trade.surplusPerGold} for 1 gold.` },
  gold: { words: "[Gg]old", title: "Gold", body: () => "Comes from oases, and poorly from selling surplus grain and materials. It pays for Cities and their armies." },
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
  sack: { words: "[Ss]ack(?:s|ed|ing)?", title: "Sack", body: () => `Only for Cities. All its Luxury becomes Culture for you, and it lies in ruins. You don't hold it. Your army loses only ${pct(C.conquest.sackUnityLoss)} of its Unity and can go on.` },
  ruins: { words: "[Rr]uins", title: "Ruins", body: () => `A sacked City makes nothing until its owner has paid ${C.conquest.repairTurns} turns of repairs at ${C.conquest.repairCost} materials. Its Luxury then starts again from zero.` },
};
for (const [id, b] of Object.entries(BUILDING)) {
  const d = C.slots.buildings[id as BuildingId];
  TERMS[id] = { words: `[${b.name[0]}${b.name[0].toLowerCase()}]${b.name.slice(1)}`, title: b.name, body: () => `${b.text} A ${TIER[d.tier]} building, ${d.cost} ${d.good}.${d.tier === "city" ? "" : " Lost when the site advances."}` };
}

const ME = 0;
const line = (a: string, b: string) => `<div class="row"><span>${a}</span><b>${b}</b></div>`;
const num = (text: string, key: string) => `<b data-tip="${key}">${text}</b>`;
const whose = (s: GameState, o: number) => (o < 0 ? "Free" : o === ME ? "Your" : `${esc(s.players[o].name)}`);
const times = (x: number) => `× ${x.toFixed(2)}`;

/** The site a people's name leads to: its grandest. */
export const seat = (s: GameState, p: number): Site | undefined => {
  const rank = { city: 2, community: 1, settlement: 0 };
  return R.sitesOf(s, p).sort((a, b) => rank[b.tier] - rank[a.tier] || b.bar - a.bar)[0];
};

function siteTip(s: GameState, x: Site): Tip {
  const a = R.armyAt(s, x.key), g = C.siteTypes[x.type].good;
  const makes = x.wreck ? "It lies in ruins." : x.tier === "city" ? `Makes ${num(n1(F.cityCulture(x, R.pollutionCut(s, x.key))), `calc:culture:${x.key}`)} Culture a turn for ${num(n1(F.luxuryBill(x.bar)), `calc:bill:${x.key}`)} gold.` : `Makes ${num(n1(R.siteOutputNow(s, x)), `calc:output:${x.key}`)} ${g} a turn.`;
  return {
    title: x.name,
    body: `<p>${whose(s, x.owner)} ${TYPE[x.type]} ${TIER[x.tier]}. ${makes}</p>${line(BAR[x.tier], barWord(x))}${x.debt > 0 ? line("Inherited debt", n0(x.debt)) : ""}${x.trouble ? line("Trouble at 100%", turns(x.trouble)) : ""}${line("Defence", num(n1(R.defenceAt(s, x.key)), `calc:defence:${x.key}`))}${a ? `<p>Garrisoned by the ${esc(a.name)}.</p>` : "<p>No garrison.</p>"}`,
  };
}
function armyTip(s: GameState, a: Army): Tip {
  const at = s.sites[a.hex], home = s.sites[a.home];
  return {
    title: `The ${esc(a.name)}`,
    body: `<p>${whose(s, a.owner)} army, from ${home.name}. ${a.hex === a.home ? "It is at home." : at ? `It is standing in ${at.name}.` : "It is out in the open."}</p>${line("Strength", num(n1(R.strengthOf(s, a)), `calc:strength:${a.id}`))}${line("Health", pct(a.health))}${line("Unity", `${n0(a.unity)}%`)}`,
  };
}

function calc(s: GameState, what: string, arg: string): Tip | null {
  const x = s.sites[arg], cut = x ? R.pollutionCut(s, x.key) : 0;
  const build = (f: "growthMult" | "outputMult" | "cultureMult") => (x?.buildings ?? []).map((b) => { const d = C.slots.buildings[b] as Record<string, unknown>; return f in d ? line(BUILDING[b].name, times(d[f] as number)) : ""; }).join("");
  const dirty = cut > 0.005 ? line("Pollution", times(1 - cut)) : "";
  switch (what) {
    case "output": {
      if (!x || x.tier === "city") return null;
      const tr = F.troubleCut(x.trouble, x.unpaid);
      return { title: `What ${x.name} makes`, body: (x.tier === "settlement" ? line("To start with", n1(C.extraction.baseOutput)) + line(`Extraction at ${n0(x.bar)}`, times(F.extractionMultiplier(x.bar))) : line("Any Community", n1(C.unity.communityOutput)) + build("outputMult")) + dirty + (tr ? line("Trouble", times(1 - tr)) : "") + line("A turn", `${n1(R.siteOutputNow(s, x))} ${C.siteTypes[x.type].good}`) };
    }
    case "growth": {
      if (!x) return null;
      const base = x.tier === "settlement" ? C.extraction.growth : x.tier === "community" ? C.unity.growth : C.luxury.growth, seep = x.tier === "settlement" ? R.seepInto(s, x.key) : 0, tm = C.siteTypes[x.type].extractionGrowthMult;
      return { title: `${BAR[x.tier]} growth`, body: line("To start with", n1(base)) + (x.tier === "settlement" && tm !== 1 ? line(TYPE[x.type], times(tm)) : "") + build("growthMult") + (x.tier !== "settlement" && x.debt > 0 ? line(`Debt of ${n0(x.debt)}`, times(F.growthMultiplier(x.debt))) : "") + (seep > 0.05 ? line("From the aquifer", signed(seep, n1)) : "") + line("A turn", n1(F.growthOf(x) + seep)) };
    }
    case "culture": return x && x.tier === "city" ? { title: `Culture from ${x.name}`, body: line(`Luxury of ${n1(x.bar)}`, n1(F.culturePerTurn(x.bar))) + build("cultureMult") + dirty + line("A turn, if fully paid", n1(F.cityCulture(x, cut))) } : null;
    case "bill": return x && x.tier === "city" ? { title: `The bill for ${x.name}`, body: `${line("This turn", `${n1(F.luxuryBill(x.bar))} gold`)}${line("At 10 more Luxury", `${n1(F.luxuryBill(x.bar + 10))} gold`)}<p>It grows faster than Culture does, so each point costs more as the City ages. Defunding it costs ${n1(F.luxuryBill(x.bar) * C.defund.payShare)}.</p>` } : null;
    case "defence": {
      if (!x) return null;
      const a = R.armyAt(s, x.key);
      return { title: `Defence of ${x.name}`, body: line("Walls", n1(R.siteDefence(x))) + line(a ? `Garrison, the ${esc(a.name)}` : "Garrison", a ? n1(R.strengthOf(s, a)) : "none") + line("Together", n1(R.defenceAt(s, x.key))) };
    }
    case "strength": {
      const a = s.armies.find((y) => y.id === Number(arg));
      if (!a) return null;
      const b = s.sites[a.home].buildings.includes("barracks");
      return { title: `Strength of the ${esc(a.name)}`, body: line("Any army", n1(C.army.baseStrength)) + line(`Health at ${pct(a.health)}`, times(a.health)) + line(`Unity at ${n0(a.unity)}%`, times(F.armyMultiplier(a.unity))) + (b ? line(`Barracks in ${s.sites[a.home].name}`, times(C.slots.buildings.barracks.strengthMult)) : "") + line("Now", n1(R.strengthOf(s, a))) };
    }
    case "good": {
      const g = arg as Good, L = R.ledger(s, ME), pick = (ls: R.Line[], sign: number) => ls.filter((l) => l.good === g).sort((a, b) => b.amount - a.amount).map((l) => ({ label: esc(l.label), v: sign * l.amount }));
      const all = [...pick(L.income, 1), ...pick(L.expenses, -1)], shown = all.slice(0, 8);
      return { title: `${GOOD[g]} next turn`, body: (shown.map((l) => line(l.label, signed(l.v, n1))).join("") || "<p>Nothing in or out.</p>") + (all.length > 8 ? `<p>and ${all.length - 8} more in the ledger</p>` : "") + line("In store after", n1(L.after[g])) };
    }
    case "score": {
      const L = R.ledger(s, ME), cs = R.sitesOf(s, ME).filter((y) => y.tier === "city");
      return { title: "Your Culture", body: (cs.map((y) => line(y.name, L.cityPay[y.key] === "full" ? signed(F.cityCulture(y, R.pollutionCut(s, y.key)), n1) : "0")).join("") || "<p>You have no City yet, so you make none.</p>") + line("Next turn", signed(L.culture, n1)) + line("Won by conquest so far", n0(s.players[ME].cultureFromConquest)) };
    }
    default: return null;
  }
}

export function lookUp(s: GameState | null, key: string): Tip | null {
  const [kind, a, b] = key.split(":");
  if (kind === "term") return TERMS[a] ? { title: TERMS[a].title, body: `<p>${TERMS[a].body()}</p>` } : null;
  if (kind === "why") return { title: "Not yet", body: `<p>${esc(key.slice(4))}</p>` };
  if (!s) return null;
  if (kind === "site") return s.sites[a] ? siteTip(s, s.sites[a]) : null;
  if (kind === "army") { const y = s.armies.find((z) => z.id === Number(a)); return y ? armyTip(s, y) : null; }
  if (kind === "spot") { const p = s.map.hexes[a]?.spot; return p ? { title: `Unclaimed ${TYPE[p.type]}`, body: `<p>${TYPE_RULE[p.type]}</p>${line("To found here", `${R.foundingCost(s, ME)} materials`)}` } : null; }
  if (kind === "people") {
    const p = s.players[Number(a)], mine = R.sitesOf(s, p.id), n = (t: Site["tier"]) => mine.filter((y) => y.tier === t).length, top = seat(s, p.id);
    return { title: esc(p.name), body: `<p>${p.id === ME ? "Your people." : `A rival. ${PERSONALITY[p.personality].name}: ${PERSONALITY[p.personality].text}`}${top ? ` Their greatest site is ${top.name}.` : " They hold no land."}</p>${line("Culture", n0(p.culture))}${line("Settlements", String(n("settlement")))}${line("Communities", String(n("community")))}${line("Cities", String(n("city")))}${line("Armies", String(R.armiesOf(s, p.id).length))}` };
  }
  if (kind === "calc") return calc(s, a, b);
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
