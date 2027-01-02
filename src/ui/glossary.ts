import { CONFIG as C } from "../config.ts";
import * as F from "../engine/formulas.ts";
import * as R from "../engine/rules.ts";
import type { Army, GameState, Site } from "../engine/types.ts";
import { BAR, esc, full as n0, full as n1, fullPct as pct, PERSONALITY, TIER, turns, TYPE, TYPE_RULE } from "./text.ts";
import { num, troubleKey, working } from "./working.ts";
import { IDEAS, held } from "../engine/ideas.ts";
import { buildingTip, LEGACIES, legacyName, legacyTip } from "./buildings.ts";
import { fullName, IDS, plan } from "../engine/build.ts";
import { ROUGH, TRAITS, landWords, traitName, traitTip } from "./land.ts";
import { peopleText, shortName } from "./peoples.ts";
import { ideaName, ideaTip } from "./ideas.ts";
import { CREED_TEXT, GOD_TEXT, lower, upper } from "./faith.ts";
import { GODS, keepsGod } from "../engine/effects.ts";
import { KIND, kindLine } from "./war.ts";
import { invaderLine } from "./powers.ts";
import * as PW from "../engine/powers.ts";

/**
 * Every tooltip in the game. A tooltip's own words are linked in turn, which is what makes them nest.
 * Keys look like term:unity, site:4,1, army:3, people:1, spot:3,2 or calc:output:4,1.
 */
export interface Tip { title: string; body: string }

interface Term { words: string; title: string; body: () => string }
const W = C.war, T = C.threshold, last = C.flood.strengths.length - 1;
let now: GameState | null = null;
export const TERMS: Record<string, Term> = {
  settlement: { words: "[Ss]ettlements?", title: "Settlement", body: () => "The first tier, where nearly every City starts. It makes goods, more and more as Extraction climbs. Advance it and it becomes a Community." },
  community: { words: "Communit(?:y|ies)", title: "Community", body: () => `The second tier. It makes a flat ${C.unity.communityOutput} goods a turn, eats ${C.food.community} grain and can field one army. Its bar is Unity. Advance it and it becomes a City.` },
  city: { words: "Cit(?:y|ies)", title: "City", body: () => "The last tier, and the only source of Culture. It makes no goods. Its bar is Luxury, and the gold and grain it demands never stop rising." },
  extraction: { words: "Extraction", title: "Extraction", body: () => `A Settlement's bar: how hard the land is worked. It climbs ${C.extraction.growth} a turn by itself, and output climbs faster and faster with it. Above ${C.pollution.threshold} it causes pollution. At 100 trouble starts. Whatever has built up when you advance is inherited as debt.` },
  unity: { words: "Unity", title: "Unity", body: () => `A Community's bar: how strongly its people hold together, and how wary they are of outsiders. It grows ${C.unity.growth} a turn when there is no debt. At ${C.unity.armyUnlock}% an army can form. More Unity means more strength, and an army that can stay out longer. An army has Unity of its own, which it regains only at home.` },
  luxury: { words: "Luxury", title: "Luxury", body: () => `A City's bar: what its people have come to expect. It rises about ${C.luxury.growth} a turn and has no ceiling. Culture rises in step with it, but the gold bill rises faster. Only losing the City in war brings it down.` },
  culture: { words: "Culture", title: "Culture", body: () => `What wins the match: the most after ${C.match.turns} turns. Cities make it, ${n1(F.culturePerTurn(10))} a turn for every 10 Luxury. Taking somebody else's City pays a lump of it. Proud Communities, songs, monuments and some gifts add a little.` },
  ideas: { words: "Ideas?", title: "Ideas", body: () => `Lasting habits of a whole people, at every site they hold. A people can know many, but lives by one for each bar. An Idea is thought of once in the world, in one place, and travels from there. Only Ideas people live by travel: to Communities and Cities of other peoples within ${C.customs.reach} hexes, or ${C.customs.water} along the river and its canals. A City reaches a hex farther for every ${C.customs.luxuryPerHex} Luxury, and a caravan crossing ${C.customs.crossing} farther.` },
  learning: { words: "Learning", title: "Learning", body: () => `What people gather when a City leaves them time to. Each City makes 1 for every ${n0(1 / C.luxury.ideasPerLuxury)} Luxury each turn. It costs ${C.customs.swapCost} to change one Idea your people live by for another, and ${C.customs.copyCost} to teach an Idea to a second place.` },
  thought: { words: "[Gg]reat thoughts?", title: "Great thoughts", body: () => `A place whose bar runs high can have one in its life: a Settlement at ${C.customs.thinkAt.extraction}% Extraction, a Community at ${C.customs.thinkAt.unity}% Unity or a City at ${C.customs.thinkAt.luxury} Luxury. It is about something that suits its land. A people has one for each bar, and one more that only they can have.` },
  birthplace: { words: "[Bb]irthplaces?", title: "Birthplace", body: () => `The place where an Idea was first thought of. Once another people lives by it, the birthplace makes ${C.customs.fame.first} Culture a turn for the rest of the match, and ${C.customs.fame.more} more for each further people. That belongs to whoever holds the place.` },
  openness: { words: "open to strangers|[Oo]penness", title: "Openness", body: () => "How readily a place learns from other peoples. At no Unity it is wholly open, and at 100 it hears nothing. In a City, old Unity counts instead." },
  faith: { words: "Faith", title: "Faith", body: () => `What a united people believes, and will act on. A Community with at least ${C.faith.from}% Unity makes 1 a turn for every ${n0(1 / C.faith.perUnity)} Unity. It cleanses land, blesses armies, calls pilgrimages, sends preachers and founds creeds.` },
  oldgod: { words: "[Oo]ld gods?", title: "Old gods", body: () => `Every Community prays to the god of its land until it takes up a creed. ${GOD_TEXT}` },
  creed: { words: "[Cc]reeds?", title: "Creeds", body: () => `${CREED_TEXT} It spreads by itself from believing places to their neighbours, as far as Ideas travel: ${C.faith.creed.perTurn} a turn of the 100 it needs, less if the nearest believers are less united, half as fast into another people's place, and half as fast where another creed is followed.` },
  pilgrimage: { words: "[Pp]ilgrimages?", title: "Pilgrimage", body: () => `${C.faith.pilgrimage.culture} Culture at once, for ${C.faith.pilgrimage.cost} Faith. Each one you call makes the next ${C.faith.pilgrimage.more} dearer.` },
  preacher: { words: "[Pp]reachers?", title: "Preachers", body: () => `For ${C.faith.preach.cost} Faith, your own creed reaches one place ${C.faith.preach.times} times as fast for ${C.faith.preach.turns} turns.` },
  temple: { words: "[Tt]emples?", title: "Temples", body: () => `A City that keeps its old god can spend ${C.faith.patron.temple.gold} gold a turn on its temple, for ${C.faith.patron.temple.culture} Culture. If you run short, it goes without.` },
  bless: { words: "[Bb]lessed|[Bb]lessing", title: "A blessed army", body: () => `For ${C.faith.bless.cost} Faith an army doesn't tire for ${C.faith.bless.turns} turns, however far from home.` },
  grain: { words: "[Gg]rain", title: "Grain", body: () => `Comes from floodplains and canals. Everybody eats it: ${C.food.community} a turn for a Community, ${C.army.grainUpkeep} for its army, and ${C.food.cityBase} or more for a City, rising with its Luxury. Above ${C.food.storeLimit} in store, ${pct(C.food.spoilage)} of the excess spoils each turn. It can be traded at the market.` },
  materials: { words: "[Mm]aterials", title: "Materials", body: () => `Come from mines. They found Settlements, put up buildings and repair damage. They can be traded at the market.` },
  gold: { words: "[Gg]old", title: "Gold", body: () => "Comes from oases, and poorly from selling grain and materials at the market. It pays for Cities and their armies." },
  market: { words: "[Mm]arkets?", title: "The market", body: () => `Every people trades in the same one. At the normal price, 1 gold is paid for ${C.trade.surplusPerGold} grain or materials, and buying costs ${C.trade.buyMarkup} times as much. Every ${C.trade.halving} sold halves the price, whoever sells them, and every ${C.trade.halving} bought doubles it. Each turn ${pct(C.trade.recovery)} of the change wears off, so steady trade pays better than one great sale.` },
  hunger: { words: "[Hh]ung(?:er|ry)", title: "Hunger", body: () => `When grain runs out, Communities eat first, then armies, then Cities. A hungry Community's Unity stops growing, a hungry City makes ${pct(C.food.hungryCulture)} of its Culture, and a hungry army loses ${pct(C.army.unfedDamage)} of its health.` },
  debt: { words: "[Dd]ebts?|[Ii]nherited|[Ii]nherits?", title: "Inherited debt", body: () => `What made the old place work gets in the way of the new one. Extraction leaves spoiled land that is hard to live around, so Unity is slow to form. Unity leaves parochial loyalty that keeps strangers out, so a City is slow to open up and its Luxury lags. Each point slows the new bar by 1%. It drains ${n1(F.flush(100))} a turn at 100 and ${n1(F.flush(10))} at 10, so the end goes quickly.` },
  resentment: { words: "[Rr]esent(?:ment|s)?", title: "Resentment", body: () => "What a Community holds against the Conquerors of Jundar when they take it. Unity grows slower there until it fades. The land isn't harmed, and it is gone if the place becomes a City or changes hands." },
  parochial: { words: "[Pp]arochial", title: "Parochial loyalty", body: () => "Trust in your own people and distrust of everyone else. It binds a Community together, and holds a City back, because a City thrives on newcomers and many peoples living side by side. It loosens with time." },
  strength: { words: "[Ss]trength", title: "Strength", body: () => `What an army brings to a fight: ${C.army.baseStrength}, times its health, times a bonus from Unity (${pct(F.armyMultiplier(50) - 1)} at 50, ${pct(F.armyMultiplier(100) - 1)} at 100). Buildings, memories and the land of its home can add more.` },
  health: { words: "[Hh]ealth", title: "Health", body: () => `How whole an army is. Battles, hunger and long marches wear it down, and defeat costs at least ${pct(W.beatenLoss)}. It heals ${pct(C.army.healPerTurn)} a turn, and only at home.` },
  home: { words: "[Hh]ome(?:ward)?", title: "An army's home", body: () => `These armies are not professional soldiers. They are the people of one Community, who ride out for a purpose and then want to go home. Only there do they heal and recover their Unity, up to ${C.army.unityPerTurnAtHome} a turn. The further from home they are, the faster they lose health.` },
  garrison: { words: "[Gg]arrison(?:s|ed)?", title: "Garrison", body: () => "An army standing in a site. Its whole strength is added to the walls, and it can sally out against besiegers. But it eats from the stores in a siege. If it loses, the site falls. In a City, a garrison's Unity drains away." },
  walls: { words: "[Ww]alls", title: "Walls", body: () => `What a site defends itself with when nobody is there: ${C.combat.siteDefence.settlement} for a Settlement, ${C.combat.siteDefence.community} for a Community, more with its Unity, and ${C.combat.siteDefence.city} for a City. Land, buildings and memories can add up to ${pct(W.wallsMost)}. In a siege the walls weaken as the stores run down.` },
  pollution: { words: "[Pp]ollut(?:ion|es)|[Ff]oul(?:s|ed|ing)?", title: "Pollution", body: () => `Every point of Extraction above ${C.pollution.threshold} cuts neighbouring sites' output by ${pct(C.pollution.cutPerPoint)}, whoever owns them. In a City it cuts Culture. Debt counts too. A canal harms only what lies downstream. Oases share an aquifer instead.` },
  trouble: { words: "[Tt]rouble|[Ff]euds?", title: "Trouble at 100%", body: () => `A full bar breaks things. Each turn costs ${T.costBase} plus ${T.costPerTurn} for every turn spent there, in materials for a Settlement or grain for a Community, and cuts output by another ${pct(T.outputCutPerTurn)}. Advancing the site ends it. Meanwhile ${C.stories.open} stories unfold, and every ${C.stories.every} turns one of them moves on a chapter. Settle a chapter for ${C.stories.settle.join(", ")} gold at the first, second or third, and that story is closed. Put it off and the next is worse. After a third chapter put off, the place advances by itself and keeps a scar. With all of them settled it still moves on soon, without one.` },
  flood: { words: "[Ff]loods?(?:ed|ing)?", title: "Flood", body: () => `Every ${C.flood.period} turns the river washes ${C.flood.strengths[0]} to ${C.flood.strengths[last]} Extraction off every floodplain at once. It washes away inherited Extraction as well.` },
  aquifer: { words: "[Aa]quifers?", title: "Aquifer", body: () => `Water shared by neighbouring oases, drawn as pale blue ground. Each oasis gains ${n1(C.aquifer.seepPerPoint * 100)}% of the others' Extraction every turn, whoever owns them.` },
  mine: { words: "[Mm]ines?", title: "Mine", body: () => `Makes materials. ${TYPE_RULE.mine}` },
  floodplain: { words: "[Ff]loodplains?", title: "Floodplain", body: () => `Makes grain. ${TYPE_RULE.floodplain}` },
  canal: { words: "[Cc]anals?", title: "Canal", body: () => `Makes grain. ${TYPE_RULE.canal} A canal can be dug on from its end for ${C.digging.gold} gold and ${C.digging.materials} materials, and ${C.digging.more} times as much for each further hex.` },
  oasis: { words: "[Oo]as[ie]s", title: "Oasis", body: () => `Makes gold. ${TYPE_RULE.oasis}` },
  defund: { words: "[Dd]efund(?:s|ed|ing)?", title: "Defunding a City", body: () => `Pay ${pct(C.defund.payShare)} of its bill and get no Culture or Learning. Luxury keeps growing, so the bill you return to is bigger. You can choose it, and then can't change it for ${C.defund.cooldown} turns. It also happens by itself when gold runs short.` },
  secede: { words: "[Ss]ecede[sd]?|[Ss]ecession|[Ff]ree Cit(?:y|ies)", title: "Secession", body: () => `If you can't pay even ${pct(C.defund.payShare)} of a City's bill, it has a ${pct(C.defund.secessionChance)} chance each turn to break away and become a free City. Anyone may take it. You may retake it, but not sack it.` },
  occupy: { words: "[Oo]ccup(?:y|ies|ied|ying)", title: "Occupy", body: () => `Take the site and keep it. The army spends all its Unity: it has won what it came for and now wants to go home. In a City, Luxury falls ${pct(C.conquest.occupyLuxuryLoss)} and you gain a little Culture. An army must stay inside for ${W.holdTurns} turns, or the place goes back to whoever had it.` },
  sack: { words: "[Ss]ack(?:s|ed|ing)?", title: "Sack", body: () => `Only for Cities. You gain ${n0(C.conquest.culturePerLuxury * C.conquest.sackPayout)} Culture for each point of its Luxury, and it lies in ruins. You don't hold it. Your army loses only ${pct(C.conquest.sackUnityLoss)} of its Unity and can go on.` },
  ruins: { words: "[Rr]uins", title: "Ruins", body: () => `A sacked City makes nothing until its owner has paid ${C.conquest.repairTurns} turns of repairs at ${C.conquest.repairCost} materials. Its Luxury then starts again from zero.` },
};
Object.assign(TERMS, {
  powers: { words: "[Tt]wo powers|[Pp]owers", title: "The two powers", body: () => `The West and the East lie beyond a large map. They send envoys until turn ${C.powers.visits.last}, and invade from turn ${C.powers.lands} to ${C.powers.ends}.` },
  envoy: { words: "[Ee]nvoys?", title: "Envoys", body: () => `One comes every ${C.powers.visits.every} turns, from the West and the East in turn, until turn ${C.powers.visits.last}. Everybody offers gold in secret. The best offer wins a prize, good offers win reputation, and the worst cost some.` },
  reputation: { words: "[Rr]eputation", title: "Reputation", body: () => `What a power thinks of a people, from 0 to 100. It starts at ${C.powers.rep.start}, changes with every envoy, and drifts back by ${C.powers.rep.drift} a turn. Each power keeps its own, and pleasing one doesn't anger the other.` },
  dislike: { words: "[Dd]islikes?|[Hh]ated|[Hh]ates", title: "Dislike", body: () => `Adds up a poor reputation (at most ${C.powers.dislike.rep * 100}), a show of Luxury (at most ${C.powers.dislike.rich}) and living near (at most ${C.powers.dislike.near}, or ${-C.powers.dislike.far} less in the far half). A people at least ${C.powers.dislike.clear} ahead of the rest is singled out when the power lands.` },
  hired: { words: "[Hh]ired|[Hh]ire", title: "Hired soldiers", body: () => `Armies of a power that fight for gold: ${C.powers.hire.gold} to hire and ${C.powers.hire.pay} a turn. Only the winner of an envoy's favour may hire them.` },
} satisfies Record<string, Term>);
const named = (n: string) => n.startsWith("The ") ? `(?:[Tt]he )?${n.slice(4)}` : n;
for (const id of IDS) TERMS[id] = { words: id === "monument" ? "(?:[Gg]reat )?[Mm]onuments?" : named(plan(id).name), title: plan(id).name, body: () => buildingTip(id) };
for (const id of LEGACIES) TERMS[`left-${id}`] = { words: named(legacyName(id)), title: legacyName(id), body: () => legacyTip(id) };
Object.assign(TERMS, {
  grant: { words: "[Gg]ranted|[Gg]rant(?:s|ed)? of land", title: "Granted land", body: () => `The Toghranid Sultanate pays its soldiers in land. An army granted a Settlement lives there and costs nothing, and its old home can raise another. The land pays its owner nothing, and its Extraction grows ${C.peoples.toghrani.grants.growth} times as fast.` },
  obelisk: { words: "[Oo]belisks?", title: "Obelisk", body: () => `A stone the God-Kings of Nebhar-Ta raise to themselves. A Settlement needs ${C.peoples.nebhari.obelisk.from}% Extraction, spends ${C.peoples.nebhari.obelisk.bar} of it and ${C.peoples.nebhari.obelisk.materials} materials, and earns ${C.peoples.nebhari.obelisk.culture} Culture at once. Each further one in the same place earns ${C.peoples.nebhari.obelisk.less} less.` },
  gift: { words: "[Gg]ifts?", title: "Gifts of the past", body: () => "Something good that an old building left behind when its site advanced. It stays for life, whoever holds the place, and needs no upkeep. Advance with a bar of 60% and it has 60% of its full strength, so gifts reward patience." },
  crisis: { words: "[Cc]risis", title: "The empty treasury", body: () => `When your gold can't cover your Cities, you can let one go, strip its palaces, tax your people or ask the faithful. Each way works once in a match. Choose none, and the unpaid Cities are defunded or may secede.` },
  scar: { words: "[Ss]cars?", title: "Scars of the past", body: () => "Something bad that an old building, or a hard answer to trouble, left behind. It stays for life. Advance with a bar of 30% and it has only 30% of its full strength, so leave early if you have built what scars." },
  upkeep: { words: "[Uu]pkeep", title: "Upkeep", body: () => `Finished buildings cost materials every turn: none in a Settlement, ${C.slots.upkeep.community} each in a Community and ${C.slots.upkeep.city} each in a City. If you can't pay, they stop working until you can.` },
  chronicle: { words: "[Cc]hronicles?", title: "Chronicle", body: () => "The written history of one place: who founded it, what was built there, what went wrong and who took it. Its full name comes from its strongest memory." },
  song: { words: "[Ss]ongs?", title: "Songs", body: () => `When an army comes home from a victory, its people sing about the best thing it did: ${C.scoring.songs.city} Culture for a City, ${C.scoring.songs.seize} for anything smaller or a battle won in the open, and ${C.scoring.songs.raid} for a raid.` },
  siege: { words: "[Ss]ieges?|[Bb]esieg(?:e|es|ed|ing)|[Bb]esiegers?", title: "Siege", body: () => `An army camps outside a Community or a City and lets nothing out: its owner gets none of its goods, and a City makes ${pct(W.siegeCulture)} of its Culture. Its stores run down and its defence weakens with them, to ${pct(W.wallsEmpty)} when they are empty. Waiting costs the besiegers ${W.siegeUnity} Unity a turn. They fight ${pct(W.camp)} better if somebody attacks their camp.` },
  stores: { words: "[Ii]ts stores|[Tt]heir stores|stores in a siege", title: "Stores under siege", body: () => `What a place has put by to eat. In a siege a City eats at least ${pct(W.storesCity)} of it a turn, more the richer it is. A Community eats ${pct(W.storesCommunity)}, less the more united it is. A garrison eats too. When the siege ends, ${pct(W.storesRefill)} comes back each turn.` },
  raid: { words: "[Rr]aid(?:s|ed|ing)?", title: "Raid", body: () => `Get in, take what you can carry and get out. You face only ${pct(W.raidDefence)} of the walls, and bring home ${W.raidOutputTurns} turns of its goods, or gold from a City. It sets the place's bar back a little. Your army keeps ${pct(1 - W.raidUnityLoss)} of its Unity. The same place can't be raided again for ${W.raidRest} turns.` },
  host: { words: "[Hh]osts?", title: "Host", body: () => `Several armies in one fight. Any of yours standing beside the target joins in, and so do the defender's. Together they keep ${pct(W.hostOrder)} of their added strength. But each loses ${W.hostQuarrel} Unity for every army beside it, and must go home before it joins another host.` },
  terms: { words: "[Tt]ribute|offer(?:ed|s)? terms|[Tt]erms", title: "Terms", body: () => `What besiegers may offer instead of a fight. Tribute is gold, at most ${W.tributeBills} turns of a City's bill, and buys ${W.truceTurns} turns of peace there. Or the gates open: the place changes hands whole, nothing burns and nobody gains Culture.` },
  camp: { words: "[Dd]itch", title: "The besiegers' camp", body: () => `Besiegers dig a ditch around their camp and fight ${pct(W.camp)} better from behind it. To break a siege, attack them there.` },
  ...Object.fromEntries((Object.keys(KIND) as (keyof typeof KIND)[]).map((k) => [`kind-${k}`, { words: `[${KIND[k].name[0]}${KIND[k].name[0].toLowerCase()}]${KIND[k].name.slice(1)}`, title: KIND[k].name, body: () => `The people of ${KIND[k].from}. ${KIND[k].text}` }])),
} satisfies Record<string, Term>);

for (const id of IDEAS) TERMS[`idea-${id}`] = { words: ideaName(id).replace(/^The /, "(?:[Tt]he )?"), title: ideaName(id), body: () => ideaTip(id, now) };
for (const t of ["mine", "floodplain", "canal", "oasis"] as const) TERMS[`god-${t}`] = { words: GODS[t].replace(/^The /, "(?:[Tt]he )?"), title: GODS[t], body: () => `The old god of every ${t}. ${GOD_TEXT}` };

for (const t of TRAITS) TERMS[`land-${t}`] = { words: `[${traitName(t)[0]}${traitName(t)[0].toLowerCase()}]${traitName(t).slice(1)}`, title: traitName(t), body: () => traitTip(t) };
TERMS.rough = { words: "[Hh]ard ground|[Dd]ry wells?", title: "Hard ground", body: () => `A poor place, for when the good land is gone. ${ROUGH} You only see it once you have no ordinary place left in reach.` };

const ME = 0;
const line = (a: string, b: string) => `<div class="row"><span>${a}</span><b>${b}</b></div>`;
const whose = (s: GameState, o: number) => (o < -1 ? (o === -2 ? "The West’s" : "The East’s") : o < 0 ? "Free" : o === ME ? "Your" : esc(shortName(s.players[o])));

/** The site a people's name leads to: its grandest. */
export const seat = (s: GameState, p: number): Site | undefined => {
  const rank = { city: 2, community: 1, settlement: 0 };
  return R.sitesOf(s, p).sort((a, b) => rank[b.tier] - rank[a.tier] || b.bar - a.bar)[0];
};

function siteTip(s: GameState, x: Site): Tip {
  const a = R.armyAt(s, x.key), g = C.siteTypes[x.type].good;
  const makes = x.wreck ? "It lies in ruins." : x.tier === "city" ? `Makes ${num(n1(R.cultureOf(s, x)), `calc:culture:${x.key}`)} Culture a turn for ${num(n1(R.billOf(s, x)), `calc:bill:${x.key}`)} gold.` : `Makes ${num(n1(R.siteOutputNow(s, x)), `calc:output:${x.key}`)} ${g} a turn.`;
  return {
    title: fullName(x),
    body: `<p>${whose(s, x.owner)} ${TYPE[x.type]} ${TIER[x.tier]}. ${makes}</p>${landWords(x) ? line("The land", landWords(x)) : ""}${line(BAR[x.tier], `${n0(x.bar)}${x.tier === "city" ? "" : "%"}`)}${x.debt > 0 ? line("Inherited debt", n0(x.debt)) : ""}${x.resent ? line("Resentment", num(n0(x.resent), `calc:resent:${x.resent}`)) : ""}${x.trouble ? line("Trouble at 100%", num(turns(x.trouble), troubleKey(s, x))) : ""}${line("Defence", num(n1(R.defenceAt(s, x.key)), `calc:defence:${x.key}`))}${R.besiegers(s, x.key).length ? line("Besieged, stores at", num(pct(x.stores ?? 1), `calc:stores:${x.key}`)) : ""}${x.knows?.length ? `<p>Its people know ${x.knows.map(ideaName).join(", ")}.</p>` : ""}${s.creeds && x.creed !== undefined ? `<p>It follows ${esc(s.creeds[x.creed].name)}.</p>` : keepsGod(x) ? `<p>It prays to ${lower(GODS[x.type])}.</p>` : ""}${a ? `<p>Garrisoned by the ${esc(a.name)}.</p>` : "<p>No garrison.</p>"}`,
  };
}
function armyTip(s: GameState, a: Army): Tip {
  const at = s.sites[a.hex], home = s.sites[a.home];
  if (a.power !== undefined) return { title: `The ${esc(a.name)}`, body: `${kindLine(s, a)}${invaderLine(s, ME, a)}${line("Strength", num(n1(R.strengthOf(s, a)), `calc:strength:${a.id}`))}${line("Health", pct(a.health))}` };
  return {
    title: `The ${esc(a.name)}`,
    body: `<p>${whose(s, a.owner)} army, ${a.hired !== undefined ? `hired from ${a.hired ? "the East" : "the West"}` : `from ${home.name}`}. ${a.hex === a.home ? "It is at home." : at ? `It is standing in ${at.name}.` : a.siege ? `It is besieging ${s.sites[a.siege].name}.` : "It is out in the open."}</p>${kindLine(s, a)}${line("Strength", num(n1(R.strengthOf(s, a)), `calc:strength:${a.id}`))}${line("Health", num(pct(a.health), `calc:health:${a.id}`))}${line("Unity", num(`${n0(a.unity)}%`, `calc:unity:${a.id}`))}`,
  };
}

export function lookUp(s: GameState | null, key: string): Tip | null {
  const [kind, a, ...rest] = key.split(":");
  now = s;
  if (kind === "term") return TERMS[a] ? { title: TERMS[a].title, body: `<p>${TERMS[a].body()}</p>` } : null;
  if (kind === "why") return { title: "Not yet", body: `<p>${esc(key.slice(4))}</p>` };
  if (!s) return null;
  if (kind === "site") return s.sites[a] ? siteTip(s, s.sites[a]) : null;
  if (kind === "army") { const y = s.armies.find((z) => z.id === Number(a)); return y ? armyTip(s, y) : null; }
  if (kind === "spot") { const p = s.map.hexes[a]?.spot; return p && !R.hidden(s, ME, a) ? { title: p.poor ? "Dry well" : `Unclaimed ${TYPE[p.type]}`, body: `<p>${p.poor ? `Hard ground. ${ROUGH}` : TYPE_RULE[p.type]}</p>${(p.traits ?? []).map((t) => `<p><b>${traitName(t)}.</b> ${traitTip(t)}</p>`).join("")}${line("To found here", num(`${R.foundingCost(s, ME, a)} materials`, `calc:found:${a}`))}` } : null; }
  if (kind === "people") {
    const p = s.players[Number(a)], mine = R.sitesOf(s, p.id), n = (t: Site["tier"]) => mine.filter((y) => y.tier === t).length, top = seat(s, p.id);
    return { title: esc(p.name), body: `<p>${p.id === ME ? "Your people." : `A rival. ${PERSONALITY[p.personality].name}: ${PERSONALITY[p.personality].text}`}${top ? ` Their greatest site is ${top.name}.` : " They hold no land."}</p>${p.people ? peopleText(p.people) : ""}${line("Culture", num(n0(p.culture), `calc:total:${p.id}`))}${line("Settlements", String(n("settlement")))}${line("Communities", String(n("community")))}${line("Cities", String(n("city")))}${line("Armies", String(R.armiesOf(s, p.id).length))}${held(s, p.id).length ? `<p>They live by ${held(s, p.id).map(ideaName).join(", ")}.</p>` : ""}${s.creeds?.some((c) => c.by === p.id) ? `<p>They founded ${esc(s.creeds.find((c) => c.by === p.id)!.name)}.</p>` : ""}` };
  }
  if (kind === "power") {
    const w = Number(a) as 0 | 1, next = PW.nextVisit(s.turn, w);
    return s.powers ? { title: w ? "The East" : "The West", body: `<p>${w ? "Horse people from beyond the last well. They come fast, sack what they find and ride on." : "Castle-builders from across the sea. They come slowly, take Cities by siege and stay."}</p>${line("What they think of you", num(`${n1(PW.reputation(s, w, ME))} of 100`, `calc:rep:${w}`))}${next !== null ? line("Next envoy", next === s.turn ? "here now" : `turn ${next}`) : ""}${s.turn <= C.powers.ends ? line(s.turn < C.powers.lands ? "They land" : "They go home after", `turn ${s.turn < C.powers.lands ? C.powers.lands : C.powers.ends}`) : ""}` } : null;
  }
  if (kind === "creed") { const c = s.creeds?.[Number(a)]; return c ? { title: esc(upper(c.name)), body: `<p>A creed the ${esc(s.players[c.by].name)} founded in ${s.sites[c.site].name} on turn ${c.turn}.</p>${line("Places that follow it", String(Object.values(s.sites).filter((x) => x.creed === Number(a)).length))}${line("Won from other peoples", String(c.won.length))}<p>${CREED_TEXT}</p>` } : null; }
  if (kind === "calc") return working(s, a, rest);
  return null;
}

/** Every proper noun on the map today, with where it leads. */
export function names(s: GameState): Map<string, string> {
  const m = new Map<string, string>();
  for (const p of s.players) if (p.alive) { m.set(p.name, `people:${p.id}`); if (p.people) m.set(shortName(p), `people:${p.id}`); }
  if (s.powers) for (const [t, w] of [["the West", 0], ["The West", 0], ["the East", 1], ["The East", 1]] as const) m.set(t, `power:${w}`);
  for (const x of Object.values(s.sites)) m.set(x.name, `site:${x.key}`);
  s.creeds?.forEach((c, i) => { m.set(c.name, `creed:${i}`); m.set(upper(c.name), `creed:${i}`); });
  for (const a of s.armies) m.set(a.name, `army:${a.id}`);
  return m;
}
