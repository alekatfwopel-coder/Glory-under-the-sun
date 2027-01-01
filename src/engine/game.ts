import { CONFIG as C } from "../config.ts";
import { adopt, whyNoCustom } from "./customs.ts";
import { causes, habitsOf, mod } from "./effects.ts";
import * as F from "./formulas.ts";
import { distance } from "./hex.ts";
import { generateMap } from "./map.ts";
import { armyName, PEOPLES, placeName } from "./names.ts";
import { next } from "./rng.ts";
import * as R from "./rules.ts";
import type { Action, Army, EventKind, Flow, GameState, HexKey, Personality, Site } from "./types.ts";

const NO_FLOW: Flow = { grown: 0, eaten: 0, spoiled: 0, hungry: 0, sold: 0, spent: 0, bills: 0, gold: 0 };
export interface Setup { seed: number; players: { human: boolean; personality: Personality; name?: string }[] }

export function newGame({ seed, players }: Setup): GameState {
  if (players.length !== 2 && players.length !== 3) throw new Error("2 or 3 players");
  const rng = { rng: seed | 0 };
  const map = generateMap(rng, players.length);
  const s: GameState = {
    seed, rng: rng.rng, turn: 1, map,
    players: players.map((p, id) => ({
      id, name: p.name ?? PEOPLES[id], human: p.human, personality: p.personality,
      goods: { ...C.match.startingGoods }, culture: 0, cultureFromConquest: 0, ideas: 0, alive: true,
    })),
    sites: {}, armies: [], nextArmyId: 1, events: [], history: [],
    stats: { advances: [], conquests: [], secessions: [], cityTurns: players.map(() => 0), forcedTurns: players.map(() => 0), unpaidTurns: players.map(() => 0), flow: players.map(() => ({ ...NO_FLOW })) },
    market: { grain: 0, materials: 0 },
    over: false, winner: null,
  };
  map.starts.forEach((keys, p) => keys.forEach((k) => { addSite(s, k, p).bar = C.match.startingExtraction; }));
  return s;
}

function addSite(s: GameState, k: HexKey, owner: number): Site {
  const used = new Set(Object.values(s.sites).map((x) => x.name)), { type, traits, poor } = s.map.hexes[k].spot!;
  return (s.sites[k] = {
    key: k, name: placeName(s, used), type, ...(traits ? { traits: [...traits] } : {}), ...(poor ? { poor } : {}), tier: "settlement", owner,
    bar: 0, debt: 0, trouble: 0, unpaid: false, buildings: [], defunded: false, cooldown: 0, lastPay: null, wreck: 0, secededFrom: null,
  });
}
const say = (s: GameState, kind: EventKind, players: number[], text: string, hex?: HexKey, marks?: [string, string][]) =>
  s.events.push({ turn: s.turn, kind, players: players.filter((p) => p >= 0), text, hex, ...(marks ? { marks } : {}) });
/** The map never changes, so it is shared rather than copied. */
const copy = (s: GameState): GameState => ({ ...structuredClone({ ...s, map: null }), map: s.map }) as GameState;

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
      return null;
    }
    case "found": {
      if (!s.map.hexes[a.site]?.spot || R.hidden(s, p, a.site)) return "Nothing to work here.";
      if (s.sites[a.site]) return "Already settled.";
      if (!R.inFoundingRange(s, p, a.site)) return `Must be within ${C.founding.range} hexes of one of your sites.`;
      const g = R.armyAt(s, a.site);
      if (g && g.owner !== p) return "An enemy army is camped here.";
      if (goods.materials < R.foundingCost(s, p, a.site)) return `Costs ${R.foundingCost(s, p, a.site)} materials.`;
      return null;
    }
    case "build": {
      const x = own(a.site), b = C.slots.buildings[a.building];
      if (!x) return "Not your site.";
      if (b.tier !== x.tier) return "Wrong kind of site.";
      if (x.buildings.includes(a.building)) return "Already built.";
      if (x.wreck) return "In ruins.";
      if (x.buildings.length >= C.slots.unlockAt[x.tier].length) return "Both slots are used.";
      if (x.buildings.length >= R.slotsOpen(x)) return `Next slot opens at ${C.slots.unlockAt[x.tier][x.buildings.length]}.`;
      if (goods[b.good] + 1e-9 < R.buildCost(x, a.building)) return `Costs ${Math.ceil(R.buildCost(x, a.building) - 1e-9)} ${b.good}.`;
      return null;
    }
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
      const cost = R.buyGold(s, a.good, a.amount);
      return goods.gold + 1e-9 < cost ? `Costs ${Math.ceil(cost)} gold.` : null;
    }
    case "custom": return whyNoCustom(s, p, a.id);
    case "raise": {
      const x = own(a.site);
      if (!x) return "Not your site.";
      if (x.tier === "settlement") return "Settlements can't raise armies.";
      if (x.wreck) return "In ruins.";
      if (x.tier === "community" && x.bar < C.unity.armyUnlock) return `Needs ${C.unity.armyUnlock}% Unity.`;
      if (R.armyHomedAt(s, a.site)) return "Its army is already in the field.";
      if (R.armyAt(s, a.site)) return "Another army is standing here.";
      const good = x.tier === "city" ? "gold" : "grain";
      if (goods[good] < C.army.raiseCost) return `Costs ${C.army.raiseCost} ${good}.`;
      return null;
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
      if (a.choice === "sack" && x) return R.sackBan(x, p);
      return null;
    }
  }
}

/** Applies one action and returns the new state. The state passed in is never changed. */
export function act(prev: GameState, p: number, a: Action): GameState {
  const no = whyNot(prev, p, a);
  if (no) throw new Error(no);
  const s = copy(prev), me = s.players[p];
  switch (a.type) {
    case "advance": {
      const x = s.sites[a.site], to = x.tier === "settlement" ? "community" : "city";
      s.stats.advances.push({ turn: s.turn, owner: p, to, bar: x.bar, type: x.type });
      say(s, "advance", [p], `${x.name} became a ${to === "city" ? "City" : "Community"}, inheriting ${Math.round(x.bar)} ${to === "city" ? "Unity" : "Extraction"}.`, x.key);
      Object.assign(x, { tier: to, debt: x.bar, bar: 0, trouble: 0, unpaid: false, buildings: [], lastPay: null });
      break;
    }
    case "found": {
      me.goods.materials -= R.foundingCost(s, p, a.site);
      const x = addSite(s, a.site, p);
      say(s, "found", [p], `${me.name} founded ${x.name}.`, x.key);
      break;
    }
    case "build": {
      const x = s.sites[a.site], b = C.slots.buildings[a.building];
      me.goods[b.good] = Math.max(0, me.goods[b.good] - R.buildCost(x, a.building));
      x.buildings.push(a.building);
      if ("cultureLump" in b) me.culture += R.monumentCulture(x);
      break;
    }
    case "defund": {
      const x = s.sites[a.site];
      x.defunded = !x.defunded;
      x.cooldown = C.defund.cooldown;
      say(s, "defund", [p], x.defunded ? `You cut funding to ${x.name}.` : `You restored funding to ${x.name}.`, x.key);
      break;
    }
    case "sell": case "buy": {
      const m = (s.market ??= { grain: 0, materials: 0 }), n = a.type === "sell" ? a.amount : -a.amount;
      const gold = a.type === "sell" ? R.saleGold(s, a.good, a.amount) : R.buyGold(s, a.good, a.amount), f = s.stats.flow?.[p];
      me.goods[a.good] -= n;
      me.goods.gold = Math.max(0, me.goods.gold + (a.type === "sell" ? gold : -gold));
      m[a.good] += n;
      if (f) f[a.type === "sell" ? "sold" : "spent"] += gold;
      break;
    }
    case "custom": {
      adopt(s, p, a.id);
      say(s, "custom", s.players.map((q) => q.id), `${me.name} took up the custom of ${C.customs.list[a.id].name}.`);
      break;
    }
    case "raise": {
      const x = s.sites[a.site];
      me.goods[x.tier === "city" ? "gold" : "grain"] -= C.army.raiseCost;
      s.armies.push({
        id: s.nextArmyId++, name: armyName(s, new Set(s.armies.map((y) => y.name))), owner: p, home: x.key, hex: x.key,
        health: C.army.startHealth, unity: x.tier === "city" ? x.debt : x.bar, moves: 0,
      });
      break;
    }
    case "disband": s.armies = s.armies.filter((x) => x.id !== a.army); break;
    case "move": {
      const army = s.armies.find((x) => x.id === a.army)!;
      army.moves -= R.reachable(s, army).get(a.to)!;
      army.hex = a.to;
      break;
    }
    case "attack": attack(s, s.armies.find((x) => x.id === a.army)!, a.to, a.choice); break;
  }
  checkSurvivors(s);
  return s;
}

function attack(s: GameState, army: Army, to: HexKey, choice: "occupy" | "sack") {
  const p = army.owner, me = s.players[p];
  const site = s.sites[to] as Site | undefined, foe = R.armyAt(s, to);
  const victim = site ? site.owner : foe!.owner;
  const place = site ? site.name : "open desert", them = victim >= 0 ? s.players[victim].name : "the free city";
  const roll = () => 1 - C.combat.luck + 2 * C.combat.luck * next(s);
  const atk = R.strengthOf(s, army) * roll(), def = R.defenceAt(s, to) * roll();
  army.hex = R.targets(s, army).get(to)!;
  army.moves = 0;

  if (atk <= def) {
    s.armies = s.armies.filter((x) => x !== army);
    if (foe) foe.health *= 1 - R.battleLoss(atk, def);
    say(s, "battle", [p, victim], `The ${army.name} of ${me.name} broke against ${them} at ${place}.`, to);
    return;
  }
  army.health *= 1 - R.battleLoss(def, atk, site ? mod("attackerLoss", site, []) : 1);
  if (foe) s.armies = s.armies.filter((x) => x !== foe);
  if (!site) {
    army.hex = to;
    say(s, "battle", [p, victim], `The ${army.name} of ${me.name} destroyed the ${foe!.name} in the open desert.`, to);
    return;
  }
  const o = R.outcome(site, army.unity, choice, p);
  const working = { name: site.name, luxury: site.tier === "city" ? site.bar - o.luxuryAfter : 0, unity: army.unity - o.armyUnity, before: army.unity };
  const won: [string, string][] = o.culture > 0 ? [[`${Math.round(o.culture)} Culture`, `calc:won:${s.stats.conquests.length}`]] : [];
  army.unity = o.armyUnity;
  me.culture += o.culture;
  me.cultureFromConquest += o.culture;
  if (site.tier === "city" && choice === "sack") {
    Object.assign(site, { bar: o.luxuryAfter, wreck: C.conquest.repairTurns, buildings: [], defunded: false, cooldown: 0, lastPay: null });
    s.stats.conquests.push({ turn: s.turn, owner: p, from: victim, kind: "sack", culture: o.culture, ...working });
    say(s, "sack", [p, victim], `${me.name} sacked ${site.name} for ${Math.round(o.culture)} Culture and left it in ruins.`, to, won);
    return;
  }
  const city = site.tier === "city";
  if (city) site.bar = o.luxuryAfter;
  if (site.tier === "community") site.bar *= 1 - C.combat.seizedCommunityUnityLoss;
  Object.assign(site, { owner: p, defunded: false, cooldown: 0, trouble: 0, unpaid: false, lastPay: null, secededFrom: null });
  army.hex = to;
  rehome(s);
  s.stats.conquests.push({ turn: s.turn, owner: p, from: victim, kind: city ? "occupy" : "seize", culture: o.culture, ...working });
  say(s, "occupy", [p, victim], `${me.name} took ${site.name} from ${them}${o.culture > 0 ? `, for ${Math.round(o.culture)} Culture` : ""}.`, to, won);
}

/** Armies whose home was lost answer to the nearest free Community or City, or scatter. */
function rehome(s: GameState) {
  s.armies = s.armies.filter((a) => {
    const h = s.sites[a.home];
    if (h.owner === a.owner && h.tier !== "settlement") return true;
    const to = R.sitesOf(s, a.owner)
      .filter((x) => x.tier !== "settlement" && !s.armies.some((b) => b !== a && b.home === x.key))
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
    say(s, "end", s.players.map((x) => x.id), `${pl.name} hold no land and are gone from the desert.`);
  }
  const alive = s.players.filter((x) => x.alive);
  if (alive.length <= 1) finish(s, alive[0]?.id ?? null);
}
function finish(s: GameState, winner: number | null) {
  if (s.over) return;
  s.over = true;
  s.winner = winner;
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
      if (st === "forced") {
        s.stats.forcedTurns[p.id]++;
        if (x.lastPay !== "forced") say(s, "defund", [p.id], `There wasn't enough gold for ${x.name}, so it was defunded.`, k);
      }
      if (st === "unpaid") { s.stats.unpaidTurns[p.id]++; atRisk.push(x); }
      x.lastPay = st;
    }
    for (const id of b.unpaidArmies) {
      const a = s.armies.find((x) => x.id === id)!;
      say(s, "army", [p.id], `The ${a.name} went unpaid and disbanded.`, a.hex);
      s.armies = s.armies.filter((x) => x !== a);
    }
    for (const id of b.unfedArmies) {
      const a = s.armies.find((x) => x.id === id)!;
      a.health -= C.army.unfedDamage;
      say(s, "army", [p.id], `The ${a.name} went hungry.`, a.hex);
    }
    for (const k of Object.keys(s.sites)) if (s.sites[k].owner === p.id) s.sites[k].unpaid = b.unpaidTrouble.includes(k);
    for (const k of Object.keys(s.sites)) if (s.sites[k].owner === p.id) {
      const x = s.sites[k], now = b.hungry.includes(k);
      if (now && !x.hungry) say(s, "hunger", [p.id], `There wasn't enough grain for ${x.name}. ${x.tier === "city" ? "It made half its Culture." : "Its Unity stopped growing."}`, k);
      x.hungry = now;
    }
    for (const k of b.paidRepairs) if (--s.sites[k].wreck === 0) say(s, "repair", [p.id], `${s.sites[k].name} has been rebuilt.`, k);
  }

  // Trouble at 100%
  for (const x of Object.values(s.sites)) if (x.trouble > 0) {
    const n = x.trouble, a = R.armyHomedAt(s, x.key), habits = habitsOf(s, x.owner), m = F.bite(x, habits), why = `calc:trouble:${n}:${x.tier}:0:${causes("trouble", x, habits).map((c) => c.id).join("+")}`;
    if (x.tier === "community" && a) a.health -= C.threshold.armyDamagePerTurn * n * m;
    const words = x.tier === "settlement"
      ? ["A gallery slumped at", "Workers downed tools at", "A collapse buried the works at", "Riots broke out at"]
      : ["Old families quarrelled in", "A blood feud split", "Strangers were stoned in", "Clans took up arms in"];
    say(s, "trouble", [x.owner], `${words[Math.min(3, Math.floor((n - 1) / 3))]} ${x.name}. Cost ${F.troubleCost(n, m)} ${x.tier === "settlement" ? "materials" : "grain"}, output down ${Math.round(100 * F.troubleCut(n, false, m))}%.`, x.key,
      [[`${F.troubleCost(n, m)} ${x.tier === "settlement" ? "materials" : "grain"}`, why], [`${Math.round(100 * F.troubleCut(n, false, m))}%`, why]]);
  }

  // Bars
  let flood = 0;
  if (R.turnsToFlood(s.turn) === 0) {
    const r = next(s);
    let i = 0, acc = C.flood.chances[0] as number;
    while (r > acc && i < C.flood.strengths.length - 1) acc += C.flood.chances[++i];
    flood = C.flood.strengths[i];
    say(s, "flood", s.players.map((p) => p.id), `The river rose ${["low", "well", "high"][i]}, washing ${flood} Extraction from every floodplain.`);
  }
  for (const k of Object.keys(s.sites)) {
    const x = s.sites[k];
    if (x.owner < 0) { x.debt = F.drain(x.debt); continue; } // a free City keeps its Luxury as it is
    s.sites[k] = F.stepBars(x, { seep: seep[k], flood: x.type === "floodplain" ? flood : 0, hungry: x.hungry, habits: habitsOf(s, x.owner) });
    if (x.cooldown > 0) s.sites[k].cooldown--;
  }

  // Armies
  for (const a of s.armies) {
    const at = s.sites[a.hex], home = s.sites[a.home];
    a.health -= R.attrition(s, a);
    if (a.hex === a.home && !books[a.owner]!.unfedArmies.includes(a.id)) a.health = Math.min(1, a.health + C.army.healPerTurn);
    if (at?.owner === a.owner && at.tier === "city") a.unity = R.cityLife(at, a.unity);
    else if (a.hex === a.home && home.tier === "community" && a.unity < home.bar) a.unity = Math.min(home.bar, a.unity + C.army.unityPerTurnAtHome);
    a.moves = C.army.moves;
  }
  for (const a of s.armies) if (a.health <= 0.02) say(s, "army", [a.owner], `The ${a.name} melted away.`, a.hex);
  s.armies = s.armies.filter((a) => a.health > 0.02);

  // Secession
  for (const at of atRisk) {
    const x = s.sites[at.key];
    if (next(s) < C.defund.secessionChance) {
      const was = x.owner;
      Object.assign(x, { owner: -1, secededFrom: was, defunded: false, cooldown: 0, lastPay: null });
      s.stats.secessions.push({ turn: s.turn, owner: was });
      s.armies = s.armies.filter((a) => !(a.owner === was && a.hex === x.key));
      say(s, "secede", s.players.map((p) => p.id), `Unpaid and unthanked, ${x.name} broke from ${s.players[was].name} and is now a free City.`, x.key);
    } else say(s, "secede", [x.owner], `${x.name} got nothing this turn. It may secede.`, x.key);
  }
  if (atRisk.length) rehome(s);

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
