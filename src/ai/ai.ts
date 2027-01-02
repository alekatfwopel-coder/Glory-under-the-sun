import { CONFIG as C } from "../config.ts";
import { habitsOf, keepsGod, mod } from "../engine/effects.ts";
import * as F from "../engine/formulas.ts";
import type { StoryId } from "../stories.ts";
import { chapterOf, offerOf, plan, slotsOpen, slotsUsed } from "../engine/build.ts";
import { carryOut, draft, resolveTurn, whyNot } from "../engine/game.ts";
import { distance, neighbours } from "../engine/hex.ts";
import * as H from "../engine/faith.ts";
import * as W from "../engine/powers.ts";
import { chance } from "../engine/hash.ts";
import * as I from "../engine/ideas.ts";
import * as R from "../engine/rules.ts";
import type { Action, Army, CustomId, GameState, Good, HexKey, Power, Prize, Site } from "../engine/types.ts";

/** `truce` stops an AI from starting fights; used to test the "if left alone" leg of the triangle. */
export interface AiOptions { truce?: boolean }

/** Plays one rival's whole turn using only the public actions. */
export function aiTurn(start: GameState, p: number, opts: AiOptions = {}): GameState {
  let s = start;
  const who = s.players[p].people, P = { ...C.ai[s.players[p].personality], ...(who ? C.peoples[who].ai : {}) };
  if (!s.players[p].alive || s.over) return s;
  s = draft(start); // one copy for the whole turn, rather than one for every move
  /** Its ledger, worked out again only after it has done something. */
  let known: R.Ledger | null = null;
  const books = () => (known ??= R.ledger(s, p));
  const tryAct = (a: Action) => {
    if (whyNot(s, p, a)) return false;
    carryOut(s, p, a);
    known = null;
    return true;
  };
  const left = () => C.match.turns - s.turn + 1;

  /** Would the gold hold out for the next while with one more City (or a captured one at `luxury`)? */
  const canFund = (extraLuxury = 0) => {
    const L = books(), span = Math.min(P.lookahead, left());
    const income = L.income.filter((l) => l.good === "gold").reduce((t, l) => t + l.amount, 0);
    const spare = (["grain", "materials"] as const).reduce((t, g) => t + Math.max(0, L.net[g]) * 0.5, 0) / C.trade.surplusPerGold;
    const cities = R.sitesOf(s, p).filter((x) => x.tier === "city"), habits = habitsOf(s, p), rise = C.luxury.growth * mod("luxuryGrowth", { tier: "city", bar: 0, buildings: [] as Site["buildings"] } as Site, habits);
    let gold = s.players[p].goods.gold;
    for (let t = 0; t < span; t++) {
      gold += income + spare - [...cities, { tier: "city", bar: extraLuxury, buildings: [] as Site["buildings"] } as Site].reduce((b, x) => b + F.bill({ ...x, bar: x.bar + t * rise }, habits), 0);
      if (gold < 0) return false;
    }
    return true;
  };

  /** Grain gained a turn once today's Cities have grown a while, leaving aside what rots in a full store. */
  const grainTrend = () => {
    const L = books(), cities = R.sitesOf(s, p).filter((x) => x.tier === "city");
    return L.net.grain + L.spoiled - cities.reduce((t, x) => t + F.appetite({ ...x, bar: x.bar + Math.min(left(), C.ai.foodAhead) }, habitsOf(s, p)) - R.mealOf(s, x), 0);
  };

  // ---- Ideas: think of them, live by the ones its temperament likes, and keep them from being lost ----
  const mood = (["builder", "raider", "balanced"] as const).indexOf(s.players[p].personality), likes = (id: CustomId) => I.idea(id).want[mood];
  for (const { key } of R.sitesOf(s, p)) { const top = I.thoughts(s, s.sites[key]).sort((a, b) => likes(b) - likes(a))[0]; if (top) tryAct({ type: "think", site: key, id: top }); }
  for (const id of I.known(s, p).sort((a, b) => likes(b) - likes(a))) { const old = I.replaces(s, p, id); if (!old || likes(id) >= likes(old) + 2) tryAct({ type: "custom", id }); }
  for (const id of I.held(s, p)) if (s.players[p].ideas >= 2 * I.copyCost(s, p) && I.knownAt(s, p, id).length === 1) { const x = R.sitesOf(s, p).filter((y) => !y.knows?.includes(id) && !y.wreck).sort((a, b) => b.bar - a.bar)[0]; if (x) tryAct({ type: "copy", site: x.key, id }); }

  // ---- The two powers: take the prize, pay debts, and hire while it is allowed ----
  const temper = s.players[p].personality, gold = () => s.players[p].goods.gold;
  /** Gold it could do without, leaving enough for its next few turns. */
  const loose = () => Math.max(0, gold() + Math.min(0, books().net.gold) * 5 - 40);
  const marks = s.powers ? W.POWERS.filter((w) => { const g = W.grudges(s, w).slice(0, 2).some((x) => x.player === p); return g; }) : [];
  const liking = (w: Power, z: Prize) => z === "trade" ? (temper === "builder" ? 2.5 : 2) - (w ? (temper === "raider" ? -1 : 1) : 0) : z === "soldiers" ? (temper === "raider" ? 3.5 : 1) + (s.turn > 35 && marks.length ? 2 : 0) : likes(z);
  const favourite = (w: Power) => W.prizes(s, w, p).sort((a, b) => liking(w, b) - liking(w, a))[0];
  if (s.powers) {
    const won = W.waiting(s, p), owed = s.powers.loans[p];
    if (won) tryAct({ type: "prize", power: won.power, prize: favourite(won.power) });
    if (owed && (gold() > owed.owed * 1.6 || s.turn >= C.powers.lands - 3)) tryAct({ type: "repay" });
    for (const w of W.POWERS) if (R.dealOf(s, p, w)?.kind === "soldiers" && loose() > C.powers.hire.gold * 2.5) {
      const at = R.sitesOf(s, p).filter((x) => !W.whyNotHire(s, p, w, x.key)).sort((a, b) => ["settlement", "community", "city"].indexOf(b.tier) - ["settlement", "community", "city"].indexOf(a.tier) || b.bar - a.bar)[0];
      if (at) tryAct({ type: "hire", power: w, site: at.key });
    }
  }

  // ---- War first, while the board is known ----
  type Pick = "occupy" | "sack" | "raid";
  const value = (x: Site | undefined, a: Army): { worth: number; choice: "occupy" | "sack" } => {
    if (!x) return { worth: 7, choice: "occupy" };
    if (x.tier !== "city") return { worth: (x.tier === "community" ? 22 : 16) * P.keepBias, choice: "occupy" };
    const sack = R.sackBan(x, p) ? 0 : R.outcome(x, a.unity, "sack", p).culture * P.sackBias;
    const keep = R.outcome(x, a.unity, "occupy", p).culture + (canFund(x.bar * 0.85) ? 0.5 * left() * F.cityCulture({ ...x, wreck: 0 }, 0, habitsOf(s, p)) : 0);
    return keep > sack ? { worth: keep, choice: "occupy" } : { worth: sack, choice: "sack" };
  };
  const raidWorth = (x: Site) => { const l = R.loot(s, x, p); return (4 + (l.good === "gold" ? l.amount / 3 : l.amount / 9)) * P.raidBias; };
  const threats = () => s.armies.filter((e) => e.owner !== p && R.sitesOf(s, p).some((x) => distance(x.key, e.hex) <= 3));
  const goTo = (a: Army, goal: HexKey) => {
    const step = stepTowards(s, a, goal);
    if (step) tryAct({ type: "move", army: a.id, to: step });
  };

  // Offers from besiegers
  for (const x of R.sitesOf(s, p)) if (x.terms) {
    const by = R.besiegers(s, x.key), soon = Math.max(0, ...R.siegeForecast(s, by, x, 3)), later = Math.max(0, ...R.siegeForecast(s, by, x, 12));
    tryAct({ type: "reply", site: x.key, yes: x.terms.kind === "yield" ? soon > 0.9 && x.tier !== "city" : later > 0.55 });
  }

  const ready = (a: Army) => a.spent !== "beaten" && a.unity >= P.marchUnity && a.health >= (a.hex === a.home ? 0.85 : 0.5);
  /** The chance that a siege camp of these armies stands up to whoever is near enough to break it. */
  const campHolds = (x: Site, by: Army[]) => {
    const host = (l: Army[]) => R.together(l.map((a) => R.strengthOf(s, a)), R.hostOrder(s, l));
    const near = s.armies.filter((e) => e.owner === x.owner && e.spent !== "beaten" && e.hex !== x.key && distance(e.hex, x.key) <= 3).sort((m, n) => R.strengthOf(s, n) - R.strengthOf(s, m)).slice(0, 3);
    return near.length ? 1 - R.winChance(host(near), host(by) * (1 + C.war.camp)) : 1;
  };
  /** The best place to march on, for every army that could come along. */
  const campaign = (() => {
    if (!(P.searchRange > 0) || opts.truce) return null;
    const mine = R.armiesOf(s, p).filter((a) => ready(a) && !a.siege && !s.sites[a.hex]?.held && !(a.spent && a.hex !== a.home));
    let best: { k: HexKey; score: number; ids: number[] } | null = null;
    for (const x of Object.values(s.sites)) {
      if (x.owner === p || x.wreck || R.atPeace(s, p, x.key)) continue;
      const near = mine.filter((a) => distance(x.key, a.home) <= P.searchRange).sort((a, b) => distance(a.hex, x.key) - distance(b.hex, x.key));
      for (const n of [1, 2, 3]) {
        const by = near.slice(0, n);
        if (by.length < n || (n > 1 && by.some((a) => a.spent))) break;
        const str = R.together(by.map((a) => R.strengthOf(s, a)), R.hostOrder(s, by)) * 0.94;
        const storm = R.winChance(str, R.defenceAt(s, x.key));
        const waited = x.tier === "settlement" ? 0 : Math.max(0, ...R.siegeForecast(s, by, x, 10)) * 0.9 * campHolds(x, by);
        const raid = x.raided ? 0 : raidWorth(x) * R.winChance(str, R.defenceAt(s, x.key, true));
        const score = Math.max(value(x, by[0]).worth * Math.max(storm, waited), raid) / (3 + distance(x.key, by[n - 1].hex)) / (1 + 0.35 * (n - 1));
        if (!best || score > best.score) best = { k: x.key, score, ids: by.map((a) => a.id) };
      }
    }
    return best && best.score > 0.8 ? best : null;
  })();

  /** Land worth giving an army: near its home, not needed for goods, and not about to become a Community. */
  const land = (a: Army) => {
    const g = R.grantsLand(s, p), given = R.sitesOf(s, p).filter((x) => x.fief).length;
    if (!g || given >= g.most || left() < 20 || a.unity < 50 || s.sites[a.home].tier !== "community") return null;
    return R.sitesOf(s, p).filter((x) => x.tier === "settlement" && !x.held && x.bar < 50 && distance(x.key, a.home) <= 4 && R.sitesOf(s, p).filter((y) => y.tier === "settlement" && !y.fief && y.type === x.type).length > 1 && (!R.armyAt(s, x.key) || R.armyAt(s, x.key)!.id === a.id))
      .sort((x, y) => distance(x.key, a.hex) - distance(y.key, a.hex))[0] ?? null;
  };
  for (const { id } of R.armiesOf(s, p)) {
    const army = () => s.armies.find((x) => x.id === id);
    let a = army();
    if (!a || a.moves <= 0) continue;
    const near = threats();
    const here = s.sites[a.hex], held = here?.owner === p && !!here.held;
    const guarding = held || (here?.owner === p && near.some((e) => distance(e.hex, a!.hex) <= 3 && R.strengthOf(s, e) > R.siteDefence(s, here)));
    const sieging = a.siege ? s.sites[a.siege] : null;

    const options = [...R.targets(s, a).keys()]
      .filter((k) => !opts.truce && !(sieging && s.sites[k] && k !== a!.siege))
      .flatMap((k) => {
        const x = s.sites[k], v = value(x, a!), pinned = s.armies.find((e) => e.hex === k && e.siege && s.sites[e.siege].owner === p), saved = pinned && s.sites[pinned.siege!], relief = !saved ? 0 : saved.tier === "city" ? 25 + saved.bar / 2 : 25;
        const list: { k: HexKey; choice: Pick; worth: number; alone: boolean; relief: number }[] = [];
        for (const alone of [true, false]) {
          list.push({ k, choice: v.choice, worth: v.worth + relief - (alone ? 0 : 3), alone, relief });
          if (x && !x.raided && !x.wreck) list.push({ k, choice: "raid", worth: raidWorth(x) - (alone ? 0 : 3), alone, relief: 0 });
        }
        return list;
      })
      .filter((o) => !whyNot(s, p, { type: "attack", army: id, to: o.k, choice: o.choice, alone: o.alone }))
      .map((o) => ({ ...o, pre: R.previewBattle(s, a!, o.k, { alone: o.alone, raid: o.choice === "raid" })! }))
      .filter((o) => o.pre.chance >= (o.relief ? P.rescueChance : P.attackChance) && (P.searchRange > 0 || near.some((e) => e.hex === o.k)))
      .map((o) => ({ ...o, score: o.worth * o.pre.chance - 14 * (1 - o.pre.healthAfter / a!.health) - (guarding ? 10 : 0) }))
      .sort((x, y) => y.score - x.score);
    const top = options[0];
    const strike = () => tryAct({ type: "attack", army: id, to: top.k, choice: top.choice, alone: top.alone });

    // Sit out a siege while time is on its side
    const hope = (x: Site) => R.siegeForecast(s, [...new Set([...R.besiegers(s, x.key), a!])], x, Math.min(12, left() - 2));
    if (sieging) {
      const f = hope(sieging), better = Math.max(0, ...f);
      if (top?.score > 0 && (top.choice !== "raid" || better < P.attackChance)) { strike(); continue; }
      if (better >= P.attackChance) continue;
      if (!sieging.terms && better > 0.4 && sieging.owner >= 0 && R.tributeOf(s, sieging) > 15 && a.unity > 10) { tryAct({ type: "terms", army: id, kind: "tribute" }); continue; }
      if (sieging.terms) continue;
      goTo(a, a.home); continue;
    }
    if (!guarding && !opts.truce && ready(a) && P.searchRange > 0) {
      const aim = [...R.targets(s, a).keys()].filter((k) => !whyNot(s, p, { type: "besiege", army: id, to: k }))
        .map((k) => { const f = hope(s.sites[k]), t = f.findIndex((c) => c >= P.attackChance); return { k, t, score: t < 0 ? 0 : value(s.sites[k], a!).worth * f[t] * campHolds(s.sites[k], [...new Set([...R.besiegers(s, k), a!, ...(campaign?.k === k ? s.armies.filter((b) => campaign.ids.includes(b.id) && distance(b.hex, k) <= 2) : [])])]) - 1.5 * t }; })
        .filter((o) => o.t > 0).sort((x, y) => y.score - x.score)[0];
      if (aim && aim.score > Math.max(4, top?.score ?? 0)) { tryAct({ type: "besiege", army: id, to: aim.k }); continue; }
    }
    if (top?.score > 0) { strike(); continue; }
    if (guarding) continue;

    // Break a siege, or answer a threat to an undefended site
    const ring = near.find((e) => e.siege && s.sites[e.siege].owner === p && distance(e.hex, a!.hex) <= 7);
    if (ring && a.health > 0.5 && a.spent !== "beaten") { goTo(a, ring.hex); continue; }
    const exposed = near
      .flatMap((e) => R.sitesOf(s, p).filter((x) => distance(x.key, e.hex) <= 2 && !R.armyAt(s, x.key) && R.siteDefence(s, x) < R.strengthOf(s, e)))
      .sort((x, y) => (y.tier === "city" ? 1 : 0) - (x.tier === "city" ? 1 : 0) || distance(x.key, a!.hex) - distance(y.key, a!.hex))[0];
    if (exposed && distance(exposed.key, a.hex) <= 4) { goTo(a, exposed.key); continue; }

    if (campaign?.ids.includes(id) && s.sites[campaign.k].owner !== p) { if (distance(a.hex, campaign.k) > 1) goTo(a, campaign.k); continue; }
    a = army()!;
    const plot = land(a);
    if (plot) { if (a.hex !== plot.key) goTo(a, plot.key); if (s.armies.find((x) => x.id === id)?.hex === plot.key) tryAct({ type: "grant", army: id, site: plot.key }); continue; }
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
  // Obelisks: in place of trouble, on land it means to keep, and anywhere once it is too late for a new Community to pay
  for (const { key: k } of R.sitesOf(s, p)) {
    const x = s.sites[k], o = x.tier === "settlement" && R.obelisk(s, x);
    if (o && (staying(x) ? x.bar >= 92 || left() < 25 : left() < 25) && s.players[p].goods.materials >= o.materials + (left() > 15 ? 30 : 0)) tryAct({ type: "obelisk", site: k });
  }
  /** At 100 long enough for its stories to have begun, and a place that will advance by itself next turn. */
  const full = (x: Site) => !!x.plot && x.bar >= F.troubleFrom(x), closing = (x: Site) => full(x) && x.plot!.wait < 1 && (!!x.plot!.ending || x.plot!.open.every((o) => o.settled));
  for (const { key: k } of R.sitesOf(s, p).sort((a, b) => b.bar + pull(b) - a.bar - pull(a))) {
    const x = s.sites[k];
    if (x.tier === "settlement") {
      const good = C.siteTypes[x.type].good, aim = aimOf(x);
      const spareGood = working(good) > (good === "materials" ? P.keepMines : C.ai.keepWorking[good]) && !(good === "grain" && grainTrend() < C.ai.farmsWanted);
      const spareSite = working() - 1 >= Math.max(C.ai.keepSettlements, P.settlementShare * R.sitesOf(s, p).length);
      if ((x.bar >= aim && spareGood && spareSite) || (spareGood ? full(x) : closing(x))) tryAct({ type: "advance", site: k });
    } else if (x.tier === "community") {
      const cities = R.sitesOf(s, p).filter((y) => y.tier === "city").length;
      if (left() > 8 && ((cities < P.maxCities && x.bar >= aimOf(x) && canFund()) || (P.maxCities > 1 ? full(x) : closing(x)))) tryAct({ type: "advance", site: k });
    }
  }

  // ---- Raise armies ----
  const seats = R.sitesOf(s, p).filter((x) => x.tier !== "settlement");
  for (const x of seats.sort((a, b) => b.bar - a.bar)) {
    const fear = marks.length > 0 && s.turn >= C.powers.signs - 2 && s.turn < C.powers.ends - 5;
    if (R.armiesOf(s, p).filter((a) => a.hired === undefined).length >= Math.ceil(seats.length * (fear ? 1 : P.armyShare)) + R.sitesOf(s, p).filter((x) => x.fief).length) break;
    if (x.tier === "city" && !canFund()) continue;
    if (x.tier === "community" && books().net.grain < C.army.grainUpkeep && s.players[p].goods.grain < 60) continue;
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
  // With gold to spare and no good land left in reach, it digs a canal on.
  const fresh = Object.keys(s.map.hexes).some((k) => s.map.hexes[k].spot && !s.map.hexes[k].spot!.poor && !s.sites[k] && R.inFoundingRange(s, p, k));
  if (!fresh && left() > C.ai.digBefore && canFund()) {
    const best = s.map.canals.flatMap((_, canal) => { const cost = R.digCost(s, canal); return s.players[p].goods.gold < cost.gold * 2 ? [] : R.digs(s, p, canal).map((to) => ({ canal, to, score: C.land.traits[R.dugLand(s, to)].worth - cost.gold / 40 })); }).sort((a, b) => b.score - a.score)[0];
    if (best) tryAct({ type: "dig", canal: best.canal, to: best.to });
  }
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
    if (!spot) break;
    // Those who can found a Community outright do so once enough land is being worked, and wait for it only if the price is in sight.
    const whole = R.plants(s, p) && R.priceOf(s, p, { site: spot.k, as: "community" }), all = R.sitesOf(s, p).length + 1;
    if (whole && mine.length >= Math.max(4, P.settlementShare * all) && left() > 20) {
      if (tryAct({ type: "found", site: spot.k, as: "community" })) continue;
      if (s.players[p].goods.materials + 4 * books().net.materials >= whole) break;
    }
    if (!tryAct({ type: "found", site: spot.k })) break;
  }

  // ---- Build, once founding has had first call on materials ----
  const frontier = left() > 15 && Object.keys(s.map.hexes).some((k) => s.map.hexes[k].spot && !s.sites[k] && !R.hidden(s, p, k) && R.inFoundingRange(s, p, k));
  const aside = rough.length ? R.foundingCost(s, p, rough[0]) : frontier ? R.foundingCost(s, p) * C.ai.foundFirst : 20;
  for (const { key: k } of R.sitesOf(s, p).sort((a, b) => b.bar - a.bar)) {
    const x = s.sites[k];
    if (slotsUsed(x) >= slotsOpen(x)) continue;
    const grow = Math.max(0.1, F.growthOf(x, habitsOf(s, p))), due = x.tier === "city" ? Infinity : x.tier === "community" && P.maxCities < 2 ? 40 : staying(x) ? 30 : Math.max(0, aimOf(x) - x.bar) / grow;
    const fit = offerOf(s, x).filter((b) => plan(b).want[mood] >= C.ai.wantAtLeast && (b !== "musterground" || x.fief) && (b !== "housewisdom" || !R.sitesOf(s, p).some((y) => y.buildings.includes(b) || y.works?.some((w) => w.id === b))) && (b !== "causeway" || staying(x)) && !whyNot(s, p, { type: "build", site: k, building: b })).sort((a, b) => plan(b).want[mood] - plan(a).want[mood]);
    for (const b of fit) {
      const d = plan(b), cost = R.buildCost(s, x, b), net = books().net;
      // Worth starting only if there is time to enjoy it, and if the stores can carry it beside new sites.
      if (d.turns + (d.effects.every((e) => e.on === "now") ? 1 : C.ai.payback[x.tier]) > Math.min(due, left())) continue;
      if (d.good === "gold" ? !canFund() || s.players[p].goods.gold + net.gold * d.turns < cost + 60 : s.players[p].goods.materials + Math.min(net.materials, 15) * d.turns * 0.7 < cost + aside) continue;
      if ((b === "festival" || b === "baths") && !canFund(10)) continue;
      if (tryAct({ type: "build", site: k, building: b })) break;
    }
  }
  for (const x of R.sitesOf(s, p)) if (x.card) {
    // It settles a story only where it means to stay, and has gold to spare. A City's troubles it always answers.
    const price = x.tier === "city" ? 0 : C.stories.settle[chapterOf(x, x.card.id as StoryId)], rich = x.tier === "city" || (s.players[p].goods.gold > price * 4 && canFund());
    if (!(rich && tryAct({ type: "answer", site: x.key, answer: 0 }))) tryAct({ type: "answer", site: x.key, answer: 1 });
  }

  // ---- Faith ----
  if (s.creeds) {
    const have = () => s.players[p].faith ?? 0, seats = () => R.sitesOf(s, p).filter((x) => x.tier !== "settlement");
    // It saves for a creed of its own while one can still pay.
    const pulpit = seats().filter((x) => x.tier === "community" && x.bar >= 50 && !x.wreck).sort((a, b) => H.creedPrice(s, a) - H.creedPrice(s, b) || b.bar - a.bar);
    const hopes = H.ownCreed(s, p) < 0 && left() > C.ai.creedBefore && pulpit.length > 0;
    if (hopes) for (const x of pulpit) if (tryAct({ type: "creed", site: x.key })) break;
    const kept = () => (H.ownCreed(s, p) < 0 && hopes ? H.creedPrice(s, pulpit[0]) : 0), spare = (cost: number) => have() >= cost + kept();
    for (const a of R.armiesOf(s, p)) if (!a.blessed && distance(a.hex, a.home) >= 3 && a.unity < C.army.tirelessUnity && spare(C.faith.bless.cost)) tryAct({ type: "bless", army: a.id });
    for (const x of seats()) if (x.tier === "community" && x.debt >= 35 && left() > 15 && spare(C.faith.cleanse.cost)) tryAct({ type: "cleanse", site: x.key });
    const mine = H.ownCreed(s, p);
    if (mine >= 0) {
      const reach = Object.values(s.sites).filter((x) => !whyNot(s, p, { type: "preach", site: x.key })).sort((a, b) => (a.owner === p ? 0 : 1) - (b.owner === p ? 0 : 1) || (b.belief?.[mine] ?? 0) - (a.belief?.[mine] ?? 0))[0];
      if (reach && left() > 8 && (reach.belief?.[mine] ?? 0) < 70) tryAct({ type: "preach", site: reach.key });
      for (const x of seats()) if (keepsGod(x) && Object.entries(x.belief ?? {}).some(([c, v]) => +c !== mine && v > 60)) tryAct({ type: "steadfast", site: x.key });
    }
    while (spare(H.pilgrimPrice(s, p)) && tryAct({ type: "pilgrimage" }));
    // A temple turns gold nobody needs into Culture.
    for (const x of seats()) if (x.tier === "city") { const g = books().net.gold, rich = canFund() && s.players[p].goods.gold > 150; if (x.temple ? g < 0 && s.players[p].goods.gold < 80 : rich && g > C.faith.patron.temple.gold) tryAct({ type: "temple", site: x.key }); }
  }

  // ---- Sell what is left over ----
  for (const good of ["grain", "materials"] as const) {
    const net = good === "grain" ? grainTrend() : books().net.materials;
    const keep = C.ai.reserve[good] + (good === "materials" && left() > 15 ? R.foundingCost(s, p, rough.find((k) => !s.sites[k])) * Math.max(1, R.plants(s, p)) : 30) + Math.max(0, -net) * Math.min(left(), 10);
    // A flooded market pays badly, so it holds some back unless it needs the gold or the match is ending.
    const room = canFund() && left() > 10 ? Math.max(0, -C.trade.halving * Math.log2(C.ai.dumpLimit) - R.glut(s, good)) : Infinity;
    const extra = Math.floor(Math.min(room, s.players[p].goods[good] - keep));
    if (extra >= C.trade.lot) tryAct({ type: "sell", good, amount: extra });
  }

  // ---- Buy grain rather than let anyone go hungry ----
  const L = books();
  if (L.hungry.length || L.unfedArmies.length) {
    const eat = (x: Site) => R.mealOf(s, x), need = R.sitesOf(s, p).reduce((t, x) => t + eat(x), 0) + R.armiesOf(s, p).reduce((t, a) => { const w = R.armyPay(s, a); return t + (w.good === "grain" ? w.amount : 0); }, 0);
    const grown = L.income.filter((l) => l.good === "grain").reduce((t, l) => t + l.amount, 0);
    const short = Math.ceil(need - grown - s.players[p].goods.grain) + 1;
    if (short > 0) tryAct({ type: "buy", good: "grain", amount: Math.max(C.trade.lot, Math.min(short, R.affordable(s, "grain", L.after.gold, p))) });
  }
  // ---- An empty treasury: the mildest way out first ----
  const short = () => R.shortOf(s, p).length > 0;
  if (short()) {
    const cities = () => R.sitesOf(s, p).filter((x) => x.tier === "city").sort((a, b) => b.bar - a.bar);
    if (s.players[p].goods.materials > 60) tryAct({ type: "sell", good: "materials", amount: Math.floor(s.players[p].goods.materials - 30) });
    tryAct({ type: "crisis", way: "faithful" });
    if (short() && s.turn < C.powers.signs - 5) tryAct({ type: "crisis", way: "borrow" });
    if (short()) tryAct({ type: "crisis", way: "levy" });
    if (short() && cities().length > 1) tryAct({ type: "crisis", way: "strip", site: cities()[0].key });
    if (short() && cities().length > 3 && left() > C.ai.letGoBefore) tryAct({ type: "crisis", way: "letGo", site: cities()[cities().length - 1].key });
  }
  // ---- An envoy is here: what is left decides the bid, and nobody sees it until all are in ----
  const guest = s.powers ? W.envoyOn(s.turn) : null;
  if (guest !== null) {
    const B = C.ai.bids, fond = liking(guest, favourite(guest)) >= 4 ? B.wanted : 1, hated = marks.includes(guest) ? B.hated : 1;
    const bid = Math.min(B.most, Math.round(loose() * B[temper] * fond * hated * (0.75 + 0.5 * chance(s.seed, "bid", s.turn, p))));
    const floor = C.powers.least + Math.floor(6 * chance(s.seed, "least", s.turn, p));
    if (loose() >= floor) tryAct({ type: "bid", gold: Math.max(floor, bid) });
  }
  // An army that would take its City if it went unpaid is sent home in good time
  if (R.seizes(s, p)) for (const id of books().unpaidArmies) tryAct({ type: "disband", army: id });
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
