import type { Answer } from "../buildings.ts";
import { STORIES, type Story } from "../stories.ts";
import { CONFIG as C } from "../config.ts";
import { advanced, bynameOf, cardDue, cardOf, storiesFor, fullName, leaves, offerFor, plan, whyNotBuild, work, IDS } from "./build.ts";
import * as I from "./ideas.ts";
import * as W from "./powers.ts";
import { POWER_NAME } from "./powers.ts";
import { baggage, campaign, depart, land } from "./invasion.ts";
import * as H from "./faith.ts";
import { biters, causes, extra, GODS, habitsOf, has, keepsGod, LEGACY, mod, wide } from "./effects.ts";
import * as F from "./formulas.ts";
import { distance, neighbours } from "./hex.ts";
import { generateMap } from "./map.ts";
import { armyName, PEOPLES, placeName } from "./names.ts";
import { next } from "./rng.ts";
import * as R from "./rules.ts";
import type { Action, Army, BuildingId, CardId, Choice, EventKind, Flow, GameState, HexKey, PeopleId, Personality, Prize, Site, Visit, Way } from "./types.ts";

const NO_FLOW: Flow = { grown: 0, eaten: 0, spoiled: 0, hungry: 0, sold: 0, spent: 0, bills: 0, gold: 0 };
export interface Setup { seed: number; players: { human: boolean; personality: Personality; name?: string; people?: PeopleId }[];
  /** Leaves out gods, Faith and creeds, as the tutorial does. */
  plain?: boolean }

export function newGame({ seed, players, plain }: Setup): GameState {
  if (![2, 3, 4, 6, 8].includes(players.length)) throw new Error("2, 3, 4, 6 or 8 players");
  const who = players.flatMap((p) => p.people ?? []);
  if (new Set(who).size < who.length) throw new Error("each people can play once");
  const rng = { rng: seed | 0 };
  const map = generateMap(rng, players.length, plain ? 3 : undefined);
  const s: GameState = {
    seed, rng: rng.rng, turn: 1, map,
    players: players.map((p, id) => ({
      id, name: p.name ?? (p.people ? C.peoples[p.people].name : PEOPLES[id]), human: p.human, personality: p.personality, ...(p.people ? { people: p.people } : {}),
      goods: { ...C.match.startingGoods }, culture: 0, cultureFromConquest: 0, ideas: 0, ...(plain ? {} : { faith: 0 }), small: { songs: 0, kin: 0, works: 0 }, alive: true,
    })),
    sites: {}, armies: [], nextArmyId: 1, events: [], history: [],
    stats: { advances: [], conquests: [], secessions: [], cityTurns: players.map(() => 0), forcedTurns: players.map(() => 0), unpaidTurns: players.map(() => 0), flow: players.map(() => ({ ...NO_FLOW })) },
    market: { grain: 0, materials: 0 }, invented: [], ...(plain ? {} : { creeds: [] }), ...(map.sides && !plain ? { powers: W.openPowers(players.length) } : {}),
    over: false, winner: null,
  };
  map.starts.forEach((keys, p) => keys.forEach((k) => { addSite(s, k, p).bar = C.match.startingExtraction; }));
  for (const k of map.open ?? []) {
    const x = addSite(s, k, -1);
    Object.assign(x, { tier: "city", bar: C.map.big.openCity }); x.offer = offerFor(s, x);
  }
  for (const pl of s.players) {
    const old = R.capitalOf(s, pl.id);
    if (!old) continue;
    // The free spot nearest to all it starts with, and nearer to that than to anybody else's.
    const from = (k: HexKey, p: number) => map.starts[p].reduce((t, q) => t + distance(k, q), 0);
    const k = Object.keys(map.hexes).filter((q) => map.hexes[q].spot && !map.hexes[q].spot!.poor && !s.sites[q]).sort((a, b) => from(a, pl.id) - from(b, pl.id) || a.localeCompare(b))[0];
    const x = addSite(s, k, pl.id);
    Object.assign(x, { tier: "city", bar: old.luxury, legacies: [{ id: "oldcapital", at: 1 }] });
    x.byname = bynameOf(x); x.offer = offerFor(s, x);
    pl.goods.gold += old.gold;
  }
  return s;
}

function addSite(s: GameState, k: HexKey, owner: number): Site {
  const used = new Set(Object.values(s.sites).map((x) => x.name)), { type, traits, poor } = s.map.hexes[k].spot!;
  const x: Site = {
    key: k, name: placeName(s, used), type, ...(traits ? { traits: [...traits] } : {}), ...(poor ? { poor } : {}), tier: "settlement", owner, ...(s.creeds ? { god: true } : {}),
    bar: 0, debt: 0, trouble: 0, unpaid: false, buildings: [], defunded: false, cooldown: 0, lastPay: null, wreck: 0, secededFrom: null,
  };
  x.offer = offerFor(s, x);
  return (s.sites[k] = x);
}
/** Figures in the news show one decimal, and none when they are whole. */
const one = (x: number) => (Math.round(x * 10) / 10).toLocaleString("en-US");
const say = (s: GameState, kind: EventKind, players: number[], text: string, hex?: HexKey, marks?: [string, string][]) =>
  s.events.push({ turn: s.turn, kind, players: players.filter((p) => p >= 0), text, hex, ...(marks ? { marks } : {}) });
/** The map and everything already told never change, so they are shared rather than copied. */
const copy = (s: GameState): GameState => ({ ...structuredClone({ ...s, map: null, events: null, history: null }), map: s.map, events: [...s.events], history: [...s.history] }) as unknown as GameState;

/** What an answer to a trouble costs. */
export const price = (s: GameState, x: Site, o: Answer): ["grain" | "materials" | "gold", number] => (o.halfBill ? ["gold", R.billOf(s, x) / 2] : o.pay ? [o.pay[0], o.pay[1]] : ["gold", 0]);

/** Why an action is not allowed, or null if it is. */
export function whyNot(s: GameState, p: number, a: Action): string | null {
  if (s.over) return "The match is over.";
  const goods = s.players[p].goods;
  const own = (k: HexKey) => (s.sites[k]?.owner === p ? s.sites[k] : null);
  switch (a.type) {
    case "advance": {
      const x = own(a.site);
      if (!x) return "Not your site.";
      if (x.tier === "city") return "A City is the last tier.";
      if (x.bar < C.advance.minimumBar) return `Needs ${C.advance.minimumBar}% ${x.tier === "settlement" ? "Extraction" : "Unity"}.`;
      if (x.rooted && s.turn < x.rooted) return `Its people have only just arrived. It can become a City from turn ${x.rooted}.`;
      return null;
    }
    case "found": {
      if (!s.map.hexes[a.site]?.spot || R.hidden(s, p, a.site)) return "Nothing to work here.";
      if (s.sites[a.site]) return "Already settled.";
      if (!R.inFoundingRange(s, p, a.site)) return `Must be within ${R.foundReach(s, p)} hexes of one of your sites.`;
      const g = R.armyAt(s, a.site);
      if (g && g.owner !== p) return "An enemy army is camped here.";
      if (a.as && !R.plants(s, p)) return "Only the Antheriad found Communities.";
      const cost = R.priceOf(s, p, a);
      if (goods.materials + 1e-9 < cost) return `Costs ${Math.ceil(cost)} materials.`;
      return null;
    }
    case "build": {
      const x = own(a.site);
      return x ? whyNotBuild(s, x, a.building) : "Not your site.";
    }
    case "abandon": return own(a.site)?.works?.some((w) => w.id === a.building) ? null : "Nothing is being built there.";
    case "answer": {
      const x = own(a.site);
      if (!x?.card) return "Nobody is waiting for an answer.";
      const o: Answer = cardOf(x)!.answers[a.answer], [good, n] = price(s, x, o);
      return goods[good] + 1e-9 < n ? `Costs ${Math.ceil(n)} ${good}.` : null;
    }
    case "dig": {
      if (!s.map.canals[a.canal]) return "No canal there.";
      if (!R.digs(s, p, a.canal).includes(a.to)) return R.holdsOn(s, p, a.canal) ? "The water can't be led there." : "You need a place on this canal.";
      const cost = R.digCost(s, a.canal);
      if (goods.gold + 1e-9 < cost.gold) return `Costs ${Math.ceil(cost.gold)} gold.`;
      return goods.materials + 1e-9 < cost.materials ? `Costs ${Math.ceil(cost.materials)} materials.` : null;
    }
    case "crisis": return R.whyNotWay(s, p, a.way, a.site);
    case "defund": {
      const x = own(a.site);
      if (!x || x.tier !== "city") return "Only your Cities can be defunded.";
      if (x.cooldown > 0) return `Can't change again for ${x.cooldown} turn${x.cooldown > 1 ? "s" : ""}.`;
      return null;
    }
    case "sell":
      if (!(a.amount >= C.trade.lot)) return `Sell at least ${C.trade.lot}.`;
      return goods[a.good] + 1e-9 < a.amount ? "Not enough in store." : null;
    case "buy": {
      if (!(a.amount >= C.trade.lot)) return `Buy at least ${C.trade.lot}.`;
      const cost = R.buyGold(s, a.good, a.amount, p);
      return goods.gold + 1e-9 < cost ? `Costs ${Math.ceil(cost)} gold.` : null;
    }
    case "bid": {
      if (!s.powers || W.envoyOn(s.turn) === null) return "No envoy is here this turn.";
      if (!(a.gold >= 0) || !Number.isInteger(a.gold)) return "Offer a whole number.";
      return goods.gold + (s.players[p].bid ?? 0) + 1e-9 < a.gold ? "You haven't that much gold." : null;
    }
    case "prize": { const v = W.waiting(s, p); return !v || v.power !== a.power ? "You have no prize to choose." : W.prizes(s, a.power, p).includes(a.prize) ? null : "They don't offer that."; }
    case "hire": return W.whyNotHire(s, p, a.power, a.site);
    case "repay": { const l = s.powers?.loans[p]; return !l ? "You owe nothing." : goods.gold + 1e-9 < l.owed ? `Costs ${l.owed} gold.` : null; }
    case "think": {
      const x = own(a.site);
      if (!x) return "Not your site.";
      if (x.thought) return "It has had its great thought.";
      if (x.bar < I.thinksAt(x)) return `Needs ${I.thinksAt(x)}${x.tier === "city" ? " Luxury" : x.tier === "community" ? "% Unity" : "% Extraction"}.`;
      return I.thoughts(s, x).includes(a.id) ? null : I.taken(s, a.id, p) ? "Somebody has thought of it already." : "Nobody here would think of that.";
    }
    case "custom": return I.whyNotPractise(s, p, a.id);
    case "copy": return I.whyNotCopy(s, p, a.site, a.id);
    case "cleanse": case "preach": case "steadfast": case "creed": case "bless": case "pilgrimage": case "temple": return whyNotFaith(s, p, a);
    case "raise": {
      const x = own(a.site);
      if (!x) return "Not your site.";
      if (x.tier === "settlement") return "Settlements can't raise armies.";
      if (x.wreck) return "In ruins.";
      if (x.tier === "community" && x.bar < C.unity.armyUnlock) return `Needs ${C.unity.armyUnlock}% Unity.`;
      if (R.armyHomedAt(s, a.site)) return "Its army is already in the field.";
      if (R.armyAt(s, a.site)) return "Another army is standing here.";
      const { good, cost } = R.recruits(s, x);
      if (goods[good] + 1e-9 < cost) return `Costs ${Math.ceil(cost)} ${good}.`;
      return null;
    }
    case "grant": {
      const army = s.armies.find((x) => x.id === a.army && x.owner === p), x = own(a.site);
      if (!army) return "Not your army.";
      if (!x || x.tier !== "settlement") return "Only your Settlements can be granted.";
      if (army.hired !== undefined) return "They fight for pay, not for land.";
      if (!R.grantsLand(s, p)) return "Your people pay their armies.";
      if (army.hex !== x.key) return "The army must stand there first.";
      if (x.held) return `Hold it for ${x.held.left} more turn${x.held.left > 1 ? "s" : ""} first.`;
      if (army.home === x.key) return "It already lives here.";
      return R.armyHomedAt(s, x.key) ? "This land is another army's." : null;
    }
    case "obelisk": {
      const x = own(a.site), o = x && R.obelisk(s, x);
      if (!x || x.tier !== "settlement") return "Only from your Settlements.";
      if (!o) return "Your people raise no obelisks.";
      if (o.culture <= 0) return "Nobody would look up at another one here.";
      if (x.bar < o.from) return `Needs ${o.from}% Extraction.`;
      return goods.materials + 1e-9 < o.materials ? `Costs ${Math.ceil(o.materials)} materials.` : null;
    }
    case "disband": return s.armies.some((x) => x.id === a.army && x.owner === p) ? null : "Not your army.";
    case "move": {
      const army = s.armies.find((x) => x.id === a.army && x.owner === p);
      if (!army) return "Not your army.";
      return a.to !== army.hex && R.reachable(s, army).has(a.to) ? null : "Out of reach.";
    }
    case "attack": {
      const army = s.armies.find((x) => x.id === a.army && x.owner === p);
      if (!army) return "Not your army.";
      if (!R.targets(s, army).has(a.to)) return "Out of reach.";
      const x = s.sites[a.to];
      if (R.unwilling(army, x?.owner ?? R.armyAt(s, a.to)?.owner)) return "They won't fight their own people.";
      if (army.spent === "beaten") return "Beaten armies must go home before they fight again.";
      if (x && R.atPeace(s, p, a.to)) return `Peace was bought here for ${x.truce!.left} more turns.`;
      if (a.choice === "raid") return !x ? "Nothing to raid." : x.wreck ? "It is in ruins." : x.raided ? "Already picked clean." : null;
      if (a.choice === "sack" && x) return R.sackBan(x, p);
      return null;
    }
    case "besiege": {
      const army = s.armies.find((x) => x.id === a.army && x.owner === p), x = s.sites[a.to];
      if (!army) return "Not your army.";
      if (!x || x.owner === p || x.tier === "settlement" || x.wreck) return "Only Communities and Cities have walls to besiege.";
      if (R.unwilling(army, x.owner)) return "They won't fight their own people.";
      if (army.siege === a.to) return "Already besieging it.";
      if (army.spent === "beaten") return "Beaten armies must go home before they fight again.";
      if (army.spent && R.besiegers(s, a.to).length) return "It must go home before joining another host.";
      if (R.atPeace(s, p, a.to)) return `Peace was bought here for ${x.truce!.left} more turns.`;
      return R.targets(s, army).has(a.to) ? null : "Out of reach.";
    }
    case "terms": {
      const army = s.armies.find((x) => x.id === a.army && x.owner === p);
      if (!army?.siege) return "Only a besieging army can offer terms.";
      const x = s.sites[army.siege];
      if (x.owner < 0) return "A free City answers to nobody.";
      return x.terms ? "They are still thinking about your last offer." : null;
    }
    case "reply": return own(a.site)?.terms ? null : "No terms were offered.";
  }
}

function whyNotFaith(s: GameState, p: number, a: Action): string | null {
  const T = C.faith, x = "site" in a && a.site && s.sites[a.site]?.owner === p ? s.sites[a.site] : null, have = s.players[p].faith ?? 0;
  const pay = (n: number) => (have + 1e-9 < n ? `Costs ${n} Faith.` : null);
  if (!s.creeds) return "Faith has no part in this lesson.";
  switch (a.type) {
    case "cleanse": return !x ? "Not your site." : x.tier !== "community" || x.debt <= 0 ? "Only Communities with Extraction left over can be cleansed." : pay(T.cleanse.cost);
    case "bless": {
      const army = s.armies.find((y) => y.id === a.army && y.owner === p);
      return !army ? "Not your army." : army.blessed ? "It is blessed already." : pay(T.bless.cost);
    }
    case "pilgrimage": return pay(H.pilgrimPrice(s, p));
    case "preach": {
      const mine = H.ownCreed(s, p), y = s.sites[a.site];
      if (mine < 0) return "Your people have founded no creed.";
      if (!y || y.owner < 0 || y.tier === "settlement" || y.wreck) return "Preachers only go to Communities and Cities.";
      if (y.creed === mine) return "It follows your creed already.";
      if (y.preached) return "A preacher is there already.";
      return H.preaching(s, y).some((h) => h.creed === mine) ? pay(T.preach.cost) : y.steadfast ? "It holds to its old god for now." : "Your creed can't reach it yet.";
    }
    case "steadfast": return !x ? "Not your site." : !keepsGod(x) ? "It has no old god to hold to." : x.steadfast ? "It holds to its old god already." : pay(T.steadfast.cost);
    case "creed":
      if (!x) return "Not your site.";
      if (H.ownCreed(s, p) >= 0) return "Your people have founded a creed already.";
      if (x.tier !== "community" || x.bar < T.found.unity) return `Needs a Community at ${T.found.unity}% Unity.`;
      return pay(H.creedPrice(s, x));
    case "temple": return !x || x.tier !== "city" ? "Only your Cities have temples." : !x.temple && !keepsGod(x) ? "It no longer prays to its old god." : null;
    default: return null;
  }
}
/** A place takes up a creed, and everybody concerned hears of it. */
function converted(s: GameState, x: Site, creed: number, from: Site) {
  const c = s.creeds![creed], before = x.creed, won = H.convert(s, x, creed), by = s.players[c.by];
  if (won) { by.culture += won; if (by.small) by.small.works += won; }
  say(s, "faith", [x.owner, c.by], `${x.name} took up ${c.name}${before !== undefined ? `, leaving ${s.creeds![before].name}` : ""}, having heard it from ${from.name}.${won ? ` The ${by.name} gained ${won} Culture.` : ""}`, x.key);
}
/** Ideas nobody in a people knows any more fall out of use, and some are lost to the world. */
function forgetting(s: GameState) {
  const { gone, lost } = I.forget(s);
  for (const [p, id] of gone) say(s, "idea", [p], `Nobody among the ${s.players[p].name} remembers ${I.idea(id).name}, so they no longer live by it.`);
  for (const id of lost) say(s, "idea", s.players.map((q) => q.id), `The last place that knew ${I.idea(id).name} is gone, and the Idea with it.`);
}

/** Applies one action and returns the new state. The state passed in is never changed. */
export function act(prev: GameState, p: number, a: Action): GameState {
  const no = whyNot(prev, p, a);
  if (no) throw new Error(no);
  return carryOut(copy(prev), p, a);
}
/** A state of its own to change, for whoever makes many moves at once. */
export const draft = copy;
/** Applies an action that is known to be allowed, changing the state it is given. */
export function carryOut(s: GameState, p: number, a: Action): GameState {
  const me = s.players[p];
  switch (a.type) {
    case "advance": {
      promote(s, s.sites[a.site]);
      break;
    }
    case "found": {
      me.goods.materials -= R.priceOf(s, p, a);
      const x = addSite(s, a.site, p);
      x.bar = wide("foundStart", habitsOf(s, p));
      if (a.as) { x.tier = "community"; x.bar = C.peoples.antheriad.plants.unity; x.rooted = s.turn + C.peoples.antheriad.plants.settle; x.offer = offerFor(s, x); }
      say(s, "found", [p], `The ${me.name} founded ${x.name}${a.as ? ", a Community from its first day" : ""}.`, x.key);
      break;
    }
    case "build": {
      const x = s.sites[a.site], b = plan(a.building);
      (x.works ??= []).push({ id: a.building, paid: 0, cost: R.buildCost(s, x, a.building), turns: b.turns });
      break;
    }
    case "abandon": { const x = s.sites[a.site]; x.works = x.works!.filter((w) => w.id !== a.building); break; }
    case "answer": settle(s, s.sites[a.site], a.answer); break;
    case "dig": {
      const { gold, materials } = R.digCost(s, a.canal), old = s.map.canals[a.canal], from = old[old.length - 1];
      me.goods.gold -= gold; me.goods.materials -= materials;
      // Land is shared between copies of a match, so digging makes new land rather than changing it.
      s.map = { ...s.map, canals: s.map.canals.map((c, i) => (i === a.canal ? [...c, a.to] : c)), hexes: { ...s.map.hexes, [a.to]: { ...s.map.hexes[a.to], spot: { type: "canal", canal: a.canal, order: old.length - 1, traits: [R.dugLand(s, a.to)] } } } };
      say(s, "found", [p], `The ${me.name} led the water on ${s.sites[from] ? `past ${s.sites[from].name}` : "into dry land"}. There is room for a new Settlement.`, a.to);
      break;
    }
    case "crisis": crisis(s, p, a.way, a.site); break;
    case "bid": me.goods.gold += (me.bid ?? 0) - a.gold; if (a.gold) me.bid = a.gold; else delete me.bid; break;
    case "prize": choosePrize(s, W.waiting(s, p)!, a.prize); break;
    case "hire": {
      const d = s.powers!.deals[a.power]!, U = C.powers.hire;
      me.goods.gold -= U.gold; d.hired++;
      const name = armyName(s, new Set(s.armies.map((y) => y.name)));
      s.armies.push({ id: s.nextArmyId++, name, owner: p, home: a.site, hex: a.site, health: 1, unity: U.unity, moves: 0, hired: a.power });
      say(s, "power", [p], `The ${name} came from ${W.POWER_NAME[a.power]} to fight for the ${me.name}, for pay.`, a.site);
      break;
    }
    case "repay": { const l = s.powers!.loans[p]!; me.goods.gold -= l.owed; s.powers!.loans[p] = null; say(s, "power", [p], `The ${me.name} paid ${W.POWER_NAME[l.power]} back in full, ${l.owed} gold.`); break; }
    case "defund": {
      const x = s.sites[a.site];
      x.defunded = !x.defunded;
      x.cooldown = C.defund.cooldown;
      say(s, "defund", [p], x.defunded ? `You cut funding to ${x.name}.` : `You restored funding to ${x.name}.`, x.key);
      break;
    }
    case "sell": case "buy": {
      const m = (s.market ??= { grain: 0, materials: 0 }), n = a.type === "sell" ? a.amount : -a.amount;
      const gold = a.type === "sell" ? R.saleGold(s, a.good, a.amount, p) : R.buyGold(s, a.good, a.amount, p), f = s.stats.flow?.[p];
      me.goods[a.good] -= n;
      me.goods.gold = Math.max(0, me.goods.gold + (a.type === "sell" ? gold : -gold));
      m[a.good] += n;
      if (f) f[a.type === "sell" ? "sold" : "spent"] += gold;
      break;
    }
    case "custom": {
      const old = I.practise(s, p, a.id);
      say(s, "idea", s.players.map((q) => q.id), `The ${me.name} now live by ${I.idea(a.id).name}${old ? ` instead of ${I.idea(old).name}` : ""}.`);
      break;
    }
    case "think": {
      const x = s.sites[a.site];
      I.think(s, x, a.id);
      say(s, "idea", s.players.map((q) => q.id), `The ${me.name} thought of something new in ${x.name}: ${I.idea(a.id).name}.`, x.key);
      break;
    }
    case "copy": {
      const x = s.sites[a.site];
      me.ideas = Math.max(0, me.ideas - I.copyCost(s, p));
      (x.knows ??= []).push(a.id);
      if (x.hears) delete x.hears[a.id];
      say(s, "idea", [p], `${I.idea(a.id).name} is now taught in ${x.name} too.`, x.key);
      break;
    }
    case "cleanse": {
      const x = s.sites[a.site], n = Math.min(x.debt, C.faith.cleanse.debt);
      me.faith! -= C.faith.cleanse.cost; x.debt -= n;
      say(s, "faith", [p], `The people of ${x.name} walked its old works barefoot, and ${one(n)} Extraction was forgiven.`, x.key);
      break;
    }
    case "bless": {
      const army = s.armies.find((x) => x.id === a.army)!;
      me.faith! -= C.faith.bless.cost; army.blessed = C.faith.bless.turns;
      say(s, "faith", [p], `The ${army.name} was blessed, and won't tire for ${C.faith.bless.turns} turns.`, army.hex);
      break;
    }
    case "pilgrimage": {
      me.faith! -= H.pilgrimPrice(s, p); me.pilgrimages = (me.pilgrimages ?? 0) + 1;
      me.culture += C.faith.pilgrimage.culture; if (me.small) me.small.works += C.faith.pilgrimage.culture;
      say(s, "faith", [p], `The ${me.name} called a pilgrimage, and came home with ${C.faith.pilgrimage.culture} Culture.`);
      break;
    }
    case "preach": {
      const x = s.sites[a.site], creed = H.ownCreed(s, p);
      me.faith! -= C.faith.preach.cost; x.preached = { creed, left: C.faith.preach.turns };
      say(s, "faith", [p, ...(x.owner === p ? [] : [x.owner])], `A preacher of ${s.creeds![creed].name} arrived in ${x.name}.`, x.key);
      break;
    }
    case "steadfast": {
      const x = s.sites[a.site];
      me.faith! -= C.faith.steadfast.cost; x.steadfast = C.faith.steadfast.turns;
      say(s, "faith", [p], `${x.name} swore to hold to ${GODS[x.type].replace(/^The/, "the")} for ${C.faith.steadfast.turns} turns.`, x.key);
      break;
    }
    case "creed": {
      const x = s.sites[a.site], name = H.creedName(s);
      me.faith! -= H.creedPrice(s, x);
      s.creeds!.push({ name, by: p, site: x.key, turn: s.turn, won: [] });
      H.convert(s, x, s.creeds!.length - 1);
      say(s, "faith", s.players.map((q) => q.id), `In ${x.name}, the ${me.name} stopped praying to the old god and founded a creed: ${name}.`, x.key);
      break;
    }
    case "temple": {
      const x = s.sites[a.site];
      if (x.temple) delete x.temple; else x.temple = true;
      say(s, "faith", [p], x.temple ? `The temple of ${GODS[x.type].replace(/^The/, "the")} in ${x.name} opened its gates.` : `The temple in ${x.name} was closed.`, x.key);
      break;
    }
    case "raise": {
      const x = s.sites[a.site], men = R.recruits(s, x);
      me.goods[men.good] = Math.max(0, me.goods[men.good] - men.cost);
      s.armies.push({
        id: s.nextArmyId++, name: armyName(s, new Set(s.armies.map((y) => y.name))), owner: p, home: x.key, hex: x.key,
        health: men.health, unity: men.unity, moves: 0,
      });
      break;
    }
    case "grant": {
      const army = s.armies.find((x) => x.id === a.army)!, x = s.sites[a.site];
      Object.assign(army, { home: x.key, granted: army.unity, moves: 0 });
      say(s, "army", [p], `${x.name} was granted to the ${army.name}, who will live off it.`, x.key);
      break;
    }
    case "obelisk": {
      const x = s.sites[a.site], o = R.obelisk(s, x)!;
      me.goods.materials = Math.max(0, me.goods.materials - o.materials); x.bar = Math.max(0, x.bar - o.bar); x.obelisks = (x.obelisks ?? 0) + 1; x.trouble = 0; delete x.card;
      me.culture += o.culture; if (me.small) me.small.works += o.culture;
      say(s, "build", [p], `${x.name} raised an obelisk, and the God-Kings gained ${one(o.culture)} Culture.`, x.key);
      break;
    }
    case "disband": s.armies = s.armies.filter((x) => x.id !== a.army); break;
    case "move": {
      const army = s.armies.find((x) => x.id === a.army)!;
      army.moves -= R.reachable(s, army).get(a.to)!;
      army.hex = a.to; army.siege = null;
      break;
    }
    case "attack": attack(s, s.armies.find((x) => x.id === a.army)!, a.to, a.choice, a.alone); break;
    case "besiege": {
      const army = s.armies.find((x) => x.id === a.army)!;
      army.hex = R.targets(s, army).get(a.to)!; army.moves = 0; army.unity = R.unityAgainst(s, army, a.to); army.siege = a.to; if (s.sites[a.to].tier === "city") s.sites[a.to].besieged = true;
      say(s, "siege", [p, s.sites[a.to].owner], `The ${army.name} of the ${me.name} laid siege to ${s.sites[a.to].name}.`, a.to);
      break;
    }
    case "terms": {
      const army = s.armies.find((x) => x.id === a.army)!, x = s.sites[army.siege!];
      x.terms = { army: a.army, kind: a.kind, turn: s.turn };
      say(s, "siege", [p, x.owner], `The ${army.name} sent a rider to the gates of ${x.name}: ${a.kind === "tribute" ? "pay, and we ride home" : "open up, and nothing burns"}.`, x.key);
      break;
    }
    case "reply": answer(s, a.site, a.yes); break;
  }
  forgetting(s);
  checkSurvivors(s);
  fiefs(s);
  return s;
}

/** Land is granted for as long as the army that lives on it. */
function fiefs(s: GameState) {
  for (const x of Object.values(s.sites)) {
    const now = x.tier === "settlement" && !!R.armyHomedAt(s, x.key);
    if (now) x.fief = true; else if (x.fief) delete x.fief;
  }
}

/** Hands the winner of a visit what it chose, and lets everybody know. */
function choosePrize(s: GameState, v: Visit, prize: Prize) {
  const x = W.award(s, v, prize), me = s.players[v.winner!], them = W.POWER_NAME[v.power];
  say(s, x ? "idea" : "power", s.players.map((q) => q.id), x ? `Teachers from ${them} came to ${x.name} and brought the ${me.name} something new: ${I.idea(prize as never).name}.`
    : prize === "trade" ? `The ${me.name} now trade with ${them} on better terms than anybody.` : `The ${me.name} may now hire soldiers from ${them}.`, x?.key);
}

/** A beaten army limps home, hurt worse the farther it has to go. */
function beaten(s: GameState, a: Army, site?: HexKey, toll = 1) {
  if (a.power !== undefined) { // an invader has nowhere to limp to, so it gives ground or falls apart
    a.health *= 1 - Math.min(0.9, C.war.beatenLoss * 1.3 * toll); a.siege = null; delete a.bag;
    const back = neighbours(a.hex).filter((k) => s.map.hexes[k] && s.map.hexes[k].terrain !== "mountain" && !s.sites[k] && !R.armyAt(s, k)).sort((x, y) => distance(x, a.home) - distance(y, a.home))[0];
    if (a.health < 0.25 || !back || a.job!.kind === "garrison") { s.armies = s.armies.filter((b) => b !== a); return; }
    a.hex = back; return;
  }
  a.health *= 1 - Math.min(0.9, (C.war.beatenLoss + C.war.beatenPerHex * distance(a.hex, a.home)) * toll);
  Object.assign(a, { siege: null, spent: "beaten", moves: 0 });
  const free = (k: HexKey) => k !== site && !s.armies.some((b) => b !== a && b.hex === k);
  const to = free(a.home) && s.sites[a.home].owner === a.owner ? a.home : R.sitesOf(s, a.owner).filter((x) => free(x.key)).sort((x, y) => distance(x.key, a.hex) - distance(y.key, a.hex))[0]?.key;
  if (a.health < C.war.scatterBelow || !to) { s.armies = s.armies.filter((b) => b !== a); return; }
  a.hex = to;
}

function attack(s: GameState, army: Army, to: HexKey, choice: Choice, alone = false) {
  const p = army.owner, me = s.players[p], W = C.war, raid = choice === "raid";
  const site = s.sites[to] as Site | undefined, foe = R.armyAt(s, to);
  const victim = site ? site.owner : foe!.owner;
  const place = site ? site.name : "open desert", them = victim >= 0 ? `the ${s.players[victim].name}` : R.powerOf(victim) !== null ? POWER_NAME[R.powerOf(victim)!] : "the free city";
  const roll = () => 1 - C.combat.luck + 2 * C.combat.luck * next(s);
  army.hex = R.targets(s, army).get(to)!;
  const host = R.attackOf(s, army, to, alone).armies, quarrel = R.quarrelOf(s, host), toll = R.toll(s, site), guard = R.defenders(s, to);
  const atk = R.attackOf(s, army, to, alone).strength * roll(), def = R.defenceAt(s, to, raid) * roll();
  for (const a of host) { a.unity = R.unityAgainst(s, a, to); Object.assign(a, { moves: 0, siege: null }); }
  if (host.length > 1) for (const a of host) { a.unity = Math.max(0, a.unity - quarrel); if (R.shared(s, host) <= 0) a.spent = "host"; }

  if (atk <= def) {
    for (const a of host) beaten(s, a, undefined, toll);
    for (const a of guard) a.health *= 1 - R.battleLoss(atk, def);
    say(s, "battle", [p, victim], `The ${army.name} of the ${me.name} ${raid ? "was driven off by" : "broke against"} ${them} ${site ? "at" : "in"} ${site ? "" : "the "}${place}.`, to);
    return;
  }
  for (const a of host) a.health *= 1 - R.battleLoss(def, atk, toll);
  if (!site) {
    const won = baggage(foe!);
    for (const [g, n] of won) me.goods[g] += n;
    for (const a of guard) if (a === foe) beaten(s, a, to); else a.health *= 0.8;
    army.hex = to;
    say(s, "battle", [p, victim], `The ${army.name} of the ${me.name} beat the ${foe!.name} in the open.${won.length ? ` They took back ${won.map(([g, n]) => `${one(n)} ${g}`).join(" and ")}.` : ""}`, to);
    army.won = Math.max(army.won ?? 0, foe!.power !== undefined && foe!.job!.target !== p ? C.powers.helpSong : C.scoring.songs.field);
    return;
  }
  if (raid) {
    const l = R.loot(s, site, p);
    me.goods[l.good] += l.amount;
    if (victim >= 0) s.players[victim].goods[l.good] -= l.amount;
    if (!(site.tier === "community" && has("unityHold", site))) site.bar = Math.max(0, site.bar - (site.tier === "city" ? W.raidLuxury : W.raidBar));
    site.raided = W.raidRest;
    for (const a of guard) a.health *= 1 - R.battleLoss(atk, def) * 0.5;
    army.unity *= 1 - W.raidUnityLoss;
    army.won = Math.max(army.won ?? 0, C.scoring.songs.raid);
    s.stats.conquests.push({ turn: s.turn, owner: p, from: victim, kind: "raid", culture: 0 });
    say(s, "raid", [p, victim], `The ${army.name} raided ${site.name} and carried off ${one(l.amount)} ${l.good}.`, to);
    return;
  }
  const o = R.outcome(site, army.unity, choice, p, R.keepsUnity(s, p));
  const working = { name: site.name, luxury: site.tier === "city" ? site.bar - o.luxuryAfter : 0, unity: army.unity - o.armyUnity, before: army.unity };
  const won: [string, string][] = o.culture > 0 ? [[`${one(o.culture)} Culture`, `calc:won:${s.stats.conquests.length}`]] : [];
  army.unity = o.armyUnity;
  army.won = Math.max(army.won ?? 0, site.tier === "city" ? C.scoring.songs.city : C.scoring.songs.seize);
  me.culture += o.culture;
  me.cultureFromConquest += o.culture;
  for (const a of guard) if (a === foe) { if (a.home === to) s.armies = s.armies.filter((b) => b !== a); else beaten(s, a, to); } else a.health *= 0.8;
  for (const a of R.besiegers(s, to)) a.siege = null;
  site.terms = null;
  if (site.tier === "city" && choice === "sack") {
    delete site.card; delete site.plot; delete site.relief; delete site.loan; delete site.temple; delete site.knows; delete site.hears;
    Object.assign(site, { bar: o.luxuryAfter, wreck: C.conquest.repairTurns, buildings: [], works: [], idle: false, defunded: false, cooldown: 0, lastPay: null });
    s.stats.conquests.push({ turn: s.turn, owner: p, from: victim, kind: "sack", culture: o.culture, ...working });
    say(s, "sack", [p, victim], `The ${me.name} sacked ${site.name} for ${one(o.culture)} Culture and left it in ruins.`, to, won);
    return;
  }
  const city = site.tier === "city";
  if (city) site.bar = o.luxuryAfter;
  if (site.tier === "community" && !has("unityHold", site)) site.bar *= 1 - C.combat.seizedCommunityUnityLoss;
  delete site.card; delete site.plot; delete site.relief; delete site.loan; delete site.temple;
  const back = site.held && site.held.from === p;
  Object.assign(site, { owner: p, works: [], idle: false, defunded: false, cooldown: 0, trouble: 0, unpaid: false, lastPay: null, secededFrom: null, held: back || victim < -1 ? null : { from: victim, left: R.holdTurns(s, p) } });
  // What a garrison people's army loses stays behind: loyalty to the camp in a City, resentment of it in a Community.
  delete site.resent;
  const left = R.leavesBehind(s, p, site);
  if (left) site[left] = Math.min(100, (site[left] ?? 0) + working.unity);
  army.hex = to;
  rehome(s);
  s.stats.conquests.push({ turn: s.turn, owner: p, from: victim, kind: city ? "occupy" : "seize", culture: o.culture, ...working });
  say(s, "occupy", [p, victim], `The ${me.name} took ${site.name} from ${them}${o.culture > 0 ? `, for ${one(o.culture)} Culture` : ""}.`, to, won);
}

/** Moves a place on to its next tier, with what its past leaves it. */
function promote(s: GameState, x: Site): Site {
  const to = x.tier === "settlement" ? "community" : "city", left = leaves(x), out = R.spread(s, x);
  s.stats.advances.push({ turn: s.turn, owner: x.owner, to, bar: x.bar, type: x.type });
  const next = (s.sites[x.key] = advanced(x)), got = left.map((l) => `${LEGACY[l.id].name} at ${one(l.at * 100)}%`);
  say(s, "advance", [x.owner], `${x.name} became a ${to === "city" ? "City" : "Community"}, inheriting ${one(next.debt)} ${to === "city" ? "Unity" : "Extraction"}.${got.length ? ` Its past left it ${got.join(" and ")}.` : ""}${next.byname && next.byname !== x.byname ? ` People call it ${fullName(next)}.` : ""}`, x.key);
  if (out.share) {
    const gone = next.debt * out.share, each = gone / out.to.length;
    next.debt -= gone;
    for (const y of out.to) y.bar = Math.min(100, y.bar + each);
    say(s, "advance", [x.owner], `The clerks of ${x.name} wrote ${one(gone)} of its debt into the books of ${out.to.map((y) => y.name).join(", ").replace(/, ([^,]*)$/, " and $1")}.`, x.key);
  }
  for (const y of s.armies) if (y.home === x.key) delete y.granted;
  next.offer = offerFor(s, next);
  return next;
}

/** One turn of the stories of a place at 100. */
function unfold(s: GameState, x: Site) {
  const card = x.card;
  if (!x.trouble && !x.quiet || x.bar < F.troubleFrom(x)) { if (card) delete x.card; return; } // the story waits until the place is full again
  if (card && card.turn < s.turn) settle(s, x, 1);
  x.plot ??= { open: storiesFor(s, x).map((id) => ({ id, at: 0 })), wait: 0 };
  const plot = x.plot;
  if (plot.wait > 0) { plot.wait--; return; }
  if (x.card) return;
  const open = plot.open.filter((o) => !o.settled), every = C.stories.every - 1;
  if (plot.ending || !open.length) {
    const t: Story | undefined = plot.ending && STORIES[plot.ending], was = x.name;
    if (t && !x.legacies?.some((l) => l.id === t.scar)) x.legacies = [...(x.legacies ?? []), { id: t.scar, at: 1 }];
    say(s, "trouble", [x.owner], t ? `${t.end} ${was} changed before you were ready, and it will be remembered as ${LEGACY[t.scar].name}.` : `${was} has settled all its quarrels, and would not wait any longer.`, x.key);
    promote(s, x);
    return;
  }
  const o = open[Math.floor(next(s) * open.length)];
  x.card = { id: o.id, turn: s.turn + 1 }; plot.wait = every;
  say(s, "trouble", [x.owner], `${cardOf(x)!.title} in ${x.name}. They want an answer.`, x.key);
}

/** Carries out an answer to a trouble. */
function settle(s: GameState, x: Site, which: 0 | 1) {
  const card = x.card!.id, c = cardOf(x)!, story = x.plot?.open.find((y) => y.id === card), o: Answer = c.answers[which], [good, n] = price(s, x, o), pl = s.players[x.owner];
  pl.goods[good] = Math.max(0, pl.goods[good] - n);
  if (o.bar) x.bar = Math.max(0, x.bar + o.bar);
  if (o.slack) x.slack = o.slack;
  if (o.strike) x.strike = o.strike;
  if (o.fine) x.fine = o.fine;
  if (o.leavesCreed) delete x.creed;
  if (o.leaves && !x.legacies?.some((l) => l.id === o.leaves)) x.legacies = [...(x.legacies ?? []), { id: o.leaves, at: 1 }];
  if (o.downstream) {
    const at = s.map.hexes[x.key].spot!;
    for (const k of Object.keys(s.sites)) { const y = s.sites[k], b = s.map.hexes[k].spot!, gap = (b.order ?? -1) - (at.order ?? 0); if (b.canal === at.canal && gap > 0 && gap <= C.pollution.canalReach) { if (y.tier === "settlement") y.bar = Math.min(100, y.bar + o.downstream); else if (y.tier === "community") y.debt = Math.min(100, y.debt + o.downstream); } }
  }
  const army = o.army && R.armyHomedAt(s, x.key);
  if (army) army.health *= 1 - o.army!;
  if (story) {
    // Either way the place is calm for a while. Settling closes the story, and putting it off lets the next chapter come.
    const calm = which ? C.stories.putOff[Math.min(2, story.at)] : C.stories.calm;
    if (calm) { x.quiet = calm; x.trouble = 0; x.unpaid = false; }
    if (which === 0) story.settled = true;
    else if (++story.at > 2) x.plot!.ending = story.id;
    if (x.plot!.ending || x.plot!.open.every((y) => y.settled)) x.plot!.wait = C.stories.every - 1;
  } else if (!c.creed) x.cards = [...(x.cards ?? []), card as CardId];
  delete x.card;
  say(s, "card", [x.owner], `${c.title} in ${x.name}. The ${pl.name} ${o.did}.${o.leaves ? ` It will be remembered as ${LEGACY[o.leaves].name}.` : ""}`, x.key);
}

/** A besieged place answers an offer of terms. */
function answer(s: GameState, k: HexKey, yes: boolean) {
  const x = s.sites[k], t = x.terms!, a = s.armies.find((b) => b.id === t.army);
  x.terms = null;
  if (!yes || !a) return;
  const was = x.owner, to = s.players[a.owner];
  if (t.kind === "tribute") {
    const g = R.tributeOf(s, x);
    s.players[was].goods.gold -= g; to.goods.gold += g;
    for (const b of R.besiegers(s, k)) b.siege = null;
    x.truce = { with: a.owner, left: C.war.truceTurns };
    say(s, "siege", [was, a.owner], `${x.name} paid ${one(g)} gold, and the siege was lifted.`, k);
    return;
  }
  const g = R.armyAt(s, k);
  for (const b of R.besiegers(s, k)) b.siege = null;
  a.unity *= 1 - C.war.yieldUnityLoss; a.won = Math.max(a.won ?? 0, x.tier === "city" ? C.scoring.songs.city : C.scoring.songs.seize); a.moves = 0;
  delete x.card; delete x.plot; delete x.relief; delete x.loan; delete x.temple;
  Object.assign(x, { works: [], idle: false, owner: a.owner, defunded: false, cooldown: 0, trouble: 0, unpaid: false, lastPay: null, secededFrom: null, held: null, resent: undefined });
  if (g) { if (g.home === k) s.armies = s.armies.filter((b) => b !== g); else { g.hex = g.home; if (s.armies.some((b) => b !== g && b.hex === g.home)) s.armies = s.armies.filter((b) => b !== g); } }
  a.hex = k;
  rehome(s);
  s.stats.conquests.push({ turn: s.turn, owner: a.owner, from: was, kind: "yield", culture: 0 });
  say(s, "occupy", [was, a.owner], `${x.name} opened its gates to the ${to.name}, and nothing was burned.`, k);
}

/** Armies whose home was lost answer to the nearest free Community or City, or scatter. */
function rehome(s: GameState) {
  s.armies = s.armies.filter((a) => {
    if (a.power !== undefined) return true;
    const h = s.sites[a.home];
    if (h.owner === a.owner && (h.tier !== "settlement" || a.granted !== undefined || a.hired !== undefined)) return true;
    delete a.granted;
    const to = R.sitesOf(s, a.owner)
      .filter((x) => a.hired !== undefined || (x.tier !== "settlement" && !s.armies.some((b) => b !== a && b.home === x.key && b.hired === undefined)))
      .sort((x, y) => distance(x.key, a.hex) - distance(y.key, a.hex))[0];
    if (to) { a.home = to.key; return true; }
    say(s, "army", [a.owner], `With its home gone, the ${a.name} scattered.`, a.hex);
    return false;
  });
}

function checkSurvivors(s: GameState) {
  for (const pl of s.players) if (pl.alive && !R.sitesOf(s, pl.id).length) {
    pl.alive = false;
    s.armies = s.armies.filter((a) => a.owner !== pl.id);
    say(s, "end", s.players.map((x) => x.id), `The ${pl.name} hold no land and are gone from the desert.`);
  }
  const alive = s.players.filter((x) => x.alive);
  if (alive.length <= 1) finish(s, alive[0]?.id ?? null);
}
function finish(s: GameState, winner: number | null) {
  if (s.over) return;
  s.over = true;
  s.winner = winner;
}

/** Hands over what a finished building gives once, and writes it into the chronicle. */
function finishWork(s: GameState, x: Site, id: BuildingId) {
  const b = plan(id), pl = s.players[x.owner];
  for (const g of R.boons(s, x, id)) {
    if (g.good === "culture") { pl.culture = Math.max(0, pl.culture + g.amount); if (pl.small) pl.small.works += g.amount; }
    else if (g.good !== "bar" && g.good !== "ideas") pl.goods[g.good] += g.amount;
  }
  say(s, "build", [x.owner], `${x.name} finished its ${b.name.replace(/^The /, "")}. ${b.line}`, x.key);
}

const OLD: Record<string, BuildingId | Record<string, BuildingId>> = {
  deepworks: "deepgalleries", tending: "timbered", pridework: "elders", barracks: "raidershall",
  sideworks: { mine: "smelting", floodplain: "boatyards", canal: "waterwheels", oasis: "datepresses" },
};
/** Brings a match saved by an older version up to date. */
export function upgrade(s: GameState): GameState {
  const sites = Object.fromEntries(Object.entries(s.sites).map(([k, x]) => [k, { ...x, buildings: [...new Set((x.buildings as string[]).map((b) => { const to = OLD[b]; return (typeof to === "object" ? to[x.type] : to ?? b) as BuildingId; }).filter((b) => IDS.includes(b)))] }]));
  // A people renamed since the match was saved goes by its new name.
  const players = s.players.map((p) => (p.people ? { ...p, name: C.peoples[p.people].name } : p));
  // Troubles used to be single cards. A place that was being asked one starts its first story next turn.
  for (const x of Object.values(sites)) if (x.card && x.tier !== "city" && !x.plot) delete x.card;
  const out: GameState = { ...s, sites, players, invented: s.invented ?? [] };
  if (!s.invented) {
    // Customs bought before Ideas had birthplaces are known in that people's leading place.
    for (const q of out.players) { const x = q.customs?.length ? R.sitesOf(out, q.id).sort((a, b) => ["settlement", "community", "city"].indexOf(b.tier) - ["settlement", "community", "city"].indexOf(a.tier) || b.bar - a.bar)[0] : undefined; if (x) x.knows = [...q.customs!]; }
    out.creeds = [];
    for (const x of Object.values(out.sites)) x.god = true;
    for (const q of out.players) q.faith ??= 0;
  }
  return out;
}

/** Takes one of the ways out of an empty treasury. */
function crisis(s: GameState, p: number, way: Way, k?: HexKey) {
  const me = s.players[p], K = C.crisis, x = k ? s.sites[k] : undefined, cities = () => R.sitesOf(s, p).filter((y) => y.tier === "city");
  me.ways = [...(me.ways ?? []), way];
  if (way === "borrow") {
    const L = C.powers.loan, from = W.lender(s, p);
    me.goods.gold += L.gold; s.powers!.loans[p] = { power: from, owed: L.owed };
    say(s, "power", [p], `The ${me.name} borrowed ${L.gold} gold from ${W.POWER_NAME[from]}, and owe ${L.owed} by turn ${C.powers.lands}.`);
  }
  if (way === "letGo" && x) {
    breakAway(s, x);
    for (const y of cities()) y.relief = { off: K.letGo.off, left: K.letGo.turns };
    say(s, "secede", s.players.map((q) => q.id), `The ${me.name} could not pay for ${x.name}, and let it go. It is now a free City.`, x.key);
  } else if (way === "strip" && x) {
    const gold = R.stripGold(x);
    me.goods.gold += gold; x.bar *= 1 - K.strip.share;
    say(s, "defund", [p], `The palaces of ${x.name} were stripped to the plaster, for ${one(gold)} gold.`, x.key);
  } else if (way === "levy") {
    me.goods.gold += K.levy.gold;
    for (const y of R.sitesOf(s, p)) if (y.tier === "settlement") y.bar = Math.max(y.bar, Math.min(F.ceiling(y), y.bar + K.levy.extraction)); else if (y.tier === "community") y.bar = Math.max(0, y.bar - K.levy.unity);
    say(s, "defund", [p], `The ${me.name} taxed every camp and village for ${K.levy.gold} gold. They paid, and they will remember.`);
  } else if (way === "faithful") {
    me.faith = (me.faith ?? 0) - K.faithful.faith;
    for (const y of R.faithfulCities(s, p)) y.relief = { off: K.faithful.off, left: K.faithful.turns };
    say(s, "faith", [p], `The ${me.name} asked the faithful to go without. For a while, they will.`);
  }
}

/** A City leaves its people and rules itself. */
function breakAway(s: GameState, x: Site) {
  const was = x.owner;
  Object.assign(x, { owner: -1, secededFrom: was, defunded: false, cooldown: 0, lastPay: null, held: null });
  s.stats.secessions.push({ turn: s.turn, owner: was });
  s.armies = s.armies.filter((a) => !(a.owner === was && a.hex === x.key));
  rehome(s);
}

const hooks = { say, beaten, rehome };
/** What the two powers do at the end of a turn: open the bids, remember, and later invade. */
function powersTurn(s: GameState) {
  const K = C.powers, w = s.powers!, all = s.players.map((q) => q.id), turn = s.turn + 1;
  for (const p of W.POWERS) w.rep[p] = w.rep[p].map(W.drift);
  // A prize nobody chose in time becomes the plainest one.
  for (const v of w.visits) if (v.winner !== null && !v.prize && s.turn >= v.turn + K.choose) choosePrize(s, v, "trade");
  const here = W.envoyOn(s.turn);
  if (here !== null) {
    const v = W.judge(s, here);
    w.visits.push(v); w.deals[here] = null;
    w.rep[here] = w.rep[here].map((r, i) => Math.max(0, Math.min(100, r + v.change[i])));
    for (const q of s.players) delete q.bid;
    say(s, "power", all, v.winner === null ? `The envoy of ${W.POWER_NAME[here]} went home with nothing, and will say so.` : `The envoy of ${W.POWER_NAME[here]} opened the chests. The ${s.players[v.winner].name} gave the most, ${v.bids[v.winner]} gold.`);
  }
  if (turn === K.signs) say(s, "power", all, `Sails in the west and dust in the east. Both powers are coming, and will land on turn ${K.lands}.`);
  if (turn === K.lands) {
    w.loans.forEach((l, p) => { if (!l) return; w.rep[l.power][p] = Math.max(0, w.rep[l.power][p] + K.loan.rep); w.loans[p] = null; say(s, "power", [p], `The ${s.players[p].name} never paid ${W.POWER_NAME[l.power]} back, and it has not been forgotten.`); });
    land(s, hooks);
  } else if (turn > K.lands && turn <= K.ends) campaign(s, hooks);
  else if (turn === K.ends + 1) { depart(s, hooks); w.deals = [null, null]; }
  s.armies = s.armies.filter((a) => a.health > 0.02);
}

/** Ends the turn for everyone at once: stores, Culture, bars, armies, then secession. */
export function resolveTurn(prev: GameState): GameState {
  if (prev.over) return prev;
  const s = copy(prev);
  const books = s.players.map((p) => (p.alive ? R.ledger(s, p.id) : null));
  const seep = Object.fromEntries(Object.keys(s.sites).map((k) => [k, R.seepInto(s, k)]));
  const atRisk: Site[] = [];

  for (const p of s.players) {
    const b = books[p.id];
    if (!b) continue;
    p.goods = { ...b.after };
    p.culture += b.culture;
    p.ideas += b.ideas;
    if (s.creeds) p.faith = (p.faith ?? 0) + b.faith;
    if (p.small) { p.small.kin += b.kin; p.small.works += b.works; }
    const f = s.stats.flow?.[p.id];
    if (f) {
      const add = (ls: R.Line[], on: (l: R.Line) => unknown) => ls.reduce((t, l) => (on(l) ? t + l.amount : t), 0);
      f.grown += add(b.income, (l) => l.good === "grain"); f.gold += add(b.income, (l) => l.good === "gold");
      f.eaten += b.eaten; f.spoiled += b.spoiled; f.hungry += b.hungry.length;
      f.bills += add(b.expenses, (l) => l.city);
    }
    for (const [k, st] of Object.entries(b.cityPay)) {
      const x = s.sites[k];
      s.stats.cityTurns[p.id]++;
      if (st === "lent") {
        const T = C.slots.lender, owed = R.billOf(s, x) * extra("lender", x);
        x.loan = { each: owed / T.turns, left: T.turns, ready: s.turn + T.rest };
        say(s, "defund", [p.id], `The moneylenders of ${x.name} covered its bill. They want ${one(owed)} gold back over ${T.turns} turns.`, k);
      }
      if (st === "forced") {
        s.stats.forcedTurns[p.id]++;
        if (x.lastPay !== "forced") say(s, "defund", [p.id], `There wasn't enough gold for ${x.name}, so it was defunded.`, k);
      }
      if (st === "unpaid") { s.stats.unpaidTurns[p.id]++; atRisk.push(x); }
      x.lastPay = st;
    }
    for (const id of b.unpaidArmies) {
      const a = s.armies.find((x) => x.id === id);
      if (!a) continue; // lost when another army seized the City it stood in
      const home = s.sites[a.home];
      s.armies = s.armies.filter((x) => x !== a);
      if (a.hired !== undefined) { say(s, "army", [p.id], `The ${a.name} went unpaid, and went home to ${W.POWER_NAME[a.hired]}.`, a.hex); continue; }
      if (!R.seizes(s, p.id)) { say(s, "army", [p.id], `The ${a.name} went unpaid and disbanded.`, a.hex); continue; }
      breakAway(s, home);
      say(s, "secede", s.players.map((q) => q.id), `The ${a.name} went unpaid and seized ${home.name} from the ${p.name}. It is now a free City.`, home.key);
    }
    for (const id of b.unfedArmies) {
      const a = s.armies.find((x) => x.id === id);
      if (!a) continue;
      a.health -= C.army.unfedDamage;
      say(s, "army", [p.id], `The ${a.name} went hungry.`, a.hex);
    }
    for (const k of Object.keys(s.sites)) if (s.sites[k].owner === p.id) s.sites[k].unpaid = b.unpaidTrouble.includes(k);
    for (const k of Object.keys(s.sites)) if (s.sites[k].owner === p.id) {
      const x = s.sites[k], now = b.hungry.includes(k);
      if (now && !x.hungry) say(s, "hunger", [p.id], `There wasn't enough grain for ${x.name}. ${x.tier === "city" ? "It made half its Culture." : "Its Unity stopped growing."}`, k);
      x.hungry = now;
    }
    for (const k of Object.keys(s.sites)) if (s.sites[k].owner === p.id) {
      const x = s.sites[k], now = b.idle.includes(k);
      if (now && !x.idle) say(s, "repair", [p.id], `Nobody paid for the upkeep of ${x.name}, so its buildings stand idle.`);
      if (now) x.idle = true; else delete x.idle;
    }
    for (const k of b.repaid) s.sites[k].loan!.left--;
    for (const k of b.paidRepairs) if (--s.sites[k].wreck === 0) say(s, "repair", [p.id], `${s.sites[k].name} has been rebuilt.`, k);
  }

  // Trouble at 100%
  for (const x of Object.values(s.sites)) if (x.trouble > 0) {
    const n = x.trouble, a = R.armyHomedAt(s, x.key), habits = habitsOf(s, x.owner), m = F.bite(x, habits), why = `calc:trouble:${n}:${x.tier}:0:${biters(causes("trouble", x, habits))}`;
    if (x.tier === "community" && a) a.health -= C.threshold.armyDamagePerTurn * n * m;
    const words = x.tier === "settlement"
      ? ["A gallery slumped at", "Workers downed tools at", "A collapse buried the works at", "Riots broke out at"]
      : ["Old families quarrelled in", "A blood feud split", "Strangers were stoned in", "Clans took up arms in"];
    say(s, "trouble", [x.owner], `${words[Math.min(3, Math.floor((n - 1) / 3))]} ${x.name}. Cost ${one(F.troubleCost(n, m))} ${x.tier === "settlement" ? "materials" : "grain"}, output down ${one(100 * F.troubleCut(n, false, m))}%.`, x.key,
      [[`${one(F.troubleCost(n, m))} ${x.tier === "settlement" ? "materials" : "grain"}`, why], [`${one(100 * F.troubleCut(n, false, m))}%`, why]]);
  }

  // Bars
  let flood = 0;
  if (R.turnsToFlood(s.turn) === 0) {
    const i = R.floodLevel(s, s.turn);
    flood = C.flood.strengths[i];
    say(s, "flood", s.players.map((p) => p.id), `The river rose ${["low", "well", "high"][i]}, washing ${flood} Extraction from every floodplain.`);
    for (const x of Object.values(s.sites)) if (x.owner >= 0 && !x.wreck) for (const c of causes("onFlood", x, habitsOf(s, x.owner))) if (x.type === "floodplain" || c.e.types) {
      const n = c.by * c.at, pl = s.players[x.owner];
      if (c.e.good === "culture") { pl.culture += n; if (pl.small) pl.small.works += n; } else if (c.e.good === "grain") pl.goods.grain += n;
    }
  }
  const lift = Object.fromEntries(Object.values(s.sites).map((x) => [x.key, R.liftOf(s, x)])), quick = Object.fromEntries(Object.values(s.sites).map((x) => [x.key, R.clearing(s, x)]));
  for (const k of Object.keys(s.sites)) {
    const x = s.sites[k];
    if (x.owner < 0) { x.debt = F.drain(x.debt); continue; } // a free City keeps its Luxury as it is
    s.sites[k] = F.stepBars(x, { seep: seep[k], flood: x.type === "floodplain" ? flood : 0, hungry: x.hungry, habits: habitsOf(s, x.owner), lift: lift[k], quick: quick[k] });
    if (x.cooldown > 0) s.sites[k].cooldown--;
    const { site, done } = work(s.sites[k], books[x.owner]?.building[k] ?? []);
    s.sites[k] = site;
    for (const id of done) finishWork(s, site, id);
    // A City's trouble goes the easy way if nobody answers. Anywhere else, silence means enduring it.
    if (site.tier !== "city") { if (!site.wreck) unfold(s, site); continue; }
    if (site.card && site.card.turn < s.turn) settle(s, site, 1);
    const due = cardDue(site);
    if (due) { site.card = { id: due, turn: s.turn + 1 }; say(s, "trouble", [site.owner], `${cardOf(site)!.title} in ${site.name}. They want an answer.`); }
  }

  // What people have heard from their neighbours
  for (const t of I.travel(s)) say(s, "idea", [t.x.owner, t.from.owner], `${t.x.name} learned ${I.idea(t.id).name} from ${t.from.name}.`, t.x.key);
  if (s.creeds) for (const t of H.preach(s)) converted(s, t.x, t.creed, t.from);

  // Armies
  for (const a of s.armies) {
    if (a.power !== undefined) { if (a.hex !== a.siege && a.siege && s.sites[a.siege].owner < 0) a.siege = null; continue; }
    const at = s.sites[a.hex], home = s.sites[a.home];
    a.health -= R.attrition(s, a);
    if (a.hex === a.home && !books[a.owner]!.unfedArmies.includes(a.id)) a.health = Math.min(1, a.health + R.healing(s, a));
    if (a.hired !== undefined) a.unity = a.hex === a.home ? Math.max(a.unity, Math.min(C.powers.hire.unity, a.unity + R.regained(home))) : a.unity;
    else if (at?.owner === a.owner && at.tier === "city") a.unity = R.cityLife(at, a.unity, habitsOf(s, a.owner));
    else if (a.hex === a.home && home.tier === "community" && a.unity < home.bar) a.unity = Math.min(home.bar, a.unity + R.regained(home));
    else if (a.hex === a.home && a.unity < (a.granted ?? 0)) a.unity = Math.min(a.granted!, a.unity + R.regained(home));
    if (a.won && a.hex === a.home) {
      const n = a.won * mod("songs", home, habitsOf(s, a.owner)), pl = s.players[a.owner];
      pl.culture += n; if (pl.small) pl.small.songs += n;
      say(s, "song", [a.owner], `The ${a.name} came home to ${home.name} singing. Their songs are worth ${one(n)} Culture.`, home.key);
      delete a.won;
    }
    a.moves = R.movesOf(s, a);
    if (a.siege) {
      const by = R.besiegers(s, a.siege);
      if (s.sites[a.siege].owner === a.owner || s.sites[a.siege].wreck) a.siege = null;
      else a.unity = Math.max(0, a.unity - R.campToll(s, by));
      if (by.length > 1 && R.shared(s, by) <= 0) a.spent ??= "host";
      if (a.siege && a.unity <= 0) { a.siege = null; say(s, "siege", [a.owner], `The ${a.name} had waited long enough, and broke camp.`, a.hex); }
    }
    if (a.blessed && !--a.blessed) delete a.blessed;
    if (a.hex === a.home) a.spent = null;
  }
  // Stores, truces, and places that were taken but not held
  for (const x of Object.values(s.sites)) {
    const by = R.besiegers(s, x.key);
    x.stores = by.length ? Math.max(0, (x.stores ?? 1) - R.storesEaten(s, x, by)) : Math.min(1, (x.stores ?? 1) + C.war.storesRefill);
    if (by.length && x.stores <= 0) for (const a of s.armies) if (a.hex === x.key) a.health -= C.army.unfedDamage;
    if (x.raided) x.raided--;
    if (x.truce && --x.truce.left <= 0) x.truce = null;
    if (x.terms && x.terms.turn < s.turn) x.terms = null;
    if (!x.held) continue;
    const g = R.armyAt(s, x.key);
    if (g?.owner === x.owner) { if (--x.held.left <= 0) x.held = null; continue; }
    const from = x.held.from, was = x.owner;
    if (from >= 0 && !s.players[from].alive || from < 0 && x.tier !== "city") { x.held = null; continue; }
    Object.assign(x, { owner: from, held: null, resent: undefined, works: [], idle: false, defunded: false, cooldown: 0, lastPay: null });
    say(s, "occupy", [was, from], `With no army to hold it, ${x.name} went back to ${from < 0 ? "its own people" : `the ${s.players[from].name}`}.`, x.key);
  }
  rehome(s);
  for (const a of s.armies) if (a.health <= 0.02) say(s, "army", [a.owner], `The ${a.name} melted away.`, a.hex);
  s.armies = s.armies.filter((a) => a.health > 0.02);

  // Secession
  for (const at of atRisk) {
    const x = s.sites[at.key];
    if (x.owner < 0) continue; // its own army has just taken it
    if (next(s) < C.defund.secessionChance * Math.max(0, 1 + extra("secession", x, habitsOf(s, x.owner)))) {
      const was = x.owner;
      breakAway(s, x);
      say(s, "secede", s.players.map((p) => p.id), `Unpaid and unthanked, ${x.name} broke from the ${s.players[was].name} and is now a free City.`, x.key);
    } else say(s, "secede", [x.owner], `${x.name} got nothing this turn. It may secede.`, x.key);
  }
  if (atRisk.length) rehome(s);
  forgetting(s);

  fiefs(s);
  if (s.powers) powersTurn(s);
  s.history.push({ culture: s.players.map((p) => p.culture), sites: s.players.map((p) => R.sitesOf(s, p.id).length) });
  checkSurvivors(s);
  if (!s.over && s.turn >= C.match.turns) {
    const best = Math.max(...s.players.filter((p) => p.alive).map((p) => p.culture));
    finish(s, s.players.find((p) => p.alive && p.culture === best)!.id);
  }
  if (s.market) for (const g of ["grain", "materials"] as const) s.market[g] *= 1 - C.trade.recovery;
  if (!s.over) s.turn++;
  return s;
}
