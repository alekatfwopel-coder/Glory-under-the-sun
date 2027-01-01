import { CONFIG as C } from "../config.ts";
import { habitsOf } from "../engine/effects.ts";
import * as F from "../engine/formulas.ts";
import { offerOf, plan, slotsOpen, slotsUsed } from "../engine/build.ts";
import { act, resolveTurn, whyNot } from "../engine/game.ts";
import { distance, neighbours } from "../engine/hex.ts";
import * as R from "../engine/rules.ts";
import type { Action, Army, GameState, Good, HexKey, Site } from "../engine/types.ts";

/** `truce` stops an AI from starting fights; used to test the "if left alone" leg of the triangle. */
export interface AiOptions { truce?: boolean }

/** Plays one rival's whole turn using only the public actions. */
export function aiTurn(start: GameState, p: number, opts: AiOptions = {}): GameState {
  let s = start;
  const P = C.ai[s.players[p].personality];
  if (!s.players[p].alive || s.over) return s;
  const tryAct = (a: Action) => {
    if (whyNot(s, p, a)) return false;
    s = act(s, p, a);
    return true;
  };
  const left = () => C.match.turns - s.turn + 1;

  /** Would the gold hold out for the next while with one more City (or a captured one at `luxury`)? */
  const canFund = (extraLuxury = 0) => {
    const L = R.ledger(s, p), span = Math.min(P.lookahead, left());
    const income = L.income.filter((l) => l.good === "gold").reduce((t, l) => t + l.amount, 0);
    const spare = (["grain", "materials"] as const).reduce((t, g) => t + Math.max(0, L.net[g]) * 0.5, 0) / C.trade.surplusPerGold;
    const cities = R.sitesOf(s, p).filter((x) => x.tier === "city"), habits = habitsOf(s, p);
    let gold = s.players[p].goods.gold;
    for (let t = 0; t < span; t++) {
      gold += income + spare - [...cities, { tier: "city", bar: extraLuxury, buildings: [] as Site["buildings"] } as Site].reduce((b, x) => b + F.bill({ ...x, bar: x.bar + t }, habits), 0);
      if (gold < 0) return false;
    }
    return true;
  };

  /** Grain gained a turn once today's Cities have grown a while, leaving aside what rots in a full store. */
  const grainTrend = () => {
    const L = R.ledger(s, p), cities = R.sitesOf(s, p).filter((x) => x.tier === "city");
    return L.net.grain + L.spoiled - cities.reduce((t, x) => t + F.appetite({ ...x, bar: x.bar + Math.min(left(), C.ai.foodAhead) }, habitsOf(s, p)) - R.mealOf(s, x), 0);
  };

  // ---- Turn Ideas into customs, in the order its temperament likes ----
  for (const id of P.customs) tryAct({ type: "custom", id });

  // ---- War first, while the board is known ----
  const value = (x: Site | undefined, a: Army): { worth: number; choice: "occupy" | "sack" } => {
    if (!x) return { worth: 14, choice: "occupy" };
    if (x.tier !== "city") return { worth: x.tier === "community" ? 22 : 16, choice: "occupy" };
    const sack = R.sackBan(x, p) ? 0 : R.outcome(x, a.unity, "sack", p).culture * P.sackBias;
    const keep = R.outcome(x, a.unity, "occupy", p).culture + (canFund(x.bar * 0.85) ? 0.5 * left() * F.cityCulture({ ...x, wreck: 0 }, 0, habitsOf(s, p)) : 0);
    return keep > sack ? { worth: keep, choice: "occupy" } : { worth: sack, choice: "sack" };
  };
  const threats = () => s.armies.filter((e) => e.owner !== p && R.sitesOf(s, p).some((x) => distance(x.key, e.hex) <= 3));
  const goTo = (a: Army, goal: HexKey) => {
    const step = stepTowards(s, a, goal);
    if (step) tryAct({ type: "move", army: a.id, to: step });
  };

  for (const { id } of R.armiesOf(s, p)) {
    const army = () => s.armies.find((x) => x.id === id);
    let a = army()!;
    const near = threats();
    const guarding = s.sites[a.hex]?.owner === p && near.some((e) => distance(e.hex, a.hex) <= 3 && R.strengthOf(s, e) > R.siteDefence(s, s.sites[a.hex]));

    const options = [...R.targets(s, a).keys()]
      .filter(() => !opts.truce)
      .map((k) => ({ k, pre: R.previewBattle(s, a, k)!, ...value(s.sites[k], a) }))
      .filter((o) => o.pre.chance >= P.attackChance && (P.searchRange > 0 || near.some((e) => e.hex === o.k)))
      .map((o) => ({ ...o, score: o.worth * o.pre.chance - 14 * (1 - o.pre.healthAfter / a.health) - (guarding ? 10 : 0) }))
      .sort((x, y) => y.score - x.score);
    if (options[0]?.score > 0) { tryAct({ type: "attack", army: id, to: options[0].k, choice: options[0].choice }); continue; }
    if (guarding) continue;

    // Answer a threat to an undefended site
    const exposed = near
      .flatMap((e) => R.sitesOf(s, p).filter((x) => distance(x.key, e.hex) <= 2 && !R.armyAt(s, x.key) && R.siteDefence(s, x) < R.strengthOf(s, e)))
      .sort((x, y) => (y.tier === "city" ? 1 : 0) - (x.tier === "city" ? 1 : 0) || distance(x.key, a.hex) - distance(y.key, a.hex))[0];
    if (exposed && distance(exposed.key, a.hex) <= 4) { goTo(a, exposed.key); continue; }

    if (P.searchRange > 0 && !opts.truce && a.unity >= P.marchUnity && a.health >= (a.hex === a.home ? 0.85 : 0.5)) {
      const strength = R.strengthOf(s, a);
      const goal = Object.values(s.sites)
        .filter((x) => x.owner !== p && !x.wreck && distance(x.key, a.home) <= P.searchRange)
        .map((x) => ({ x, score: (value(x, a).worth * R.winChance(strength * 0.92, R.defenceAt(s, x.key))) / (3 + distance(x.key, a.hex)) }))
        .sort((m, n) => n.score - m.score)[0];
      if (goal && goal.score > 0.8) { goTo(a, goal.x.key); continue; }
    }
    a = army()!;
    if (a.hex !== a.home) goTo(a, a.home);
  }

  // ---- Advance sites ----
  const working = (g?: Good) =>
    R.sitesOf(s, p).filter((x) => x.tier === "settlement" && (!g || C.siteTypes[x.type].good === g)).length;
  const pull = (x: Site) => (x.traits ?? []).reduce((t, id) => t + (C.ai.cityPull[id] ?? 0), 0);
  /** The bar at which it would like to advance a site. */
  const aimOf = (x: Site) => x.tier === "community" ? P.unityTarget - pull(x) / 2 : Math.min(F.ceiling(x), P.extractionTarget * (x.type === "floodplain" ? 0.6 : 1) + (C.siteTypes[x.type].good === "gold" ? P.oasisPatience : 0) - pull(x));
  /** A Settlement whose goods it can't do without for now. */
  const staying = (x: Site) => { const good = C.siteTypes[x.type].good; return x.tier === "settlement" && (working(good) <= (good === "materials" ? P.keepMines : C.ai.keepWorking[good]) || (good === "grain" && grainTrend() < C.ai.farmsWanted)); };
  for (const { key: k } of R.sitesOf(s, p).sort((a, b) => b.bar + pull(b) - a.bar - pull(a))) {
    const x = s.sites[k];
    if (x.tier === "settlement") {
      const good = C.siteTypes[x.type].good, aim = aimOf(x);
      const spareGood = working(good) > (good === "materials" ? P.keepMines : C.ai.keepWorking[good]) && !(good === "grain" && grainTrend() < C.ai.farmsWanted);
      const spareSite = working() - 1 >= Math.max(C.ai.keepSettlements, P.settlementShare * R.sitesOf(s, p).length);
      if ((x.bar >= aim && spareGood && spareSite) || x.trouble >= (spareGood ? 2 : 8)) tryAct({ type: "advance", site: k });
    } else if (x.tier === "community") {
      const cities = R.sitesOf(s, p).filter((y) => y.tier === "city").length;
      if (left() > 8 && ((cities < P.maxCities && x.bar >= aimOf(x) && canFund()) || x.trouble >= (P.maxCities > 1 ? 2 : 6))) tryAct({ type: "advance", site: k });
    }
  }

  // ---- Raise armies ----
  const seats = R.sitesOf(s, p).filter((x) => x.tier !== "settlement");
  for (const x of seats.sort((a, b) => b.bar - a.bar)) {
    if (R.armiesOf(s, p).length >= Math.ceil(seats.length * P.armyShare)) break;
    if (x.tier === "city" && !canFund()) continue;
    if (x.tier === "community" && R.ledger(s, p).net.grain < C.army.grainUpkeep && s.players[p].goods.grain < 60) continue;
    tryAct({ type: "raise", site: x.key });
  }

  // ---- Found new sites where the mix is thinnest ----
  const need: Record<Good, number> = { gold: P.goldNeed, grain: P.grainNeed + (grainTrend() < C.ai.farmsNeeded ? C.ai.farmPull : 0), materials: P.materialsNeed };
  /** Would this poor spot earn back its price before the end? */
  const repays = (k: HexKey) => {
    const good = C.siteTypes[s.map.hexes[k].spot!.type].good, each = (g: Good) => (g === "gold" ? 1 : 1 / C.trade.surplusPerGold), n = left();
    let earned = 0;
    for (let t = 1; t < n; t++) earned += R.prospect(s, p, k, Math.min(90, t * C.extraction.growth)) * each(good);
    return earned > R.foundingCost(s, p, k) * each("materials") * C.ai.roughReturn;
  };
  const rough = Object.keys(s.map.hexes).filter((k) => s.map.hexes[k].spot?.poor && !s.sites[k] && !R.hidden(s, p, k) && R.inFoundingRange(s, p, k) && repays(k));
  for (let i = 0; i < 2 && left() > 15; i++) {
    const mine = R.sitesOf(s, p).filter((x) => x.tier === "settlement");
    const have = (g: Good) => mine.filter((x) => C.siteTypes[x.type].good === g).length / Math.max(1, mine.length);
    const spot = Object.keys(s.map.hexes)
      .filter((k) => s.map.hexes[k].spot && (!s.map.hexes[k].spot.poor || rough.includes(k)) && !whyNot(s, p, { type: "found", site: k }))
      .map((k) => {
        const g = C.siteTypes[s.map.hexes[k].spot!.type].good;
        const close = Math.min(...R.sitesOf(s, p).map((x) => distance(x.key, k)));
        const foe = Math.min(9, ...s.armies.filter((a) => a.owner !== p).map((a) => distance(a.hex, k)));
        const land = (s.map.hexes[k].spot!.traits ?? []).reduce((t, id) => t + C.land.traits[id].worth, 0) * C.ai.landPull;
        return { k, score: land + (need[g] - have(g)) * 10 - close * 0.4 - R.pollutionCut(s, k) * 5 - (foe <= 2 ? 6 : 0) };
      })
      .sort((a, b) => b.score - a.score)[0];
    if (!spot || !tryAct({ type: "found", site: spot.k })) break;
  }

  // ---- Build, once founding has had first call on materials ----
  const frontier = left() > 15 && Object.keys(s.map.hexes).some((k) => s.map.hexes[k].spot && !s.sites[k] && !R.hidden(s, p, k) && R.inFoundingRange(s, p, k));
  const mood = (["builder", "raider", "balanced"] as const).indexOf(s.players[p].personality);
  const aside = rough.length ? R.foundingCost(s, p, rough[0]) : frontier ? R.foundingCost(s, p) * C.ai.foundFirst : 20;
  for (const { key: k } of R.sitesOf(s, p).sort((a, b) => b.bar - a.bar)) {
    const x = s.sites[k];
    if (slotsUsed(x) >= slotsOpen(x)) continue;
    const grow = Math.max(0.1, F.growthOf(x, habitsOf(s, p))), due = x.tier === "city" ? Infinity : x.tier === "community" && P.maxCities < 2 ? 40 : staying(x) ? 30 : Math.max(0, aimOf(x) - x.bar) / grow;
    const fit = offerOf(s, x).filter((b) => plan(b).want[mood] >= C.ai.wantAtLeast && !whyNot(s, p, { type: "build", site: k, building: b })).sort((a, b) => plan(b).want[mood] - plan(a).want[mood]);
    for (const b of fit) {
      const d = plan(b), cost = R.buildCost(x, b), net = R.ledger(s, p).net;
      // Worth starting only if there is time to enjoy it, and if the stores can carry it beside new sites.
      if (d.turns + (d.effects.every((e) => e.on === "now") ? 1 : C.ai.payback[x.tier]) > Math.min(due, left())) continue;
      if (d.good === "gold" ? !canFund() || s.players[p].goods.gold + net.gold * d.turns < cost + 60 : s.players[p].goods.materials + Math.min(net.materials, 15) * d.turns * 0.7 < cost + aside) continue;
      if ((b === "festival" || b === "baths") && !canFund(10)) continue;
      if (tryAct({ type: "build", site: k, building: b })) break;
    }
  }
  for (const x of R.sitesOf(s, p)) if (x.card) tryAct({ type: "answer", site: x.key, answer: 0 });

  // ---- Sell what is left over ----
  for (const good of ["grain", "materials"] as const) {
    const net = good === "grain" ? grainTrend() : R.ledger(s, p).net.materials;
    const keep = C.ai.reserve[good] + (good === "materials" && left() > 15 ? R.foundingCost(s, p, rough.find((k) => !s.sites[k])) : 30) + Math.max(0, -net) * Math.min(left(), 10);
    // A flooded market pays badly, so it holds some back unless it needs the gold or the match is ending.
    const room = canFund() && left() > 10 ? Math.max(0, -C.trade.halving * Math.log2(C.ai.dumpLimit) - R.glut(s, good)) : Infinity;
    const extra = Math.floor(Math.min(room, s.players[p].goods[good] - keep));
    if (extra >= C.trade.lot) tryAct({ type: "sell", good, amount: extra });
  }

  // ---- Buy grain rather than let anyone go hungry ----
  const L = R.ledger(s, p);
  if (L.hungry.length || L.unfedArmies.length) {
    const eat = (x: Site) => R.mealOf(s, x), need = R.sitesOf(s, p).reduce((t, x) => t + eat(x), 0) + R.armiesOf(s, p).reduce((t, a) => { const w = R.armyPay(s, a); return t + (w.good === "grain" ? w.amount : 0); }, 0);
    const grown = L.income.filter((l) => l.good === "grain").reduce((t, l) => t + l.amount, 0);
    const short = Math.ceil(need - grown - s.players[p].goods.grain) + 1;
    if (short > 0) tryAct({ type: "buy", good: "grain", amount: Math.max(C.trade.lot, Math.min(short, R.affordable(s, "grain", L.after.gold))) });
  }
  return s;
}

/** The hex to stop on this turn when marching to a goal, going around hostile ground. */
function stepTowards(s: GameState, a: Army, goal: HexKey): HexKey | null {
  const far = new Map<HexKey, number>([[goal, 0]]);
  let edge = [goal];
  while (edge.length && !far.has(a.hex)) {
    const nextEdge: HexKey[] = [];
    for (const k of edge) for (const n of neighbours(k)) {
      const h = s.map.hexes[n];
      if (!h || h.terrain === "mountain" || far.has(n)) continue;
      if (n !== a.hex && ((s.sites[n] && s.sites[n].owner !== a.owner) || s.armies.some((x) => x.hex === n && x.owner !== a.owner))) continue;
      far.set(n, far.get(k)! + 1); nextEdge.push(n);
    }
    edge = nextEdge;
  }
  const here = far.get(a.hex);
  if (here === undefined) return null;
  const best = [...R.reachable(s, a).keys()].filter((k) => far.has(k)).sort((x, y) => far.get(x)! - far.get(y)!)[0];
  return best && best !== a.hex && far.get(best)! < here ? best : null;
}

/** Plays every AI's turn in the given order, then ends the turn. */
export function playRound(s: GameState, order: number[], opts?: AiOptions): GameState {
  for (const p of order) if (!s.players[p].human) s = aiTurn(s, p, opts);
  return resolveTurn(s);
}
