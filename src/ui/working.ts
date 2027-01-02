import { CONFIG as C } from "../config.ts";
import * as F from "../engine/formulas.ts";
import { cityOutlook, compare, treasury, type Path } from "../engine/forecast.ts";
import { distance } from "../engine/hex.ts";
import * as R from "../engine/rules.ts";
import type { Army, BuildingId, CustomId, GameState, Good, Power, Site, Tier, TraitId } from "../engine/types.ts";
import { BUILDINGS, type Count, type Fx } from "../buildings.ts";
import { installment, plan } from "../engine/build.ts";
import { biters, causes, extra, GODS, habitsOf, has, mod, wide, wideOf, type Effect, type EffectKey } from "../engine/effects.ts";
import { because, becauseOf, causeRow, ideaName } from "./ideas.ts";
import * as H from "../engine/faith.ts";
import * as I from "../engine/ideas.ts";
import * as PW from "../engine/powers.ts";
import { ladder, NAME as POWER } from "./powers.ts";
import { shortName } from "./peoples.ts";
import { traitName } from "./land.ts";
import { BAR, esc, full as n0, full as n1, full as n2, GOOD, fullPct as pct, fullPct as share, signed as sign_, TIER, turns, TYPE } from "./text.ts";
import type { Tip } from "./glossary.ts";

/**
 * The working behind every number: each tooltip here lists the parts of one sum, ends with the total
 * shown on screen, and says why the rule is so. All of it is read from config and the engine's own
 * functions, so it can't drift from what the game does.
 */
const ME = 0;
const COUNTING: Record<Count["of"], string> = { cities: "Your other Cities", sites: "Your other sites", communities: "Your other Communities", kinds: "Kinds of land you hold", gifts: "Gifts it remembers", sacked: "Cities you have sacked", downstream: "Canal sites downstream", rivalArmies: "Rival armies", chronicle: "Lines in its chronicle" };
const line = (a: string, b: string, sum = false) => `<div class="row${sum ? " sum" : ""}"><span>${a}</span><b>${b}</b></div>`;
const total = (a: string, b: string) => line(a, b, true);
const p = (t: string) => `<p>${t}</p>`;
/** A number that opens its own working. */
export const num = (text: string, key: string) => `<b data-tip="${key}">${text}</b>`;
const signed = (x: number, f = n1) => sign_(x, f);
const times = (x: number) => `× ${n2(x)}`;
const W = C.war, K = C.conquest, SD = C.combat.siteDefence;

const goodOf = (x: Site) => C.siteTypes[x.type].good;
/** Only what its people's customs do. */
const byCustom = (on: EffectKey, s: GameState, x: Site, at?: number) => causes(on, x, habitsOf(s, x.owner), at).filter((c) => c.kind === "custom");
/** The site as it would be just after an army occupies it. */
export const taken = (x: Site): Site => ({ ...x, owner: ME, bar: x.tier === "city" ? R.outcome(x, 0, "occupy", ME).luxuryAfter : x.bar, trouble: 0, unpaid: false, defunded: false });

/** Opens the working of trouble, naming whatever makes it bite harder or softer there. */
export const troubleKey = (s: GameState, x: Site) => `calc:trouble:${x.trouble}:${x.tier}:${x.unpaid ? 1 : 0}:${biters(causes("trouble", x, habitsOf(s, x.owner)))}`;
const biting = (tier: string, ids: string): { label: string; times: number }[] => ids.split("+").flatMap((id) => { const [label, by] = id.split("~"); if (by) return [{ label, times: Number(by) }]; const d = { ...C.customs.list, ...C.land.traits } as unknown as Record<string, { effects: readonly Effect[] }>; return ((d[id]?.effects ?? []) as readonly Effect[]).filter((e) => e.on === "trouble" && e.in?.includes(tier as Tier)).map((e) => ({ label: C.customs.list[id as "fallow"]?.name ?? traitName(id as TraitId), times: 1 + e.by })); });
function outputTip(s: GameState, x: Site, title: string): Tip {
  if (x.fief) return { title, body: line("Granted to an army", "all of it") + total("A turn", `0 ${goodOf(x)}`) + p("The army that holds this land lives off it, so nothing is left for you. The grant ends if you disband the army, grant it other land or advance this place.") };
  const cut = R.pollutionCut(s, x.key), tr = F.troubleCut(x.trouble, x.unpaid, R.biteOf(s, x));
  const start = x.tier === "settlement"
    ? line("Any Settlement", n1(C.extraction.baseOutput)) + line(`Extraction at ${n0(x.bar)}`, num(times(F.extractionMultiplier(x.bar)), `calc:emult:${x.bar}`))
    : line("Any Community", n1(C.unity.communityOutput));
  return { title, body: start + becauseOf(s, "output", x) + (x.poor ? line("Hard ground", times(C.hardGround.output)) : "") + (x.slack ? line("Resting, after the last trouble", times(C.cards.slack)) : "") + (cut > 0.005 ? line("Pollution", num(times(1 - cut), `calc:dirt:${x.key}`)) : "") + (tr ? line("Trouble", num(times(1 - tr), troubleKey(s, x))) : "") + total("A turn", `${n1(F.siteOutput(x, cut, habitsOf(s, x.owner)))} ${goodOf(x)}`) };
}
/** What a debt of `v` loses in a turn at a site like this, floods aside. */
function drains(s: GameState, x: Site, v: number, seep: number): number {
  const f = F.flush(v) * mod(x.tier === "city" ? "unityDrain" : "extractionDrain", x, habitsOf(s, x.owner)) * (x.tier === "community" ? R.clearing(s, { ...x, debt: v }) : 1);
  return Math.min(v, f - Math.min(seep, f * C.aquifer.maxSeepShareOfFlush));
}
const starving = (s: GameState, x: Site) => (x.owner === ME ? R.ledger(s, ME).hungry.includes(x.key) : false);
function cultureTip(s: GameState, x: Site, title: string, freed = false): Tip {
  const cut = R.pollutionCut(s, x.key), full = R.cultureOf(s, x), siege = freed ? 1 : R.siegeShare(s, x), sieged = siege < 1 ? line("Under siege", times(siege)) : "";
  if (x.wreck) return { title, body: p("It lies in ruins and makes nothing until the repairs are paid for.") + total("This turn", "0") };
  if (x.strike) return { title, body: p(`The workshops have stopped for ${turns(x.strike)}, so it makes none.`) + total("This turn", "0") };
  const used = F.usefulLuxury(x), go = F.loosened(x, habitsOf(s, x.owner));
  return { title, body: line("Luxury", n1(x.bar)) + (used < x.bar ? line("Luxury that still makes Culture", n1(used)) : "") + line("Culture for each Luxury", times(C.luxury.culturePerLuxury)) + becauseOf(s, "culture", x) + (cut > 0.005 ? line("Pollution", num(times(1 - cut), `calc:dirt:${x.key}`)) : "") + causes("pilgrims", x, []).filter((c) => c.by * c.at * go > 0.05).map((c) => line(`${c.label}, ${n1(go)} old Unity let go`, signed(c.by * c.at * go, n2))).join("") + (starving(s, x) ? line("Going hungry", times(C.food.hungryCulture)) + sieged + total("This turn", n1(full * C.food.hungryCulture * siege)) + line("If it were fed", n1(full * siege)) : sieged + total("A turn, if it is paid and fed", n1(full * siege))) };
}
const billTip = (l: number, title: string, x?: Site, s?: GameState): Tip => ({
  title, body: line("Luxury", n1(l)) + line(`Luxury + ${C.luxury.costOffset}`, `× ${n1(l + C.luxury.costOffset)}`) + line("Divided by", `÷ ${C.luxury.costDivisor}`) + (s && x ? becauseOf(s, "bill", x) : "") + (x?.fine ? line("After the preacher was thrown out", times(1 + C.cards.fine)) : "") + (x?.relief ? line(`Since the crisis, ${turns(x.relief.left)} more`, times(1 - x.relief.off)) : "") + total("Gold a turn", n1(s && x ? R.billOf(s, x) : F.luxuryBill(l)))
    + p(`Luxury counts twice, so the bill outruns Culture. At ${n0(l + 10)} Luxury it would be ${n1(s && x ? R.billOf(s, { ...x, bar: l + 10 }) : F.luxuryBill(l + 10))}.`),
});
const growthRow = (x: Site) => (x.tier === "settlement" ? C.extraction.growth : x.tier === "community" ? C.unity.growth : C.luxury.growth);
const debtName = (x: Site) => (x.tier === "community" ? "Extraction" : "Unity");

/** What a fight for a City pays, from the Luxury it destroys and the Unity it spends. */
function plunder(lux: number, unity: number, kind: "sack" | "occupy", paid: boolean, rate: number = kind === "sack" ? K.sackPayout : 1, at?: Site): string {
  const prize = kind === "sack" && at ? mod("prize", at) : 1;
  if (!paid) return total("Culture at once", "0") + p("You ruled this City before it broke away, so taking it back earns no Culture.");
  const part = kind === "sack" ? K.sackLuxuryLoss : K.occupyLuxuryLoss;
  return line(`Luxury destroyed, ${pct(part)} of ${n1(part ? lux / part : 0)}`, n1(lux)) + (K.culturePerLuxury !== 1 ? line("Culture for each", times(K.culturePerLuxury)) : "")
    + line(`Unity spent, ${n1(unity)} at ${K.culturePerUnity} each`, signed(unity * K.culturePerUnity, n1)) + (Math.abs(rate - 1) > 0.001 ? line("A sack pays over again", times(rate)) : "") + (prize !== 1 ? because("prize", at!, []) : "") + total("Culture at once", n1(F.conquestCulture(lux, unity) * rate * prize)) + p(kind === "sack"
    ? `Every point of Luxury you plunder becomes ${n1(K.culturePerLuxury * rate * prize)} Culture, so the grander the City, the greater the prize. The Unity your army spends adds a little more.`
    : `Only the Luxury lost in the fighting pays out. The rest stays in the City, where it makes Culture for you every turn.`);
}

// ---------- the advance table ----------
const PATHS: Record<string, string> = {
  inherit: "What it will inherit", clear: "When the debt is gone", army: "When its first army can form", gate: "When it could become a City",
  goods: "What it makes meanwhile", side: "What the land adds", trouble: "What trouble will cost", grain: "Grain to come", culture: "Culture to come", bill: "Gold to come",
};
function pathTip(s: GameState, key: string, late: boolean, row: string, arg: string): Tip | null {
  const x = s.sites[key], c = x && compare(s, key);
  if (!c || !PATHS[row]) return null;
  const window = Number(arg) || C.forecast.cityWindow, a: Path = late ? c.wait : c.now, at = a.advanceIn, g = goodOf(x), on = (t: number) => `Turn ${s.turn + t}`, old = BAR[x.tier], next = x.tier === "settlement" ? "Unity" : "Luxury";
  const spread = (from: number, to: number) => [...new Set([0, 1, 2, 3].map((i) => Math.round(from + ((to - from) * i) / 3)))];
  const title = PATHS[row], sum = (v: number[]) => v.reduce((t, y) => t + y, 0);
  const steps = `Assuming its neighbours stay as they are${x.type === "floodplain" ? " and every flood is an ordinary one" : ""}.`;
  switch (row) {
    case "inherit": return { title, body: line(`${old} now`, n1(x.bar)) + (at ? line(`Change over ${turns(at)}`, signed(a.barAtAdvance - x.bar, n1)) : "") + total(`${old} on turn ${s.turn + at}`, n1(a.barAtAdvance)) + (R.spread(s, x).share ? line("Moved to your places nearby", num(`−${n1(a.barAtAdvance * R.spread(s, x).share)}`, `calc:spread:${key}`)) + total("Carried over as debt", n1(a.barAtAdvance * (1 - R.spread(s, x).share))) : p("All of it is carried over as debt.")) };
    case "clear": {
      if (a.debtClear === null) return { title, body: line(`${old} inherited`, n1(a.barAtAdvance * (1 - R.spread(s, x).share))) + p(`Something keeps feeding it, so it won't clear in the next ${a.bars.length} turns.`) };
      return { title, body: spread(at, a.debtClear).map((t) => line(on(t), t >= a.debtClear! ? "gone" : n1(a.debts[t]))).join("") + p(`It drains ${num(n1(drains(s, { ...x, tier: x.tier === "settlement" ? "community" : "city" }, a.barAtAdvance * (1 - R.spread(s, x).share), x.tier === "settlement" ? R.seepInto(s, key) : 0)), `calc:drain:${a.barAtAdvance * (1 - R.spread(s, x).share)}:${x.tier === "settlement" ? R.seepInto(s, key) : 0}:${x.tier === "settlement" ? "community" : "city"}:${key}`)} on the first turn and more each turn as it shrinks. ${steps}`) };
    }
    case "army": case "gate": {
      const goal = row === "army" ? C.unity.armyUnlock : C.advance.minimumBar, end = row === "army" ? a.firstArmy : a.nextGate;
      if (end === null) return { title, body: p(`Unity won't reach ${goal}% within ${a.bars.length} turns, because the debt holds it back.`) };
      return { title, body: spread(at, end).map((t) => line(on(t), `${n1(a.bars[t] ?? goal)}%`)).join("") + total("Needed", `${goal}%`) + p(`Unity grows ${n1(C.unity.growth)} a turn, slowed by 1% for each point of debt left. ${steps}`) };
    }
    case "goods": {
      const out = a.outputs.slice(0, C.forecast.outputWindow), before = out.slice(0, at), after = out.slice(at), to = x.tier === "settlement" ? "Community" : "City";
      return { title, body: (before.length ? line(`${turns(before.length)} as a ${TIER[x.tier]}`, n0(sum(before))) : "") + (after.length ? line(`${turns(after.length)} as a ${to}${to === "City" ? "" : `, ${n1(after[0])} each`}`, n0(sum(after))) : "") + total(`${GOOD[g]} by turn ${s.turn + out.length}`, n0(sum(out))) + p(`${to === "City" ? "A City makes no goods." : "A Community's output is flat."} ${steps}`) };
    }
    case "side": {
      const v = a.sides.slice(0, C.forecast.outputWindow).map((y) => y[arg as Good] ?? 0), end = v.length - 1, from = [...new Set([...R.landYield(s, x, 1).map((y) => y.cause.label), ...R.gives(s, x).filter((y) => y.good === arg && y.amount > 0).map((y) => y.cause.label)])];
      const how = `${from.length ? `From ${from.join(", ")}. ` : ""}What the land gives changes with the bar. What buildings give ends when the site advances, apart from gifts they leave behind.`;
      return { title, body: spread(0, end).map((t) => line(on(t), n1(v[t]))).join("") + total(`All ${turns(v.length)} added up`, n0(sum(v))) + p(`${how} ${steps}`) };
    }
    case "trouble": return { title, body: line("Turns spent at 100%", String(a.bars.slice(0, Math.min(at, C.forecast.outputWindow)).filter((b) => b >= 100).length)) + total("Materials", n0(a.troubleCost)) + p(`Each turn there costs ${C.threshold.costPerTurn} more than the last.`) };
    default: {
      const v = (row === "culture" ? a.cultures : row === "grain" ? a.meals : a.bills).slice(0, window), lastT = v.length - 1;
      const unit = row === "culture" ? "Culture" : row === "grain" ? "grain" : "gold";
      return { title, body: (at > lastT ? "" : spread(at, lastT).map((t) => line(`${on(t)}, ${next} ${n1(a.bars[t])}`, `${n1(v[t])} ${unit}`)).join("")) + total(`All ${turns(v.length)} added up`, n0(sum(v))) + p(row === "culture" ? `Each turn pays ${n1(C.luxury.culturePerLuxury * 10)} Culture for every 10 Luxury, if the bill is paid.` : row === "grain" ? `A Community eats ${C.food.community}. A City eats ${C.food.cityBase}, plus Luxury × Luxury ÷ ${C.food.luxurySquare}.` : `Each turn's bill is Luxury × (Luxury + ${C.luxury.costOffset}) ÷ ${C.luxury.costDivisor}.`) + (habitsOf(s, ME).length ? p("The Ideas you live by are counted in.") : "") };
    }
  }
}

function armyCalc(s: GameState, what: string, a: Army): Tip {
  const home = s.sites[a.home], at = s.sites[a.hex], wear = R.attrition(s, a);
  if (a.power !== undefined) return { title: `Strength of the ${esc(a.name)}`, body: line("On the day it came", n1((a.force ?? 1) * C.army.baseStrength * F.armyMultiplier(a.unity))) + line(`Health at ${pct(a.health)}`, times(a.health)) + total("Strength", n1(R.strengthOf(s, a))) + p(`When it came, its size was set by what an average people in the ${a.power ? "eastern" : "western"} half could put in the field. It doesn't heal here, so every fight makes it weaker.`) };
  if (a.hired !== undefined && what === "pay") return { title: "What they ask", body: total("Gold a turn", n1(C.powers.hire.pay)) + p("Hired soldiers want the same wherever they are. Miss one payment and they go home.") };
  if (a.hired !== undefined && what === "strength") return { title: `Strength of the ${esc(a.name)}`, body: line("Any army", n1(C.army.baseStrength)) + line(`Health at ${pct(a.health)}`, times(a.health)) + line(`Unity at ${n0(a.unity)}%`, num(times(F.armyMultiplier(a.unity)), `calc:umult:${a.unity}`)) + total("Strength", n1(R.strengthOf(s, a))) + p("The land and buildings of your places do nothing for strangers.") };
  if (a.hired !== undefined && what === "unity") return { title: "Their Unity", body: total("Now", n1(a.unity)) + p(`They came with ${C.powers.hire.unity}%. Fights and conquests use it up, and it comes back in ${home.name}. City life does nothing to them.`) };
  if (what === "strength") return { title: `Strength of the ${esc(a.name)}`, body: line("Any army", n1(C.army.baseStrength)) + line(`Health at ${pct(a.health)}`, times(a.health)) + line(`Unity at ${n0(a.unity)}%`, num(times(F.armyMultiplier(a.unity)), `calc:umult:${a.unity}`)) + because("army", home, []) + total("Strength", n1(R.strengthOf(s, a))) };
  const paid = what === "pay" ? R.ledger(s, a.owner).expenses.find((l) => l.label === a.name && l.hex === a.hex)?.amount : undefined;
  if (what === "pay" && home.tier === "settlement") return { title: "What it eats", body: line("From you", "nothing") + total("Grain a turn", "0") + p(`${home.name} was granted to it, and the land feeds it. That is why ${home.name} pays you nothing.`) };
  if (what === "pay") return home.tier === "city" ? cityPay(s, home) : { title: "What it eats", body: line("Any Community's army", n1(C.army.grainUpkeep)) + becauseOf(s, "armyUpkeep", home) + total("Grain a turn", n1(R.armyPay(s, a).amount)) + (paid !== undefined && paid < R.armyPay(s, a).amount - 0.05 ? line("All there is left this turn", n1(paid)) : "") + p("It eats the same wherever it is, after the Communities and before the Cities.") };
  if (what === "wear") return { title: "Lost on the road", body: line(`${distance(a.hex, a.home)} hexes from ${home.name}, ${share(C.army.attritionPerHex)} each`, share(distance(a.hex, a.home) * C.army.attritionPerHex)) + line(`Eased by Unity at ${n0(a.unity)}`, times(Math.max(0, 1 - a.unity / C.army.tirelessUnity))) + (Math.abs(R.stamina(s, a) - 1) > 0.004 ? line(R.kindOf(s, a) === "camel" ? "Camel riders, at home in the desert" : "Field levy, far from their fields", times(R.stamina(s, a))) : "") + becauseOf(s, "tiring", home) + (R.fervour(home) ? line("A shared creed", times(1 + C.faith.creed.tiring * R.fervour(home))) : "") + (a.blessed ? line("Blessed", times(0)) : "") + total("Health lost a turn", share(wear)) + p(`At ${C.army.tirelessUnity} Unity they lose nothing. The more united they are, the longer they will put up with being away from home.`) };
  if (what === "health") {
    const hungry = R.ledger(s, a.owner).unfedArmies.includes(a.id), feud = home.tier === "community" && home.trouble ? C.threshold.armyDamagePerTurn * home.trouble : 0;
    let h = a.health - feud - (hungry ? C.army.unfedDamage : 0) - wear;
    const heal = a.hex === a.home && !hungry ? Math.min(1 - h, R.healing(s, a)) : 0;
    h += heal;
    return { title: "Health", body: line("Now", pct(a.health)) + (feud ? line("Feuds at home", `−${pct(feud)}`) : "") + (hungry ? line("Hunger", `−${pct(C.army.unfedDamage)}`) : "") + (wear > 0.0005 ? line("Far from home", num(`−${share(wear)}`, `calc:wear:${a.id}`)) : "") + (heal > 0.0005 ? line("Healing at home", `+${pct(heal)}`) : "") + total("Next turn", pct(Math.max(0, h))) + p("Strength falls in step with health.") };
  }
  const city = at?.owner === a.owner && at.tier === "city";
  const camp = a.siege ? R.campToll(s, R.besiegers(s, a.siege)) : 0;
  const then = a.siege ? Math.max(0, a.unity - camp) : city ? R.cityLife(at, a.unity, habitsOf(s, a.owner)) : a.hex === a.home && a.unity < R.unityCap(a, home) ? Math.min(R.unityCap(a, home), a.unity + R.regained(home)) : a.unity;
  return { title: "The army's Unity", body: line("Now", n1(a.unity)) + (then === a.unity ? "" : line(a.siege ? "Lost to waiting in camp" : city ? "Lost to city life" : `Recovered in ${home.name}`, signed(then - a.unity, n1))) + (city ? becauseOf(s, "garrisonDrain", at) : "") + total("Next turn", n1(then)) + p(a.granted !== undefined ? `At home it regains up to ${n1(R.regained(home))} a turn, but never more than the ${n0(a.granted)}% it had when ${home.name} was granted to it. Its people are an army now, not a village.` : home.tier === "community" ? `At home it regains up to ${n1(R.regained(home))} a turn, but never more than ${home.name} has itself, which is ${n0(home.bar)}%.` : `Its home is a City now, and Cities have no Unity to give.`) };
}
const cityPay = (s: GameState, x: Site): Tip => ({ title: "Pay for a City's army", body: line("Any City", n1(C.army.cityPayBase)) + line(`Luxury of ${n1(x.bar)}, at ${C.army.cityPayPerLuxury} each`, signed(C.army.cityPayPerLuxury * x.bar, n1)) + becauseOf(s, "cityPay", x) + because("armyUpkeep", x, []) + total("Gold a turn", n1(R.cityPay(s, x))) + p("City people expect to be paid, and paid better as the City grows richer.") });

/** How much of its fouling one site passes on to another, and the customs that ease it. */
const soft = (s: GameState, x: Site | undefined, from: string) => { const q = s.sites[from]; return x && q.owner >= 0 && q.owner === x.owner ? R.easing(s, q) : 1; };
const names = (s: GameState, from: string) => byCustom("foul", s, s.sites[from]).map((c) => c.label).join(" and ");

/** An army's strength in one fight, factor by factor. */
function fightRows(s: GameState, a: Army, to: string, attacking: boolean): string {
  const u = attacking ? R.unityAgainst(s, a, to) : a.unity, there = { ...a, unity: u };
  return line(u < a.unity ? (R.kinship(s, a, to) ? "Strength, unwilling to fight their own creed" : "Strength, once awed by the Sanctuary") : "Strength", u < a.unity ? n1(R.strengthOf(s, there)) : num(n1(R.strengthOf(s, there)), `calc:strength:${a.id}`)) + R.fightFactors(s, a, to, attacking).map((f) => line(f.label, times(f.times))).join("");
}
const host = (s: GameState, by: Army[]) => (by.length > 1 ? line(R.shared(s, by) > 0 ? "Side by side, in one creed" : "Side by side they get in each other's way", times(R.hostOrder(s, by))) : "");
function defenceRows(s: GameState, to: string, raid: boolean): string {
  const x = s.sites[to] as Site | undefined, by = R.defenders(s, to), inside = R.armyAt(s, to), left = x ? R.walls(x) : 1;
  return (x ? line("Walls", num(n1(R.siteDefence(s, x)), `calc:walls:${to}`)) + (raid ? line("Raiders only need a way in and out", times(W.raidDefence)) : "") : "")
    + by.map((a) => line(`${x && a === inside ? "Garrison, the" : a === inside ? "The" : "Beside it, the"} ${esc(a.name)}`, num(n1(R.fightStrength(s, a, to, false)), `calc:fight:${a.id}:${to}:0`))).join("") + (x && !by.length ? line("Garrison", "none") : "") + host(s, by)
    + (left < 0.995 ? line(`Stores at ${pct(x!.stores ?? 1)}`, num(times(left), `calc:hunger:${x!.stores}`)) : "") + (s.map.hexes[to].terrain === "hills" ? line("Holding the hills", times(1 + W.hill)) : "") + total("Together", n1(R.defenceAt(s, to, raid)));
}

function battleCalc(s: GameState, what: string, army: Army, to: string, choice: string, alone: boolean): Tip | null {
  const x = s.sites[to] as Site | undefined, raid = choice === "raid", L = C.combat.luck, a = { ...army, hex: R.targets(s, army).get(to) ?? army.hex };
  const side = R.attackOf(s, a, to, alone), atk = side.strength, def = R.defenceAt(s, to, raid), quarrel = R.quarrelOf(s, side.armies);
  if (what === "force") return side.armies.length === 1 ? { title: `The ${esc(a.name)} in this fight`, body: fightRows(s, a, to, true) + total("In this fight", n1(atk)) }
    : { title: "Your host", body: side.armies.map((y) => line(`The ${esc(y.name)}`, num(n1(R.fightStrength(s, y, to, true)), `calc:fight:${y.id}:${to}:1`))).join("") + host(s, side.armies) + total("Together", n1(atk)) };
  if (what === "quarrel") return { title: "Quarrels over the spoils", body: line(`${side.armies.length - 1} more beside the first`, `${W.hostQuarrel} each`) + (R.shared(s, side.armies) > 0 ? line("They share a creed", times(1 - R.shared(s, side.armies))) : "") + total("Unity each army loses", n0(quarrel)) + p("Each is the people of a different place, and each thinks the prize is theirs.") };
  if (what === "chance") {
    const lo = atk * (1 - L), hi = def * (1 + L);
    return { title: raid ? "Your chance to raid it" : "Your chance to win", body: line(`You, ${num(n1(atk), `calc:force:${a.id}:${to}::${alone ? 1 : ""}`)} give or take ${pct(L)}`, `${n1(lo)} to ${n1(atk * (1 + L))}`) + line(`Them, ${num(n1(def), `calc:defence:${to}${raid ? ":raid" : ""}`)} give or take ${pct(L)}`, `${n1(def * (1 - L))} to ${n1(hi)}`) + total("You come out higher", pct(R.winChance(atk, def))) + p(lo > hi ? "Even your worst day beats their best." : atk * (1 + L) < def * (1 - L) ? "Even your best day can't match their worst." : "Each side's luck is drawn separately, and any result in its range is equally likely. This is how often yours is the higher.") };
  }
  if (what === "keep") {
    const r = Math.min(1, def / atk), loss = R.battleLoss(def, atk, R.toll(s, x));
    return { title: "What winning costs you", body: line(`Their strength against yours, ${n1(def)} ÷ ${n1(atk)}`, n2(r)) + line(`To the power ${C.combat.lossExponent}`, n2(Math.pow(r, C.combat.lossExponent))) + line("Health lost in an even fight", `× ${pct(C.combat.lossScale)}`) + (x ? becauseOf(s, "attackerLoss", x) : "") + line("Health lost here", `−${pct(loss)}`) + total(`From ${pct(a.health)} now`, pct(a.health * (1 - loss))) + p("An easy win costs little. The closer the fight, the more of your men fall. Luck shifts it a little either way.") };
  }
  if (what === "limp") {
    const d = distance(a.hex, a.home), loss = Math.min(0.9, (W.beatenLoss + W.beatenPerHex * d) * R.toll(s, x)), left = a.health * (1 - loss);
    return { title: "If you lose", body: line("Lost in the defeat", `−${pct(W.beatenLoss)}`) + line(`Stragglers on the way, ${d} hexes at ${pct(W.beatenPerHex)}`, `−${pct(W.beatenPerHex * d)}`) + (x ? becauseOf(s, "attackerLoss", x) : "") + total(`From ${pct(a.health)} now`, pct(left)) + p(left < W.scatterBelow ? `That is less than ${pct(W.scatterBelow)}, so nothing would be left of it.` : `They go straight home. An army left with less than ${pct(W.scatterBelow)} falls apart.`) };
  }
  if (!x || (choice !== "occupy" && choice !== "sack")) return null;
  const awed = R.unityAgainst(s, a, to), left = Math.max(0, awed - quarrel), o = R.outcome(x, left, choice, a.owner, R.keepsUnity(s, a.owner)), lost = left - o.armyUnity;
  if (what === "take") return { title: choice === "sack" ? "Culture for sacking it" : "Culture for occupying it", body: plunder(x.bar - o.luxuryAfter, lost, choice, x.secededFrom !== a.owner || K.formerOwnerPayout, undefined, x) };
  return { title: "Unity it costs the army", body: line("The army's Unity now", n1(a.unity)) + (R.kinship(s, a, to) && a.siege !== to ? line("Marching on their own creed", `−${n1(Math.min(a.unity, R.kinship(s, a, to)))}`) : "") + (awed < a.unity - R.kinship(s, a, to) ? line("Awe of the Sanctuary", `−${n1(a.unity - R.kinship(s, a, to) - awed)}`) : "") + (quarrel ? line("Quarrels with the armies beside it", num(`−${n1(quarrel)}`, `calc:quarrel:${a.id}:${to}::`)) : "") + line(choice === "sack" ? "Spent on a sack" : "Spent on taking and holding", pct(left ? lost / left : 0)) + line("Unity lost", `−${n1(lost)}`) + total("Unity left", n1(o.armyUnity)) + p(choice === "sack" ? "A sack is quick. They ride off together with the spoils, so most of what binds them holds, and they can go on to another target." : R.keepsUnity(s, a.owner) ? `A garrison people means to stay, so half of what binds them holds.${({ resent: ` The rest turns into resentment in ${x.name}.`, debt: ` The rest stays in ${x.name} as inherited debt.`, none: "" })[R.leavesBehind(s, a.owner, x) ?? "none"]}` : "They have won what they came for. Now they want to go home, and only there do they recover their Unity.") };
}

/** Sieges: what they eat, what they cost and where they lead. */
function siegeCalc(s: GameState, what: string, x: Site, b: string, c: string): Tip | null {
  const by = R.besiegers(s, x.key);
  if (what === "stores") {
    const city = x.tier === "city", base = city ? W.storesCity : W.storesCommunity, per = city ? W.storesPerLuxury : W.storesPerUnity, in_ = R.armyAt(s, x.key), sap = by.filter((a) => R.kindOf(s, a) === "sappers").sort((y, z) => z.unity - y.unity)[0], more = extra("stores", x);
    if (!by.length) return { title: `Stores in ${x.name}`, body: line("Now", pct(x.stores ?? 1)) + line("Refilled each turn", `+${pct(W.storesRefill)}`) + total("Next turn", pct(Math.min(1, (x.stores ?? 1) + W.storesRefill))) };
    return { title: `Stores in ${x.name}`, body: line("Now", pct(x.stores ?? 1)) + line(`Eaten in any ${TIER[x.tier]}`, share(base)) + line(`${BAR[x.tier]} at ${n0(x.bar)}`, `${per < 0 ? "−" : "+"}${share(Math.abs(per) * x.bar)}`) + (in_ ? line(`Feeding the ${esc(in_.name)}`, `+${share(W.storesGarrison)}`) : "") + (sap ? line(`Sappers, the ${esc(sap.name)}`, times(1 + (W.kinds.sappers * sap.unity) / 100)) : "") + (R.starver(s, by) ? line("Siege Craft", times(1 + R.starver(s, by))) : "") + (more ? line(causes("stores", x, []).map((q) => q.label).join(" and "), `÷ ${n2(1 + more)}`) : "") + total("Gone each turn", pct(R.storesEaten(s, x, by))) + p(city ? "A rich City has many mouths. The grander it is, the sooner it starves." : "A close-knit people share what there is, so their stores last longer.") };
  }
  if (what === "camp") return { title: "Waiting in camp", body: line("Every turn in camp", n0(W.siegeUnity)) + (by.length > 1 ? line(`${by.length - 1} more armies to quarrel with`, `+${n0(W.siegeQuarrel * (by.length - 1))}`) + (R.shared(s, by) > 0 ? line("They share a creed, so much of that is spared", `−${n0(W.siegeQuarrel * (by.length - 1) * R.shared(s, by))}`) : "") : "") + total("Unity lost a turn", n0(R.campToll(s, by))) + p("They came to fight, not to sit in a ditch. Each turn more of them think of home.") };
  if (what === "tribute") { const full = W.tributeBills * (x.tier === "city" ? R.billOf(s, x) : 10), has_ = s.players[x.owner]?.goods.gold ?? 0; return { title: "The price of peace", body: (x.tier === "city" ? line(`Its bill of ${n1(R.billOf(s, x))} gold`, `× ${W.tributeBills}`) : line("Any Community", n0(full))) + (full > has_ ? line("All the gold they have", n0(has_)) : "") + total("Gold", n0(R.tributeOf(s, x))) + p("The grander the City, the more they will ask.") }; }
  if (what === "haul") { const l = R.loot(s, x, ME), more = wide("raids", habitsOf(s, ME)), city = x.tier === "city", want = (city ? x.bar * W.raidCityGold : R.siteOutputNow(s, x) * W.raidOutputTurns) * (1 + more); return { title: "What raiders carry off", body: (city ? line(`Luxury of ${n1(x.bar)}`, `× ${W.raidCityGold}`) : line(`What it makes, ${n1(R.siteOutputNow(s, x))} a turn`, `× ${turns(W.raidOutputTurns)}`)) + (more ? line(wideOf("raids", habitsOf(s, ME)), times(1 + more)) : "") + (l.amount < want - 0.01 ? line(`All the ${l.good} its people have`, n0(l.amount)) : "") + total(GOOD[l.good], n0(l.amount)) + p(x.owner < 0 ? "Nobody else loses it." : "It comes out of their stores and goes into yours.") }; }
  // After some turns of waiting
  const t = Number(c), ids = b.split("+").map(Number), mine = s.armies.filter((a) => ids.includes(a.id)).map((a) => R.encamped(s, a, x.key)), y = mine.length ? R.siegeSteps(s, mine, x, Math.max(0, t))[t] : undefined;
  if (!y) return null;
  return { title: t ? `After ${turns(t)} of siege` : "Storming it today", body: line("Its stores", num(pct(y.stores), `calc:hunger:${y.stores}`)) + line("Their strength, weakened by hunger", n1(y.defence)) + line(mine.length > 1 ? "Your armies' Unity, the lowest" : "Your army's Unity", num(n0(y.unity), `calc:umult:${y.unity}`)) + line("Your strength", n1(y.attack)) + total("Your chance to win", pct(y.chance)) + p("If nobody comes to help either side. Hunger wears them down, and waiting wears you down.") };
}

export function working(s: GameState, what: string, args: string[]): Tip | null {
  const [arg, b = "", c = ""] = args, c0 = c, x = s.sites[arg] as Site | undefined, v = Number(arg);
  const army = s.armies.find((y) => String(y.id) === arg);
  switch (what) {
    // ----- plain formulas, by value -----
    case "emult": return { title: "What Extraction adds", body: line("To start with", "1") + line(`${n1(v)} ÷ ${C.extraction.linear}`, `+${n2(v / C.extraction.linear)}`) + line(`${n1(v)} × ${n1(v)} ÷ ${n0(C.extraction.square)}`, `+${n2((v * v) / C.extraction.square)}`) + total("Output is multiplied by", n2(F.extractionMultiplier(v))) + p("The last part counts Extraction twice, so the final stretch pays best. That is the temptation to stay.") };
    case "umult": return { title: "What Unity adds", body: line("To start with", "1") + line(`${n1(v)} ÷ ${C.army.unityLinear}`, `+${n2(v / C.army.unityLinear)}`) + line(`${n1(v)} × ${n1(v)} ÷ ${n0(C.army.unitySquare)}`, `+${n2((v * v) / C.army.unitySquare)}`) + total("Strength is multiplied by", n2(F.armyMultiplier(v))) + p("The last part counts Unity twice, so a close-knit people fight far better than a half-united one.") };
    case "resent": return { title: "Resentment of the garrison", body: line("Resentment", n1(v)) + line("Growth lost for each point", share(1 / C.debt.suppressDivisor)) + total("Unity slowed by", pct(1 - F.growthMultiplier(v))) + line("Forgotten this turn", n1(v - F.drain(v))) + p("Soldiers camped over them, and the people won't stand together with those who sent them. It fades as a debt does, faster as it falls.") };
    case "dmult": return { title: "What the debt holds back", body: line(`Inherited ${b}`, n1(v)) + line("Growth lost for each point", share(1 / C.debt.suppressDivisor)) + total(`${b === "Extraction" ? "Unity" : "Luxury"} slowed by`, pct(1 - F.growthMultiplier(v))) + p(b === "Extraction" ? "It is hard to build a life around spoiled land." : "Parochial loyalty keeps strangers out, and a City lives on newcomers.") };
    case "drain": {
      const at = s.sites[args[3]], who = at && { ...at, tier: c as Tier }, on = c === "city" ? "unityDrain" : "extractionDrain", habits = at ? habitsOf(s, at.owner) : [];
      const f = F.flush(v) * (who ? causes(on, who, habits).reduce((t, q) => t * q.times, 1) : 1) * (who ? R.clearing(s, { ...who, debt: v }) : 1), seep = Math.min(Number(b) || 0, f * C.aquifer.maxSeepShareOfFlush);
      return { title: "How fast the debt drains", body: line("With almost none left", n1(C.debt.flushBase)) + line(`Slowed by ${n1(v)} still there, ÷ ${C.debt.flushDivisor}`, times(1 - v / C.debt.flushDivisor)) + (who ? because(on, who, habits) + R.clearers(s, { ...who, debt: v }).map((q) => line(q.label, times(1 + q.by))).join("") : "") + (seep > 0.05 ? line("Seeping back from the aquifer", `−${n1(seep)}`) : "") + total("Drains this turn", n1(Math.min(v, f - seep))) + p("The more there is, the slower it goes. It speeds up as it clears.") };
    }
    case "billat": return billTip(v, "The gold bill");
    case "trouble": {
      const T = C.threshold, unpaid = c === "1", why = biting(b, args[3] ?? ""), m = why.reduce((t, q) => t * q.times, 1), soft = why.map((q) => line(q.label, times(q.times))).join("");
      return { title: `Trouble, turn ${v} at 100%`, body: line("To start with", n0(T.costBase)) + line(`${turns(v)}, ${T.costPerTurn} each`, `+${n0(T.costPerTurn * v)}`) + soft + total(b === "community" ? "Grain" : "Materials", n0(F.troubleCost(v, m))) + line(`${turns(v)}, ${pct(T.outputCutPerTurn)} each`, pct(T.outputCutPerTurn * v)) + soft + (unpaid ? line("Last turn's cost went unpaid", `+${pct(T.unpaidExtraCut)}`) : "") + total(`Output lost${F.troubleCut(v, unpaid, m) >= T.maxOutputCut ? ", at the most" : ""}`, pct(F.troubleCut(v, unpaid, m))) };
    }
    case "flood": {
      const n = R.turnsToFlood(s.turn), f = C.flood;
      const seen = R.sitesOf(s, ME).some((y) => has("foresight", y)) ? R.floodLevel(s, s.turn + n) : null; return { title: "The next flood", body: line(`Every ${f.period} turns, next at the end of`, `turn ${s.turn + n}`) + (n ? line("From now", turns(n)) : "") + (seen === null ? f.strengths.map((q, i) => line(["Low", "Ordinary", "High"][i] ?? "", `−${q}, ${pct(f.chances[i])} chance`)).join("") : line("Your oracle has seen it", `−${f.strengths[seen]}`)) + p("The same flood reaches every floodplain.") };
    }
    case "found": { const k = R.sitesOf(s, ME).length, road = s.map.hexes[arg] ? R.track(s, ME, arg) : undefined; const poor = !!s.map.hexes[arg]?.spot?.poor, whole = b === "community" ? R.plants(s, ME) : 0; return { title: whole ? "Price of a new Community" : "Price of a new Settlement", body: line("To start with", n0(C.founding.baseCost)) + line(`${k} sites you own, ${C.founding.costPerOwnedSite} each`, `+${n0(C.founding.costPerOwnedSite * k)}`) + (poor ? line("Hard ground", times(C.hardGround.costMult)) : "") + (road ? line(`Supplies from ${road.from.name}`, times(1 + road.by)) : "") + (wide("foundPrice", habitsOf(s, ME)) ? line(wideOf("foundPrice", habitsOf(s, ME)), times(1 + wide("foundPrice", habitsOf(s, ME)))) : "") + (whole ? line("A Community from the first day", times(whole)) : "") + total("Materials", n0(R.priceOf(s, ME, { site: s.map.hexes[arg]?.spot ? arg : undefined, ...(whole ? { as: "community" as const } : {}) }))) }; }
    case "spread": {
      if (!x) return null;
      const r = R.spread(s, x), gone = x.bar * r.share, each = gone / r.to.length;
      if (!r.share) return null;
      return { title: "Where the debt goes", body: line(`${BAR[x.tier]} today`, n1(x.bar)) + line("Written into other books", share(r.share)) + line("Debt moved", n1(gone)) + line(`Split between ${r.to.length} ${r.to.length > 1 ? "places" : "place"}`, `+${n1(each)} each`) + r.to.map((y) => line(y.name, `${n0(y.bar)} to ${n0(Math.min(100, y.bar + each))}`)).join("") + p(`It goes to your other ${TIER[x.tier] === "Settlement" ? "Settlements" : "Communities"} within ${C.peoples.farhavid.spreads.within} hexes that are below 100. With none nearby, this place keeps it all.`) };
    }
    case "obelisk": {
      const o = x && R.obelisk(s, x), O = C.peoples.nebhari.obelisk, n = x?.obelisks ?? 0;
      if (!x || !o) return null;
      return b === "bar" ? { title: "Extraction an obelisk uses", body: line("Any obelisk", n1(O.bar)) + because("hauling", x, []) + total("Extraction", `−${n1(o.bar)}`) + line("Here it would fall to", n1(Math.max(0, x.bar - o.bar))) + p("Everyone who could be working the land is pulling stone.") }
        : { title: "Culture from an obelisk", body: line("The first in a place", n1(O.culture)) + (n ? line(`${n} here already, ${O.less} less for each`, `−${n1(O.less * n)}`) : "") + total("Culture, at once", n1(Math.max(0, o.culture))) + p("One obelisk is a wonder. The third is scenery.") };
    }
    case "ruin": return { title: "Repairing a sacked City", body: line("Turns of repairs", String(K.repairTurns)) + line("Materials each", `× ${K.repairCost}`) + (s.sites[b] ? becauseOf(s, "repairCost", s.sites[b]) : "") + (s.sites[b] && R.repairCost(s, s.sites[b]) !== K.repairCost ? line("So each turn costs", n1(R.repairCost(s, s.sites[b]))) : "") + total("Materials in all", n0(K.repairTurns * (s.sites[b] ? R.repairCost(s, s.sites[b]) : K.repairCost))) + (v ? line("Still to go", turns(v)) : "") + p("A turn when its owner can't pay doesn't count. Afterwards its Luxury starts again from zero.") };

    // ----- a site -----
    case "output": return x && x.tier !== "city" ? outputTip(s, x, `What ${x.name} makes`) : null;
    case "outputafter": return x && x.tier !== "city" ? outputTip(s, taken(x), `What ${x.name} would make for you`) : null;
    case "first": { const h = s.map.hexes[arg]?.spot; if (!h) return null; const e = Number(b), cut = c ? 0 : R.pollutionCut(s, arg); return { title: `Output at ${e} Extraction`, body: line("Any Settlement", n1(C.extraction.baseOutput)) + line(`Extraction at ${e}`, num(times(F.extractionMultiplier(e)), `calc:emult:${e}`)) + because("output", R.seedling(s, ME, arg, e), habitsOf(s, ME)) + (h.poor ? line("Hard ground", times(C.hardGround.output)) : "") + (cut > 0.005 ? line("Pollution", num(times(1 - cut), `calc:dirt:${arg}`)) : "") + total("A turn", `${n1(R.prospect(s, ME, arg, e, !!c))} ${C.siteTypes[h.type].good}`) }; }
    case "growth": {
      if (!x) return null;
      const seep = x.tier === "settlement" ? R.seepInto(s, x.key) : 0, tm = C.siteTypes[x.type].extractionGrowthMult, cap = x.tier === "city" ? Infinity : Math.max(0, F.ceiling(x) - x.bar), ups = R.lifts(s, x), g = F.growthOf(x, habitsOf(s, x.owner)) + seep + ups.reduce((t, u) => t + u.amount, 0), top = F.ceiling(x);
      return { title: `${BAR[x.tier]} growth`, body: line(`Any ${TIER[x.tier]}`, n1(growthRow(x))) + (x.tier === "settlement" && tm !== 1 ? line(TYPE[x.type], times(tm)) : "") + (x.fief ? line("Granted to an army, which takes all it can", times(C.peoples.toghrani.grants.growth)) : "") + becauseOf(s, `${BAR[x.tier].toLowerCase() as "unity"}Growth`, x) + (x.tier !== "settlement" && x.debt > 0 ? line(`Debt of ${n0(x.debt)}`, num(times(F.growthMultiplier(x.debt)), `calc:dmult:${x.debt}:${debtName(x)}`)) : "") + (x.tier === "community" && x.resent ? line(`Resentment of ${n0(x.resent)}`, num(times(F.growthMultiplier(x.resent)), `calc:resent:${x.resent}`)) : "") + (seep > 0.05 ? line("From the aquifer", num(signed(seep, n1), `calc:seep:${x.key}`)) : "") + ups.map((u) => line(u.label, signed(u.amount, n2))).join("") + (g > cap ? line(`Room left below ${n0(top)}`, n1(cap)) : "") + total("A turn", n1(Math.min(g, cap))) };
    }
    case "culture": return x?.tier === "city" ? cultureTip(s, x, `Culture from ${x.name}`) : null;
    case "cultureafter": return x?.tier === "city" ? cultureTip(s, taken(x), `Culture from ${x.name} under you`, true) : null;
    case "bill": return x?.tier === "city" ? billTip(x.bar, `The bill for ${x.name}`, x, s) : null;
    case "billafter": return x?.tier === "city" ? billTip(taken(x).bar, `The bill for ${x.name} under you`, taken(x), s) : null;
    case "defunded": return x?.tier === "city" ? { title: `${x.name}, defunded`, body: line("Full bill", num(n1(R.billOf(s, x)), `calc:bill:${x.key}`)) + line("Share you pay", `× ${pct(C.defund.payShare)}`) + becauseOf(s, "defundShare", x) + total("Gold", n1(R.billOf(s, x) * R.defundShare(s, x))) } : null;
    case "rate": return x?.tier === "city" ? { title: "The price of its Culture", body: line("Bill", num(`${n1(R.billOf(s, x))} gold`, `calc:bill:${x.key}`)) + line("Culture", `÷ ${num(n1(R.cultureOf(s, x)), `calc:culture:${x.key}`)}`) + total("Gold for each", n1(R.billOf(s, x) / Math.max(0.001, R.cultureOf(s, x)))) + p("It gets dearer as Luxury rises, which is why two young Cities cost less than one old one.") } : null;
    case "outlook": {
      if (x?.tier !== "city") return null;
      const o = cityOutlook(s, x.key), n = Math.min(C.forecast.cityWindow, C.match.turns - s.turn + 1), add = (y: number[]) => y.slice(0, n).reduce((t, z) => t + z, 0);
      return { title: `${x.name}, turn by turn`, body: [...new Set([0, 1, 2, 3].map((i) => Math.round(((n - 1) * i) / 3)))].map((t) => line(`Turn ${s.turn + t}`, `${n1(o.cultures[t])} for ${n1(o.bills[t])} gold`)).join("") + total(`All ${turns(n)}`, `${n0(add(o.cultures))} for ${n0(add(o.bills))} gold`) + p("If its Luxury goes on growing as it does now and every bill is paid.") };
    }
    case "defence": return !s.map.hexes[arg] || (!x && !R.armyAt(s, arg)) ? null : { title: x ? `Defence of ${x.name}` : `The ${esc(R.armyAt(s, arg)!.name)} on the defence`, body: defenceRows(s, arg, b === "raid") };
    case "hunger": return { title: "What hunger does to a defence", body: line("Even a starving place keeps", pct(W.wallsEmpty)) + line(`The rest, as full as its stores, ${pct(v)}`, `+${pct((1 - W.wallsEmpty) * v)}`) + total("Defence is multiplied by", n2(W.wallsEmpty + (1 - W.wallsEmpty) * v)) + p("Hungry people can't man a wall for long, and neither can a hungry garrison.") };
    case "walls": {
      if (!x) return null;
      const r = R.ramparts(s, x), cap = r.by !== r.full;
      return { title: `The walls of ${x.name}`, body: line(`Any ${TIER[x.tier]}`, n1(SD[x.tier])) + r.parts.map((q) => line(q.label, `${q.by < 0 ? "−" : "+"}${pct(Math.abs(q.by))}`)).join("") + (cap ? line(r.full > 0 ? "Walls can only be raised so far" : "Walls can only be ruined so far", `${r.by < 0 ? "−" : "+"}${pct(Math.abs(r.by))}`) : "") + (r.parts.length ? line(r.parts.length > 1 ? "All of that together" : "So", times(1 + r.by)) : "") + (x.tier === "community" ? line(`Its people's Unity, ${n0(x.bar)}%`, num(times(F.armyMultiplier(x.bar)), `calc:umult:${x.bar}`)) : x.wreck ? line("In ruins", times(0.5)) : "") + total("Strength", n1(R.siteDefence(s, x))) };
    }
    case "dirt": {
      if (!s.map.hexes[arg]?.spot) return null;
      const src = R.pollutionSources(s, arg), all = src.reduce((t, q) => t + q.cut, 0), cut = R.pollutionCut(s, arg);
      const SAY = { wall: "a wall around the water", garden: "gardens that drink the water", fumes: "its fumes" } as Record<string, string>, keep = R.shielded(s, arg);
      return { title: "Lost to pollution", body: src.map((q) => { const y = s.sites[q.from], e = R.extractionIn(y); return line(SAY[q.via] ? `${y.name}, ${SAY[q.via]}` : q.via === "aquifer" ? `${y.name}, ${n0(e)} at ${share(C.aquifer.cityCultureCutPerPoint)} each` : `${y.name}, ${n0(e - F.foulsFrom(y, habitsOf(s, y.owner)))} above ${n0(F.foulsFrom(y, habitsOf(s, y.owner)))} at ${share(C.pollution.cutPerPoint * mod("foul", y, []))} each${soft(s, x, q.from) < 0.995 ? `, eased to ${pct(soft(s, x, q.from))} by ${names(s, q.from)}` : ""}`, share(q.cut)); }).join("") + (all > C.pollution.maxCut + 1e-9 ? line("The most it can lose", pct(C.pollution.maxCut)) : "") + (x && keep < 0.995 ? because("fouledBy", x, []) + (R.realm(s, x.owner, "cleanAll") < 0 ? line("Water Engineers’ College", times(Math.max(0, 1 + R.realm(s, x.owner, "cleanAll")))) : "") : "") + total("Lost", pct(cut)) };
    }
    case "harm": { if (!x) return null; const e = R.extractionIn(x), over = e - F.foulsFrom(x, habitsOf(s, x.owner)), per = C.pollution.cutPerPoint * mod("foul", x, []), ease = R.easing(s, x); return { title: "What it does to its neighbours", body: line(`Extraction in the ground`, n1(e)) + line(`Above ${n0(F.foulsFrom(x, habitsOf(s, x.owner)))}`, n1(over)) + line("For each point", `× ${share(per)}`) + total("Each neighbour loses", pct(over * per)) + (ease < 1 ? byCustom("foul", s, x, e / 100).map(causeRow).join("") + total("Each neighbour of its own people loses", pct(over * per * ease)) : "") }; }
    case "seep": {
      const a = s.map.hexes[arg]?.spot?.aquifer;
      if (a === undefined) return null;
      return { title: "Seeping from the aquifer", body: Object.values(s.sites).filter((y) => y.key !== arg && s.map.hexes[y.key].spot!.aquifer === a && R.extractionIn(y) > 0).map((y) => line(`${y.name}, ${n0(R.extractionIn(y))} at ${share(C.aquifer.seepPerPoint)}${causes("draws", y, []).map((c) => `, ${times(c.times)} for its ${c.label}`).join("")}`, `+${n1(R.seepFrom(y))}`)).join("") + total("Extraction a turn", `+${n1(R.seepInto(s, arg))}`) };
    }
    case "vein": {
      if (!x) return null;
      const c = causes(b === "gold" ? "sideGold" : b === "grain" ? "sideGrain" : "sideMaterials", x, habitsOf(s, x.owner))[Number(c0) || 0], out = R.siteOutputNow(s, x);
      if (!c) return null;
      const more = c.kind === "land" && b === "gold" ? mod("vein", x) : 1;
      const grown = c.e.fades ? `Left at ${n0(x.bar)}% Extraction` : c.e.from !== undefined ? `Grown from ${c.e.from}% to 100%, now ${n0(x.bar)}%` : c.e.grows ? `Grown with its bar, ${n0(x.bar)}%` : "";
      return { title: c.label, body: line(`What ${x.name} makes`, num(n1(out), `calc:output:${x.key}`)) + line(`Share made again${grown ? ", at most" : ""}`, `× ${pct(c.by)}`) + (grown ? line(grown, times(c.at)) : "") + (more !== 1 ? because("vein", x, []) : "") + total(GOOD[b as Good], n1(out * c.by * c.at * more)) + (c.e.fades ? p("The best ore lies near the surface, so this fades evenly to nothing at 100% Extraction.") : c.e.from !== undefined ? p(`The good stone lies deep: nothing comes up until ${c.e.from}% Extraction.`) : "") };
    }
    case "crossing": {
      const c = x && causes("crossing", x, [])[0];
      if (!x || !c) return null;
      const ys = R.tradingWith(s, x), raw = c.by * c.at * ys.length, cap = R.crossingCap(x);
      return { title: "Caravan trade", body: line(`Other sites of its people within ${C.land.crossingRange} hexes`, String(ys.length)) + line("Gold for each, at most", `× ${c.by}`) + line(`Grown with its bar, ${n1(x.bar)}`, `× ${n2(c.at)}`) + (raw > cap ? line("The most it can bring", n1(cap)) : "") + total("Gold a turn", n1(Math.min(cap, raw))) + (ys.length ? p(`It trades with ${ys.map((y) => y.name).join(", ")}.`) : "") };
    }
    case "build": {
      if (!x || !(b in BUILDINGS)) return null;
      const id = b as BuildingId, d = plan(id), more = R.repeated(x, id);
      return { title: `Price of ${d.name}`, body: line("Anywhere else", n0(d.cost)) + becauseOf(s, "buildCost", x) + (id === "monument" ? becauseOf(s, "monumentCost", x) : "") + (more !== 1 ? line("Not the first one here", times(more)) : "") + total(`${GOOD[d.good]}, over ${turns(d.turns)}`, n0(R.buildCost(s, x, id))) };
    }
    case "boon": {
      if (!x || !(b in BUILDINGS)) return null;
      const id = b as BuildingId, e = plan(id).effects.filter((y) => y.on === "now")[Number(c)] as Fx | undefined, g = R.boons(s, x, id)[Number(c)];
      if (!e || !g) return null;
      return { title: `What ${plan(id).name} gives here`, body: line(e.per ? "For each" : "Anywhere else", n1(e.by)) + (g.n !== null ? line(COUNTING[e.per!.of], `× ${g.n}`) : "") + (id === "monument" ? because("monumentCulture", x, []) : "") + (e.cap !== undefined && e.by * (g.n ?? 1) > e.cap ? line("The most it can give", n1(e.cap)) : "") + total("Culture, once", n1(g.amount)) + p("It counts once, on the turn it is finished.") };
    }
    case "work": {
      const w = x?.works?.find((y) => y.id === b), d = w && plan(w.id);
      return x && w && d ? { title: `Building ${d.name}`, body: line("The whole price", num(`${n1(w.cost)} ${d.good}`, `calc:build:${x.key}:${w.id}`)) + line("Paid over", turns(w.turns)) + line("Paid so far", n1(w.paid)) + total(`${GOOD[d.good]} this turn`, n1(installment(w))) + p("If you can't pay, the work waits. Nothing is lost.") } : null;
    }
    case "upkeep": return x ? { title: "Keeping its buildings up", body: line(`Materials for each ${TIER[x.tier]} building`, String(C.slots.upkeep[x.tier])) + line("Buildings", `× ${x.buildings.length}`) + total("Materials a turn", n1(C.slots.upkeep[x.tier] * x.buildings.length)) + p("If it isn't paid, none of them work until it is. What old buildings left behind never needs paying for.") } : null;
    case "dig": { const n = Number(arg), cost = s.map.canals[n] && R.digCost(s, n), k = s.map.canals[n] ? R.dug(s, n) : 0, m = Math.pow(C.digging.more, k); return cost ? { title: "The price of digging", body: line("The first hex", `${C.digging.gold} gold, ${C.digging.materials} materials`) + (k ? line(`${k} dug already, × ${C.digging.more} for each`, times(m)) : "") + total("This hex", `${n1(cost.gold)} gold, ${n1(cost.materials)} materials`) + p("Each canal has its own price, and it rises because the water has to be led farther from the river.") } : null; }
    case "envoy": case "rep": {
      if (!s.powers) return null;
      const T = C.powers, drifting = (w: Power) => { const r = PW.reputation(s, w, ME); return Math.abs(PW.drift(r) - r) > 0.001 ? line(`Next turn, drifting towards ${T.rep.start}`, n1(PW.drift(r))) : ""; };
      if (what === "envoy") { const next = PW.nextVisit(s.turn), w = next === null ? null : PW.envoyOn(next)!; return { title: "The two powers", body: PW.POWERS.map((q) => line(`What ${POWER[q]} thinks of you`, num(`${n1(PW.reputation(s, q, ME))} of 100`, `calc:rep:${q}`))).join("") + (w !== null ? line(`Next envoy, from ${POWER[w]}`, next === s.turn ? "here now" : `turn ${next}`) : "") + (s.turn <= T.ends ? line(s.turn < T.lands ? "They land" : "They go home after", `turn ${s.turn < T.lands ? T.lands : T.ends}`) : "") + p(s.turn < T.lands ? "Open this to see whom they dislike, and to make an offer when an envoy is here." : "Open this to see where their armies are and whom they came for.") }; }
      const w = Number(arg) as Power, past = s.powers.visits.filter((y) => y.power === w);
      return { title: `What ${POWER[w]} thinks of you`, body: line("Everybody starts at", n1(T.rep.start)) + past.map((y) => line(`Turn ${y.turn}, you offered ${y.bids[ME]} gold and came ${y.rank[ME] ? `in place ${y.rank[ME]}` : "nowhere"}`, signed(y.change[ME]))).join("") + total("Now", n1(PW.reputation(s, w, ME))) + drifting(w) + p(`It lies between 0 and 100, and drifts ${T.rep.drift} a turn back towards ${T.rep.start}, which is why the sum above isn't exact. What the places are worth:`) + ladder(s.players.filter((q) => q.alive).length) };
    }
    case "grudge": {
      if (!s.powers) return null;
      const w = Number(arg) as Power, D = C.powers.dislike, g = PW.grudges(s, w).find((y) => y.player === Number(b)), q = g && s.players[g.player];
      if (!g || !q) return null;
      const lux = PW.splendour(s, q.id), most = Math.max(1, ...s.players.filter((y) => y.alive).map((y) => PW.splendour(s, y.id)));
      return { title: `Why ${POWER[w]} dislikes ${q.id === ME ? "you" : `the ${esc(q.name)}`}`, body: line(`Reputation of ${n1(PW.reputation(s, w, q.id))}, ${D.rep} for each point below 100`, signed(g.rep)) + line(`Showing off: ${n1(lux)} Luxury, where the richest has ${n1(most)}`, signed(g.rich)) + line(PW.inHalf(s, w, q.id) ? "Living close to them" : "Living in the far half", signed(g.near)) + total("Dislike", n1(g.total)) + p(`Wealth counts for at most ${D.rich}, and closeness for at most ${D.near}. To be singled out, a people must be ${D.clear} points more disliked than the rest.`) };
    }
    case "hired": { const T = C.powers.hire; return { title: "Hired soldiers", body: line("Any army", n1(C.army.baseStrength)) + line(`Unity at ${T.unity}%`, num(times(F.armyMultiplier(T.unity)), `calc:umult:${T.unity}`)) + total("Strength", n1(C.army.baseStrength * F.armyMultiplier(T.unity))) + p("They arrive whole, and the road doesn't tire them.") }; }
    case "race": return { title: "Culture so far", body: [...s.players].sort((m, n) => n.culture - m.culture).map((q, i) => line(`${i + 1}. ${q.id === ME ? "You" : esc(shortName(q))}${q.alive ? "" : ", gone"}`, num(n1(q.culture), `calc:total:${q.id}`))).join("") };
    case "strip": return x?.tier === "city" ? { title: `What the palaces of ${x.name} would fetch`, body: line("Luxury", n1(x.bar)) + line("Lost", `${pct(C.crisis.strip.share)}`) + line("Luxury stripped", n1(x.bar * C.crisis.strip.share)) + line("Gold for each point", times(C.crisis.strip.gold)) + total("Gold", n1(R.stripGold(x))) } : null;
    case "loan": return x?.loan ? { title: "What the moneylenders want back", body: total("Gold a turn", n1(x.loan.each)) + line("Still to go", turns(x.loan.left)) + p(`They paid a whole bill for you. It is repaid ${extra("lender", x) || BUILDINGS.arcade.effects[0].by} times over, in ${C.slots.lender.turns} equal parts.`) } : null;
    case "half": return x?.tier === "city" ? { title: "What the workshops want", body: line("Its bill", num(n1(R.billOf(s, x)), `calc:bill:${x.key}`)) + line("They want half of it again", times(0.5)) + total("Gold", n1(R.billOf(s, x) / 2)) } : null;
    case "give": {
      const g = x && R.gives(s, x.idle ? { ...x, idle: false } : x)[Number(b)];
      if (!x || !g) return null;
      const e = g.cause.e, unit = g.good === "culture" ? "Culture" : g.good === "ideas" ? "Learning" : GOOD[g.good as Good];
      const body = e.on === "windfall" ? line("At the very most", n1(g.cause.by)) + p("How much is pure luck, and changes every turn.")
        : line(g.n !== null ? "For each" : e.on === "give" ? "To start with" : "Each turn", signed(e.on === "give" ? g.cause.by : g.amount, n2)) + (Math.abs(g.cause.at - 1) > 0.004 ? line(`${g.cause.kind === "legacy" ? "How much of the gift was earned" : e.fades ? "How much is left" : "How much has grown"}`, times(g.cause.at)) : "")
          + (g.n !== null ? line(`${COUNTING[e.per!.of]}${e.per!.within ? ` within ${e.per!.within} hexes` : ""}`, `× ${g.n}`) : "") + (e.cap !== undefined && g.full > e.cap ? line("The most it can give", n1(e.cap)) : "");
      return { title: `${g.cause.label} in ${x.name}`, body: body + total(`${unit} a turn`, signed(g.amount, n2)) };
    }
    case "kin": {
      // One place's own festivals, whoever holds it, or all of yours together.
      const own = (y: Site) => F.kinCulture(y, habitsOf(s, y.owner)), most = C.scoring.kinMost;
      const why = p(`A Community at ${C.scoring.kinFrom}% Unity begins to make a little Culture of its own, up to ${most} a turn at 100%, before any gift of its people.`);
      if (x) return { title: `Festivals in ${x.name}`, body: line(`Unity ${n0(x.bar)}%`, n2(F.kinCulture(x, []))) + causes("festivals", x, habitsOf(s, x.owner)).map((q) => line(q.label, `+${n2(F.kinCulture(x, []) * q.by * q.at)}`)).join("") + total("Culture a turn", n2(own(x))) + why };
      return { title: "Festivals of the kin", body: R.sitesOf(s, ME).filter((y) => own(y) > 0).map((y) => line(`${y.name}, Unity ${n0(y.bar)}%`, num(signed(own(y), n2), `calc:kin:${y.key}`))).join("") + total("Culture a turn", n2(R.ledger(s, ME).kin)) + why };
    }
    case "works": return { title: "Culture from buildings, gifts and birthplaces", body: R.sitesOf(s, ME).flatMap((y) => R.gives(s, y).map((g, i) => ({ g, i, y })).filter(({ g }) => g.good === "culture")).map(({ g, i, y }) => line(`${g.cause.label} in ${y.name}`, num(signed(g.amount, n2), `calc:give:${y.key}:${i}`))).join("") + R.sitesOf(s, ME).filter((y) => R.fameOf(s, y) > 0).map((y) => line(`${y.name}, a birthplace`, num(signed(R.fameOf(s, y)), `calc:fame:${y.key}`))).join("") + R.ledger(s, ME).temples.map((k) => line(`The temple in ${s.sites[k].name}`, num(`+${C.faith.patron.temple.culture}`, `calc:temple:${k}`))).join("") + total("Culture a turn", n2(R.ledger(s, ME).works)) + p("A City that isn't paid makes none of it.") };
    case "fame": {
      const v = x && R.birthOf(s, x), f = C.customs.fame;
      return x && v ? { title: `The birthplace of ${ideaName(v.id)}`, body: (v.takers.length ? line("Another people lives by it", n2(f.first)) : "") + (v.takers.length > 1 ? line(`${v.takers.length - 1} more, ${f.more} each`, `+${n2(f.more * (v.takers.length - 1))}`) : "") + total("Culture a turn", n2(R.fameOf(s, x))) + p("It lasts for the rest of the match, and belongs to whoever holds the place.") } : null;
    }
    case "temple": return x ? { title: `The temple of ${GODS[x.type].replace(/^The/, "the")}`, body: line("Gold a turn", `−${C.faith.patron.temple.gold}`) + total("Culture a turn", `+${C.faith.patron.temple.culture}`) + p("If you are short of gold, it simply goes without, and the Culture stops until you can pay.") } : null;
    case "faithat": return x ? { title: `Faith from ${x.name}`, body: line("Unity", `${n1(x.bar)}%`) + line("Faith for each point", times(C.faith.perUnity)) + total("Faith a turn", n1(F.faith(x))) + p(`A Community makes none below ${C.faith.from}% Unity.`) } : null;
    case "faith": {
      const L = R.ledger(s, ME), cs = R.sitesOf(s, ME).filter((y) => F.faith(y) > 0);
      return { title: "Your Faith", body: (cs.map((y) => line(y.name, num(signed(F.faith(y)), `calc:faithat:${y.key}`))).join("") || p(`Only Communities make Faith, from ${C.faith.from}% Unity. You have none there yet.`)) + total("Next turn", signed(L.faith)) + line("In store", n1(s.players[ME].faith ?? 0)) + line("In store after", n1((s.players[ME].faith ?? 0) + L.faith)) + p("Open Faith to see what it can do.") };
    }
    case "creedprice": { const P = C.faith.found, n = s.creeds?.length ?? 0, holy = !!x?.traits?.includes("holyhill"); return { title: "Price of founding a creed", body: line("The first in the world", n0(P.cost)) + line(`${n} in the world already, ${P.more} each`, `+${n0(P.more * n)}`) + (holy ? line("On a holy hill", times(P.holyhill)) : "") + total("Faith", n0((P.cost + P.more * n) * (holy ? P.holyhill : 1))) }; }
    case "fervour": return x ? { title: `What is left of the creed in ${x.name}`, body: line("Luxury", n1(x.bar)) + line("Nothing is left at", n0(C.faith.creed.emptyAt)) + total("Left", pct(R.zealOf(x))) + p("It is hard to pray beside a fountain. The richer a City grows, the less its creed binds its army, and the slower it spreads from there.") } : null;
    case "hear": {
      const id = b as CustomId;
      if (!x || !C.customs.list[id]) return null;
      const h = I.hearings(s, x).find((y) => y.id === id), had = x.hears?.[id] ?? 0;
      return { title: `${ideaName(id)}, on its way to ${x.name}`, body: (h ? line("Each neighbour who lives by it", n0(C.customs.perTurn)) + line(`${h.from.slice(0, 3).map((y) => y.name).join(", ")}${h.from.length > 3 ? " and others" : ""}`, `${times(h.links)}${h.from.length > h.links ? ", the most that count" : ""}`) + line(`${x.tier === "city" ? "Old Unity" : "Unity"} at ${n1(x.tier === "city" ? x.debt : x.bar)}, so this open to strangers`, times(h.open)) + (h.hears !== 1 ? line("A people who collect Ideas", times(h.hears)) : "") + (h.tells !== 1 ? line("It comes from a people who can't keep a secret", times(h.tells)) : "") + total("A turn", signed(h.rate)) : p("None of its neighbours lives by it now, so it learns no more of it.")) + line("So far, of 100", n1(had)) + p("At 100 its people know it, and yours can live by it.") };
    }
    case "belief": {
      const i = Number(b), K = C.faith.creed, name = s.creeds?.[i]?.name;
      if (!x || !name) return null;
      const h = H.preaching(s, x).find((y) => y.creed === i), had = x.belief?.[i] ?? 0;
      return { title: `${x.name} and ${esc(name)}`, body: (h ? line("From a believing Community at 100% Unity", n0(K.perTurn)) + line(`${h.from.name}, ${h.from.tier === "city" ? `a City at ${n1(h.from.bar)} Luxury` : `at ${n1(h.from.bar)}% Unity`}`, times(h.zeal)) + (h.foreign ? line("It belongs to another people", times(K.foreign)) : "") + (h.settled ? line("It already follows a creed", times(K.settled)) : "") + (h.preacher ? line("A preacher is there", times(C.faith.preach.times)) : "") + total("A turn", signed(h.rate)) : p("Nothing of it reaches this place at the moment.")) + line("So far, of 100", n1(had)) + (h && h.rate > 0 ? line("Left to win, at that pace", turns(Math.max(1, Math.ceil((100 - had) / h.rate - 1e-6)))) : "") + p("Only the most fervent neighbour counts. At 100 the place converts, whether its rulers like it or not.") };
    }
    case "cityarmy": return x ? cityPay(s, x) : null;
    case "loot": return x?.tier === "city" ? { title: "Culture for sacking it", body: plunder(x.bar * K.sackLuxuryLoss, 0, "sack", x.secededFrom !== ME || K.formerOwnerPayout, undefined, x) + p(`An army adds a little more: ${n1(K.culturePerUnity * K.sackPayout * 10)} for every 10 Unity it spends.`) } : null;
    case "fall": return x?.tier === "city" ? { title: "Luxury lost in the fighting", body: line("Luxury now", n1(x.bar)) + line(`Destroyed, ${pct(K.occupyLuxuryLoss)}`, `−${n1(x.bar * K.occupyLuxuryLoss)}`) + total("Luxury you take over", n1(taken(x).bar)) + p("Less Culture a turn than it made before, and a smaller bill.") } : null;
    case "halved": return x ? { title: "Its Unity after the conquest", body: line("Unity now", `${n1(x.bar)}%`) + line("Lost", `−${pct(C.combat.seizedCommunityUnityLoss)} of it`) + total("Unity you take over", `${n1(x.bar * (1 - C.combat.seizedCommunityUnityLoss))}%`) + p("People who have just been conquered don't pull together for their conqueror.") } : null;

    // ----- deciding when to advance -----
    case "path": return pathTip(s, arg, b === "wait", c, args[3] ?? "");
    case "gap": {
      const cmp = x && compare(s, arg), f = ({ culture: "culture", bill: "goldBill", goods: "output", army: "firstArmy" } as const)[b];
      if (!cmp || !f) return null;
      const say = (q: number | null) => (q === null ? "not soon" : b === "army" ? `turn ${s.turn + q}` : n0(q)), i = cmp.now[f], w = cmp.wait[f];
      return { title: "Now against later", body: line("Advance now", num(say(i), `calc:path:${arg}:now:${b}`)) + line(`Wait ${C.forecast.wait} turns`, num(say(w), `calc:path:${arg}:wait:${b}`)) + (i !== null && w !== null ? total("Difference", n0(Math.abs(w - i))) : "") };
    }

    // ----- armies and battle -----
    case "strength": case "pay": case "wear": case "health": case "unity": return army ? armyCalc(s, what, army) : null;
    case "chance": case "keep": case "limp": case "force": case "quarrel": case "take": case "spend": return army ? battleCalc(s, what, army, b, c, args[3] === "1") : null;
    case "fight": return army && s.map.hexes[b] ? { title: `The ${esc(army.name)} in this fight`, body: fightRows(s, army, b, c === "1") + total("In this fight", n1(R.fightStrength(s, army, b, c === "1"))) } : null;
    case "relief": { if (!army || !s.map.hexes[b]) return null; const at = R.fightStrength(s, army, b, true), df = R.defenceAt(s, b); return { title: "Breaking the siege", body: line(`The ${esc(army.name)}`, num(n1(at), `calc:fight:${army.id}:${b}:1`)) + line("The besiegers, in their camp", num(n1(df), `calc:defence:${b}`)) + total("Chance to win", pct(R.winChance(at, df))) + p("As both stand today. Health and Unity change on the way.") }; }
    case "stores": case "camp": case "tribute": case "haul": case "wait": return x ? siegeCalc(s, what, x, b, c) : null;

    // ----- past conquests -----
    case "won": case "left": {
      const q = s.stats.conquests[v];
      if (!q || q.luxury === undefined || q.unity === undefined || (q.kind !== "sack" && q.kind !== "occupy")) return null;
      if (what === "won") return { title: `${q.kind === "sack" ? "The sack" : "The taking"} of ${esc(q.name ?? "a City")}`, body: plunder(q.luxury, q.unity, q.kind, q.culture > 0, q.culture / Math.max(0.001, F.conquestCulture(q.luxury, q.unity))) };
      return { title: "Unity left after the fight", body: line("Before", n1(q.before ?? 0)) + line(q.kind === "sack" ? `Spent on a sack, ${pct(K.sackUnityLoss)}` : "Spent on taking it", `−${n1(q.unity)}`) + total("Left", n1((q.before ?? 0) - q.unity)) };
    }

    // ----- food and the market -----
    case "meal": {
      if (!x) return null;
      const left = starving(s, x) ? R.ledger(s, ME).expenses.find((l) => l.hex === x.key && l.label.endsWith(" people"))?.amount ?? 0 : null, short = left === null ? "" : line("All there is left this turn", n1(left));
      if (x.tier !== "city") return { title: `What ${x.name} eats`, body: total("Grain a turn", n1(R.mealOf(s, x))) + short + p("Every Community eats the same.") };
      return { title: `What ${x.name} eats`, body: line("Any City", n1(C.food.cityBase)) + line(`Luxury ${n1(x.bar)} × ${n1(x.bar)} ÷ ${C.food.luxurySquare}`, `+${n1((x.bar * x.bar) / C.food.luxurySquare)}`) + becauseOf(s, "appetite", x) + total("Grain a turn", n1(R.mealOf(s, x))) + short + p(`A rich City draws crowds and grows nothing itself, so it needs a countryside. At ${n0(x.bar + 20)} Luxury it would eat ${n1(R.mealOf(s, { ...x, bar: x.bar + 20 }))}.`) };
    }
    case "spoil": { const L = R.ledger(s, ME), before = L.after.grain + L.spoiled; return { title: "Spoiled in store", body: line("Grain left over this turn", n1(before)) + line(`Above ${C.food.storeLimit}`, n1(Math.max(0, before - C.food.storeLimit))) + line("Share that rots", `× ${pct(C.food.spoilage)}`) + total("Lost", n1(L.spoiled)) + p("Grain can't be hoarded for ever. Eat it, trade it, or grow something else.") }; }
    case "price": {
      if (arg !== "grain" && arg !== "materials") return null;
      const g = R.glut(s, arg), level = F.priceLevel(g), one = C.trade.surplusPerGold;
      return { title: `The price of ${arg}`, body: line("Normally, for 1 gold", n1(one)) + line(g >= 0 ? "Sold lately and not yet used up" : "Bought lately and not yet replaced", n0(Math.abs(g))) + line("Price against normal", pct(level)) + total("You sell, for 1 gold", n1(one / level)) + total("You buy, for 1 gold", n1(one / level / R.markup(s, ME))) + p(`Every ${C.trade.halving} sold halves the price and every ${C.trade.halving} bought doubles it, whoever does it. ${pct(C.trade.recovery)} of the change wears off each turn.`) };
    }
    case "sell": case "buy": {
      if (arg !== "grain" && arg !== "materials") return null;
      const n = Number(b), g = R.glut(s, arg), sell = what === "sell", hag = sell ? R.haggling(s, ME) : 0, gold = sell ? R.saleGold(s, arg, n, ME) : R.buyGold(s, arg, n, ME), m = sell ? 1 : R.markup(s, ME), one = C.trade.surplusPerGold / m;
      const end = sell ? g + n : g - n;
      return { title: `${sell ? "Selling" : "Buying"} ${n0(n)} ${arg}`, body: line("First ones, for 1 gold", n1(one / F.priceLevel(g))) + line("Last ones, for 1 gold", n1(one / F.priceLevel(end))) + (hag ? line([R.realm(s, ME, "sellPrice") > 0 ? "Better markets in your Cities" : "", wideOf("sellPrice", habitsOf(s, ME)), R.dealOf(s, ME, 0)?.kind === "trade" ? "Trade with the West" : ""].filter(Boolean).join(", and "), times(1 + hag)) : "") + total(sell ? "Gold you get" : "Gold you pay", n1(gold)) + line("Average, for 1 gold", n1(n / Math.max(0.001, gold))) + p(sell ? "Each one you sell lowers the price of the next, for you and your rivals. Selling a little each turn pays better." : "Each one you buy raises the price of the next, for you and your rivals.") };
    }
    case "store": {
      if (arg !== "gold" && arg !== "grain") return null;
      const o = treasury(s, ME, arg), last = o.turns.length - 1, i = o.behind === null ? last : o.turns.indexOf(o.behind);
      const at = [...new Set([0, Math.round(i / 2), i, Math.round((i + last) / 2), last])].sort((y, z) => y - z);
      return { title: `Where your ${arg} is heading`, body: at.map((t) => line(`Turn ${o.turns[t]}: +${n0(o.income[t])} −${n0(o.costs[t])}`, `${n0(o.stores[t])} in store`)).join("")
        + (o.behind !== null ? total("Costs more than it brings in", o.behind === s.turn ? "this turn" : `from turn ${o.behind}`) : "") + (o.dry !== null ? total("Runs out", o.dry === s.turn ? "this turn" : `turn ${o.dry}`) : "")
        + p("If you change nothing: every bar grows as it does now, floods are ordinary, and you neither trade, build, found nor advance.") };
    }

    // ----- stores and the score -----
    case "good": {
      const g = arg as Good, L = R.ledger(s, ME), pick = (ls: R.Line[], sign: 1 | -1) => ls.filter((l) => l.good === g).sort((y, z) => z.amount - y.amount).map((l) => ({ label: esc(l.label), v: sign * l.amount, key: lineKey(s, l, sign) }));
      if (!GOOD[g]) return null;
      const all = [...pick(L.income, 1), ...pick(L.expenses, -1)], shown = all.slice(0, 8);
      return { title: `${GOOD[g]} next turn`, body: line("In store", n1(s.players[ME].goods[g])) + (shown.map((l) => line(l.label, l.key ? num(signed(l.v, n1), l.key) : signed(l.v, n1))).join("") || p("Nothing in or out.")) + (all.length > 8 ? line(`${all.length - 8} more, in the ledger`, signed(all.slice(8).reduce((t, l) => t + l.v, 0), n1)) : "") + total("In store after", n1(L.after[g])) };
    }
    case "score": {
      const L = R.ledger(s, ME), cs = R.sitesOf(s, ME).filter((y) => y.tier === "city");
      return { title: "Your Culture", body: (cs.map((y) => line(y.name, L.cityPay[y.key] === "full" || L.cityPay[y.key] === "lent" ? num(signed(R.cultureOf(s, y) * R.siegeShare(s, y) * (L.hungry.includes(y.key) ? C.food.hungryCulture : 1), n1), `calc:culture:${y.key}`) : y.wreck ? "in ruins" : "unpaid, 0")).join("") || p(L.culture > 0 ? "You have no City yet." : "You have no City yet, so you make none.")) + (L.kin > 0.004 ? line("Festivals in Communities", num(signed(L.kin, n2), "calc:kin:")) : "") + (Math.abs(L.works) > 0.004 ? line("Buildings, gifts and birthplaces", num(signed(L.works, n2), "calc:works:")) : "") + total("Next turn", signed(L.culture, n1)) + line("So far", num(n0(s.players[ME].culture), `calc:total:${ME}`)) };
    }
    case "ideas": {
      const L = R.ledger(s, ME), cs = R.sitesOf(s, ME).filter((y) => y.tier === "city" && !y.wreck);
      return { title: "Your Learning", body: (cs.map((y) => line(`${y.name}, Luxury ${n1(y.bar)} ÷ ${n0(1 / C.luxury.ideasPerLuxury)}`, L.cityPay[y.key] === "full" || L.cityPay[y.key] === "lent" ? signed(F.ideas(y, habitsOf(s, ME)), n2) : "unpaid, 0") + becauseOf(s, "ideas", y) + (extra("ideasFromUnity", y) > 0 ? line(`House of Translation, ${n1(F.loosened(y, habitsOf(s, ME)))} old Unity let go`, signed(extra("ideasFromUnity", y) * F.loosened(y, habitsOf(s, ME)), n2)) : "")).join("") || p("Only Cities make Learning, and you have none yet.")) + total("Next turn", signed(L.ideas, n1)) + line("In store", n1(s.players[ME].ideas)) + line("In store after", n1(s.players[ME].ideas + L.ideas)) + p("It pays for changing an Idea you live by, and for teaching one to a second place. Open Ideas to see them.") };
    }
    case "total": {
      const q = s.players[v];
      if (!q) return null;
      const wins = s.stats.conquests.map((w, i) => ({ w, i })).filter(({ w }) => w.owner === v && w.culture > 0 && w.luxury !== undefined).slice(-5);
      const sm = q.small ?? { songs: 0, kin: 0, works: 0 }, rest = sm.songs + sm.kin + sm.works, bit = (t: string, v: number) => (v > 0.5 ? line(t, `+${n0(v)}`) : "");
      const other = q.cultureFromConquest - wins.reduce((t, { w }) => t + w.culture, 0);
      return { title: v === ME ? "Your Culture so far" : `Culture of the ${esc(q.name)} so far`, body: line("Made by Cities", n0(q.culture - q.cultureFromConquest - rest)) + bit(s.creeds ? "Buildings, gifts, birthplaces and faith" : "Monuments, buildings and gifts", sm.works) + bit("Festivals in Communities", sm.kin) + bit("Songs of armies come home", sm.songs) + wins.map(({ w, i }) => line(`${w.kind === "sack" ? "Sacked" : "Took"} ${esc(w.name ?? "a City")}, turn ${w.turn}`, num(`+${n0(w.culture)}`, `calc:won:${i}`))).join("") + (other > 0.5 ? line(wins.length ? "Other conquests" : "Won by conquest", `+${n0(other)}`) : "") + total("Culture", n0(q.culture)) };
    }
    default: return null;
  }
}

/** Where one line of the ledger gets its figure. */
export function lineKey(s: GameState, l: R.Line, sign: 1 | -1): string {
  if (l.key) return l.key;
  const x = l.hex ? s.sites[l.hex] : undefined;
  const a = s.armies.find((y) => y.name === l.label && y.hex === l.hex);
  if (l.label === "Spoiled in store") return "calc:spoil";
  if (sign < 0 && l.label.endsWith(" people")) return `calc:meal:${l.hex}`;
  if (sign < 0 && a) return `calc:pay:${a.id}`;
  if (!x) return "";
  if (sign > 0) return `calc:output:${x.key}`;
  if (l.label.endsWith(" rebuilding")) return `calc:ruin:${x.wreck}:${x.key}`;
  if (l.label.endsWith("(put off)")) return "";
  if (x.tier === "city") return `calc:${l.label.endsWith("(defunded)") ? "defunded" : "bill"}:${x.key}`;
  return troubleKey(s, x);
}
