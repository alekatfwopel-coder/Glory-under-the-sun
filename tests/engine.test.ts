import { describe, expect, it } from "vitest";
import { CONFIG as C } from "../src/config.ts";
import * as F from "../src/engine/formulas.ts";
import { compare, project, treasury } from "../src/engine/forecast.ts";
import { act, newGame, resolveTurn, whyNot } from "../src/engine/game.ts";
import { distance, neighbours } from "../src/engine/hex.ts";
import * as R from "../src/engine/rules.ts";
import type { GameState, Site } from "../src/engine/types.ts";

const start = (seed = 7, n = 2) =>
  newGame({ seed, players: Array.from({ length: n }, () => ({ human: false, personality: "balanced" as const })), plain: true });
const edit = (s: GameState, f: (s: GameState) => void) => { const c = structuredClone(s); f(c); return c; };
const first = (s: GameState, p = 0) => R.sitesOf(s, p)[0];
const make = (x: Site, o: Partial<Site>) => Object.assign(x, o);

/** Steps a Community until each milestone. */
function anchors(inherited: number) {
  let x = { ...first(start()), tier: "community", bar: 0, debt: inherited, traits: [] } as Site;
  let clear = 0, army = 0;
  for (let t = 1; !clear || !army; t++) {
    x = F.stepBars(x, { seep: 0, flood: 0 });
    if (!clear && x.debt <= 0) clear = t;
    if (!army && x.bar >= C.unity.armyUnlock) army = t;
  }
  return { clear, army };
}

describe("anchor numbers", () => {
  it("inheriting 100 clears on turn 18 and unlocks an army on turn 12", () => expect(anchors(100)).toEqual({ clear: 18, army: 12 }));
  it("inheriting 50 clears on turn 8 and unlocks an army on turn 5", () => expect(anchors(50)).toEqual({ clear: 8, army: 5 }));
  it("flush speed is (1 + growth multiplier) / 2", () => {
    for (const x of [0, 30, 100]) expect(F.flush(x) / C.debt.flushBase).toBeCloseTo((1 + F.growthMultiplier(x)) / 2);
  });
  it("Extraction output runs from 10 to 25", () => {
    expect(F.extractionOutput(0)).toBe(10);
    expect(F.extractionOutput(100)).toBe(25);
  });
  it.each([[10, 1, 10, 10], [25, 2.5, 34, 13.75], [50, 5, 100, 20], [100, 10, 325, 32.5], [150, 15, 675, 45], [200, 20, 1150, 57.5]])(
    "Luxury %i gives %d Culture for %d gold", (l, culture, gold, rate) => {
      expect(F.culturePerTurn(l)).toBeCloseTo(culture);
      expect(Math.round(F.luxuryBill(l))).toBe(gold);
      expect(F.luxuryBill(l) / F.culturePerTurn(l)).toBeCloseTo(rate);
    });
});

describe("the ledger", () => {
  it("matches what the turn then does", () => {
    let s = start();
    for (let i = 0; i < 12; i++) {
      const L = R.ledger(s, 0), n = resolveTurn(s);
      expect(n.players[0].goods).toEqual(L.after);
      s = n;
    }
  });
  const city = (gold: number, bar = 50) => edit(start(), (s) => {
    R.sitesOf(s, 0).forEach((x) => (x.type === "oasis" ? delete s.sites[x.key] : 0));
    make(first(s), { tier: "city", bar, buildings: [] });
    s.players[0].goods.gold = gold;
  });
  it("pays in full when it can", () => {
    const s = city(100), L = R.ledger(s, 0);
    expect(Object.values(L.cityPay)).toEqual(["full"]);
    expect(L.culture).toBeCloseTo(5);
  });
  it("forces a defund when it can't, for a fifth of the bill and no Culture, without a cooldown", () => {
    const s = city(80), bill = F.luxuryBill(50), L = R.ledger(s, 0), n = resolveTurn(s);
    expect(Object.values(L.cityPay)).toEqual(["forced"]);
    expect(L.culture).toBe(0);
    expect(L.after.gold).toBeCloseTo(80 - bill * C.defund.payShare);
    const x = n.sites[first(s).key];
    expect(x.cooldown).toBe(0);
    expect(x.defunded).toBe(false);
    expect(x.bar).toBe(51); // Luxury keeps growing
  });
  it("choosing to defund starts the cooldown", () => {
    const s = city(500), k = first(s).key, n = act(s, 0, { type: "defund", site: k });
    expect(n.sites[k].cooldown).toBe(C.defund.cooldown);
    expect(whyNot(n, 0, { type: "defund", site: k })).toMatch(/again/);
    expect(R.ledger(n, 0).expenses.find((e) => e.hex === k && e.good === "gold")!.amount).toBeCloseTo(F.luxuryBill(50) * C.defund.payShare);
  });
  it("below 25% the City secedes about half the time", () => {
    let gone = 0;
    for (let i = 0; i < 1000; i++) {
      const s = city(10); s.rng = i * 7919;
      const n = resolveTurn(s), x = n.sites[first(s).key];
      expect(n.players[0].goods.gold).toBe(10); // pays nothing
      if (x.owner === -1) { gone++; expect(x.secededFrom).toBe(0); }
    }
    expect(gone).toBeGreaterThan(450);
    expect(gone).toBeLessThan(550);
  });
});

describe("conquest", () => {
  const siege = (o: Partial<Site> = {}) => edit(start(), (s) => {
    const mine = first(s, 0), theirs = first(s, 1);
    make(mine, { tier: "community", bar: 80 });
    make(theirs, { tier: "city", bar: 40, stores: 0.6, ...o });
    const at = neighbours(theirs.key).find((k) => s.map.hexes[k] && s.map.hexes[k].terrain !== "mountain" && !s.sites[k])!;
    s.armies.push({ id: 1, name: "Test", owner: 0, home: mine.key, hex: at, health: 1, unity: 80, moves: 2 });
    s.nextArmyId = 2;
    s.sites[mine.key].buildings = ["raidershall", "bronzefoundry"];
  });
  it("sack pays the lump, wrecks the City and leaves it to its owner", () => {
    const s = siege(), k = first(s, 1).key, pre = R.previewBattle(s, s.armies[0], k)!;
    expect(pre.chance).toBeGreaterThan(0.9);
    const n = act(s, 0, { type: "attack", army: 1, to: k, choice: "sack" });
    expect(n.players[0].culture).toBeCloseTo((40 + 16 * 0.1) * C.conquest.sackPayout);
    expect(n.players[0].culture).toBeCloseTo(pre.sack!.culture);
    expect(n.sites[k]).toMatchObject({ owner: 1, bar: 0, wreck: C.conquest.repairTurns });
    expect(n.armies[0].unity).toBeCloseTo(64);
  });
  it("occupy keeps the City and destroys the army's Unity", () => {
    const s = siege(), k = first(s, 1).key, n = act(s, 0, { type: "attack", army: 1, to: k, choice: "occupy" });
    expect(n.sites[k].owner).toBe(0);
    expect(n.sites[k].bar).toBeCloseTo(34);
    expect(n.armies[0].unity).toBe(0);
    expect(n.players[0].culture).toBeCloseTo(6 + 8);
  });
  it("a player can't sack their own City, or one that seceded from them", () => {
    const own = siege({ owner: 0 }), k = Object.values(own.sites).find((x) => x.tier === "city")!.key;
    expect(whyNot(own, 0, { type: "attack", army: 1, to: k, choice: "sack" })).not.toBeNull();
    expect(R.sackBan(own.sites[k], 0)).toMatch(/own City/);
    const free = siege({ owner: -1, secededFrom: 0 });
    expect(whyNot(free, 0, { type: "attack", army: 1, to: k, choice: "sack" })).toMatch(/seceded/);
    expect(whyNot(free, 0, { type: "attack", army: 1, to: k, choice: "occupy" })).toBeNull();
  });
  it("repairs a wreck one paid turn at a time", () => {
    let s = siege({ wreck: 2, bar: 0 });
    s.players[1].goods.materials = 100;
    s = resolveTurn(resolveTurn(s));
    expect(Object.values(s.sites).find((x) => x.tier === "city")!.wreck).toBe(0);
  });
});

describe("the land", () => {
  it("pollution starts above 80 and cuts 2% a point", () => {
    const s = start();
    const pair = Object.keys(s.map.hexes).filter((k) => s.map.hexes[k].spot?.type === "mine");
    const a = pair[0], b = pair.find((k) => distance(a, k) === 1)!;
    const at = (bar: number) => edit(s, (c) => {
      const t = { ...first(c), traits: [] };
      c.sites = { [a]: { ...t, key: a, type: "mine", bar }, [b]: { ...t, key: b, type: "mine", bar: 0 } };
    });
    expect(R.pollutionCut(at(80), b)).toBe(0);
    expect(R.pollutionCut(at(95), b)).toBeCloseTo(0.3);
  });
  it("canals pollute downstream only", () => {
    const s = start(), ks = s.map.canals[0].slice(1);
    const c = edit(s, (c) => { const t = { ...first(c), traits: [] }; c.sites = Object.fromEntries(ks.map((k, i) => [k, { ...t, key: k, type: "canal", bar: i === 1 ? 100 : 0 }])); });
    expect(ks.map((k) => R.pollutionCut(c, k))).toEqual([0, 0, 0.4]);
  });
  it("every player gets the same land", () => {
    for (const n of [2, 3]) for (let seed = 1; seed < 30; seed++) {
      const s = start(seed, n), count = (p: number) => s.map.starts[p].map((k) => s.map.hexes[k].spot!.type).join();
      for (let p = 1; p < n; p++) expect(count(p)).toBe(count(0));
      expect(Object.keys(s.sites)).toHaveLength(3 * n);
    }
  });
});

describe("the advance decision", () => {
  it("needs the minimum bar", () => {
    const s = edit(start(), (s) => { first(s).bar = 19; });
    expect(whyNot(s, 0, { type: "advance", site: first(s).key })).toMatch(/20%/);
  });
  it("the forecast agrees with play", () => {
    const s = edit(start(), (s) => { const m = R.sitesOf(s, 0).find((x) => x.type === "mine")!; s.sites = { [m.key]: { ...m, bar: 60 }, ...Object.fromEntries(R.sitesOf(s, 1).map((x) => [x.key, x])) }; });
    const k = R.sitesOf(s, 0)[0].key, path = compare(s, k)!.wait;
    let g = s, clear = 0, army = 0;
    for (let t = 0; t < 60; t++) {
      if (t === 5) g = act(g, 0, { type: "advance", site: k });
      g = resolveTurn(g);
      if (t >= 5 && !clear && g.sites[k].debt <= 0) clear = t + 1;
      if (t >= 5 && !army && g.sites[k].bar >= 5) army = t + 1;
    }
    expect([path.debtClear, path.firstArmy]).toEqual([clear, army]);
  });
  it("matches the price quoted for a debt-free City", () => {
    const s = edit(start(), (s) => make(first(s), { tier: "community", bar: 0, type: "mine" }));
    const p = project(s, first(s).key, 0);
    expect(p.culture).toBeCloseTo(122.5);
  });
});

describe("the engine", () => {
  it("is pure and repeatable", () => {
    const s = start(), before = JSON.stringify(s), k = first(s).key;
    const a = resolveTurn(act(s, 0, { type: "advance", site: k })), b = resolveTurn(act(s, 0, { type: "advance", site: k }));
    expect(JSON.stringify(s)).toBe(before);
    expect(a).toEqual(b);
  });
  it("ends after the last turn with the highest Culture winning", () => {
    let s = edit(start(), (s) => { s.players[1].culture = 5; });
    while (!s.over) s = resolveTurn(s);
    expect(s.turn).toBe(C.match.turns);
    expect(s.winner).toBe(1);
  });
});

describe("the market", () => {
  const rich = () => { const s = start(); s.players[0].goods = { grain: 1000, materials: 1000, gold: 1000 }; return s; };
  const sell = (s: GameState, amount: number, p = 0) => act(s, p, { type: "sell", good: "grain", amount });
  it("pays less for a hoard than for steady trade", () => {
    const s = rich(), gold = (n: number) => sell(s, n).players[0].goods.gold - 1000;
    expect(gold(30)).toBeCloseTo(9.66, 1);
    expect(gold(1000)).toBeCloseTo(130, 0);
    let t = s, got = 0;
    for (let i = 0; i < 33; i++) { const n = sell(t, 30); got += n.players[0].goods.gold - t.players[0].goods.gold; t = { ...n, market: { ...n.market!, grain: n.market!.grain * (1 - C.trade.recovery) } }; }
    expect(got).toBeGreaterThan(230);
  });
  it("splitting a sale within a turn gains nothing", () => expect(sell(sell(rich(), 100), 200).players[0].goods.gold).toBeCloseTo(sell(rich(), 300).players[0].goods.gold));
  it("is shared with rivals, and recovers", () => {
    const s = sell(rich(), 300);
    s.players[1].goods.grain = 300;
    expect(R.saleGold(s, "grain", 30)).toBeCloseTo(R.saleGold(rich(), "grain", 30) / 2);
    expect(resolveTurn(s).market!.grain).toBeCloseTo(300 * (1 - C.trade.recovery));
  });
  it("buying and selling back never makes a profit", () => {
    for (const n of [3, 50, 400]) {
      const s = act(rich(), 0, { type: "buy", good: "grain", amount: n });
      expect(sell(s, n).players[0].goods.gold).toBeLessThan(1000);
      expect(sell(s, n).market!.grain).toBeCloseTo(0);
    }
    expect(whyNot(rich(), 0, { type: "buy", good: "grain", amount: 3000 })).toMatch(/Costs/);
  });
  it("still works for a match saved before there was a market", () => {
    const s = rich(); delete s.market; delete s.stats.flow;
    expect(resolveTurn(sell(s, 30)).market!.grain).toBeCloseTo(24);
  });
});

describe("food", () => {
  const fed = (grain: number, tier: Site["tier"], bar: number) => {
    const s = start();
    for (const k of Object.keys(s.sites)) if (k !== first(s).key && s.sites[k].owner === 0) delete s.sites[k];
    Object.assign(first(s), { tier, bar, type: "mine" });
    s.players[0].goods = { grain, materials: 0, gold: 5000 };
    return s;
  };
  it("feeds Communities and Cities", () => {
    expect(resolveTurn(fed(50, "community", 30)).players[0].goods.grain).toBeCloseTo(48);
    expect(resolveTurn(fed(50, "city", 50)).players[0].goods.grain).toBeCloseTo(50 - 9.25);
  });
  it("hunger stops Unity and halves Culture", () => {
    const a = resolveTurn(fed(1, "community", 30)), b = resolveTurn(fed(1, "city", 50));
    expect(first(a)).toMatchObject({ bar: 30, hungry: true });
    expect(a.players[0].goods.grain).toBe(0);
    expect(b.players[0].culture).toBeCloseTo(2.5);
    expect(first(b).bar).toBe(51);
  });
  it("spoils only what is above the limit", () => {
    expect(resolveTurn(fed(300, "settlement", 0)).players[0].goods.grain).toBeCloseTo(290);
    expect(resolveTurn(fed(90, "settlement", 0)).players[0].goods.grain).toBe(90);
  });
  it("sees the turn when gold runs out, and that is when it does", () => {
    let s = fed(5000, "city", 30);
    s.players[0].goods.gold = 400;
    const o = treasury(s, 0, "gold");
    expect(o.behind).toBe(s.turn);
    while (R.ledger(s, 0).cityPay[first(s).key] === "full") s = resolveTurn(s);
    expect(s.turn).toBe(o.dry);
  });
});

describe("Ideas people live by", () => {
  const site = (tier: Site["tier"]): Site => ({ ...first(start()), tier, bar: 0, traits: [] });
  const rich = (ideas: number) => { const s = newGame({ seed: 4242, players: [{ human: true, personality: "balanced" }, { human: false, personality: "builder" }] }); s.players[0].ideas = ideas; return s; };
  it("are lived by one for each bar, free at first, and 10 to change", () => {
    let s = rich(20);
    first(s).knows = ["digging", "wells", "sworn", "patronage", "granaries"];
    for (const id of ["digging", "sworn", "patronage"] as const) s = act(s, 0, { type: "custom", id });
    expect(s.players[0].ideas).toBe(20);
    s = act(s, 0, { type: "custom", id: "wells" }); expect(s.players[0].ideas).toBe(10); expect(s.players[0].customs).toEqual(["sworn", "patronage", "wells"]);
    s = act(s, 0, { type: "custom", id: "granaries" }); expect(s.players[0].ideas).toBe(0);
    expect(whyNot(s, 0, { type: "custom", id: "patronage" })).toBe("Costs 10 Learning.");
    expect(whyNot(s, 0, { type: "custom", id: "sworn" })).toMatch(/already/);
    expect(whyNot(s, 0, { type: "custom", id: "script" })).toMatch(/Nobody/);
  });
  it("change only their own people's sites, and grow with the bar", () => {
    const city = { ...site("city"), bar: 25 }, full = { ...city, bar: 50 };
    expect(F.cityCulture(city, 0, ["patronage"])).toBeCloseTo(2.5 * 1.1);
    expect(F.cityCulture(full, 0, ["patronage"])).toBeCloseTo(5 * 1.2);
    expect(F.bill(full, ["patronage"])).toBeCloseTo(F.luxuryBill(50) * 1.15);
    expect(F.appetite(full, ["granaries"])).toBeCloseTo(F.appetite(full, []) * 0.7);
    expect(F.siteOutput({ ...site("settlement"), bar: 100 }, 0, ["digging"])).toBeCloseTo(30);
    expect(F.stepBars({ ...site("community"), debt: 100 }, { seep: 0, flood: 0, habits: ["digging"] }).debt).toBeCloseTo(97);
    expect(F.stepBars({ ...site("city"), debt: 100 }, { seep: 0, flood: 0, habits: ["guestright"] }).debt).toBeCloseTo(94.8);
    expect(F.growthOf(city, ["simpletable"])).toBeCloseTo(0.75);
    const s = rich(5); first(s).knows = ["fallow"];
    const t = act(s, 0, { type: "custom", id: "fallow" });
    for (const k of Object.keys(t.sites)) t.sites[k].trouble = 3;
    const cost = (p: number) => R.ledger(t, p).expenses.filter((l) => l.label.endsWith("repairs"))[0].amount;
    expect([cost(0), cost(1)]).toEqual([4, 8]);
  });
  it("Shared Wells soften fouling between your own sites only", () => {
    const s = rich(5), foul = (g: typeof s) => R.pollutionCut(g, "3,2");
    for (const k of Object.keys(s.sites)) s.sites[k].bar = 0;
    s.sites["4,1"].bar = 100; s.sites["3,2"] = { ...s.sites["4,1"], key: "3,2", bar: 0 };
    expect(foul(s)).toBeCloseTo(0.4);
    s.sites["4,1"].knows = ["wells"];
    const t = act(s, 0, { type: "custom", id: "wells" });
    expect(foul(t)).toBeCloseTo(0.24);
    t.sites["3,2"].owner = 1;
    expect(foul(t)).toBeCloseTo(0.4);
  });
});

describe("the land", () => {
  const on = (type: Site["type"], tier: Site["tier"], bar: number, ...traits: NonNullable<Site["traits"]>): Site => ({ ...first(start()), type, tier, bar, debt: 0, traits });
  it("every player's land is the same: a vein in each mine, five other traits, two hidden spots", () => {
    for (const n of [2, 3]) for (let seed = 1; seed < 30; seed++) {
      const s = start(seed, n), spots = Object.values(s.map.hexes).flatMap((h) => h.spot ?? []), mines = spots.filter((x) => x.type === "mine" && !x.poor);
      expect(spots.filter((x) => x.poor).length).toBe(2 * n);
      expect(mines.length).toBe(5 * n);
      for (const m of mines) expect(m.traits!.filter((t) => (C.land.traits[t].found as readonly string[]).length === 1).length).toBe(1);
      expect(spots.filter((x) => x.type !== "mine" && x.traits).length).toBe(5 * n);
      for (const x of spots) for (const t of x.traits ?? []) expect(C.land.traits[t].found).toContain(x.type);
      for (let i = 0; i < 3; i++) expect(new Set(s.map.starts.map((k) => JSON.stringify(s.map.hexes[k[i]].spot!.traits))).size).toBe(1);
    }
  });
  it("traits do what the page says, and grow with the bar", () => {
    expect(F.growthOf(on("mine", "settlement", 0, "highrock"))).toBe(3);
    expect(F.growthOf(on("mine", "settlement", 0, "turquoise"))).toBe(5);
    expect(F.growthOf(on("mine", "community", 0, "ruins"))).toBe(2.5);
    expect(R.siteDefence(start(), on("mine", "city", 50, "highrock"))).toBe(40);
    expect(R.siteDefence(start(), on("mine", "city", 25, "highrock"))).toBe(30);
    expect(F.cityCulture(on("mine", "city", 50, "turquoise"), 0, [])).toBeCloseTo(6.5);
    expect(F.foulsFrom(on("mine", "settlement", 70, "pigment"), [])).toBe(60);
    expect(R.buildCost(start(), on("mine", "city", 50, "marble"), "monument")).toBeCloseTo(120);
    expect(R.boons(start(), on("mine", "city", 50, "ruins"), "monument")[0].amount).toBeCloseTo(18);
    const hill = { ...on("mine", "city", 0, "holyhill"), debt: 100 }, after = F.stepBars(hill, { seep: 0, flood: 0 });
    expect(after.debt).toBeCloseTo(96.8); expect(F.cityCulture(hill, 0, [])).toBeCloseTo(0.32);
  });
  it("copper pays early, marble late, and pitch at a flat rate", () => {
    const gold = (t: "copper" | "marble", bar: number) => R.landYield(start(), on("mine", "settlement", bar, t), 10)[0].amount;
    expect([0, 50, 100].map((b) => gold("copper", b))).toEqual([6, 3, 0]);
    expect([0, 60, 80, 100].map((b) => gold("marble", b))).toEqual([0, 0, 2.5, 5]);
    for (const t of ["copper", "marble"] as const) expect(R.landYield(start(), on("mine", "community", 50, t), 10)).toEqual([]);
    expect(F.bill(on("mine", "city", 50, "copper"), [])).toBeCloseTo(F.bill(on("mine", "city", 50), []) * 0.85);
    for (const b of [0, 100]) expect(F.siteOutput(on("mine", "settlement", b, "pitch"), 0, [])).toBeCloseTo(F.siteOutput(on("mine", "settlement", b), 0, []) * 1.4);
    const drained = (...t: NonNullable<Site["traits"]>) => 80 - F.stepBars({ ...on("mine", "community", 0, ...t), debt: 80 }, { seep: 0, flood: 0 }).debt;
    expect(drained("marble")).toBeCloseTo(drained() * 1.8);
    expect(drained("pitch")).toBeCloseTo(drained() * 0.5);
  });
  it("incense loses its bonus for good above 60", () => {
    let x = on("oasis", "settlement", 62, "incense");
    for (let i = 0; i < 4; i++) x = F.stepBars(x, { seep: 0, flood: 0 });
    expect(x.worn).toBeCloseTo(0.2);
    expect(F.siteOutput({ ...x, bar: 100 }, 0, [])).toBeCloseTo(25 * 1.32);
  });
  it("hard ground hides until nothing better is in reach, then costs double for 60% of the output", () => {
    const s = edit(start(), () => {}), k = Object.keys(s.map.hexes).find((h) => s.map.hexes[h].spot?.poor && R.inFoundingRange(s, 0, h))!;
    s.players[0].goods.materials = 999;
    expect(whyNot(s, 0, { type: "found", site: k })).toBe("Nothing to work here.");
    for (const h of Object.values(s.map.hexes)) if (h.spot && !h.spot.poor && !s.sites[`${h.q},${h.r}`]) delete h.spot;
    expect(whyNot(s, 0, { type: "found", site: k })).toBeNull();
    const t = act(s, 0, { type: "found", site: k });
    expect(s.players[0].goods.materials - t.players[0].goods.materials).toBe(2 * R.foundingCost(s, 0));
    expect(F.siteOutput(t.sites[k], 0, [])).toBeCloseTo(6);
  });
  it("a caravan crossing earns from its people's nearby sites, up to its limit", () => {
    const s = edit(start(), () => {}), [a] = R.sitesOf(s, 0);
    Object.assign(a, { traits: ["crossing"], bar: 100 });
    const near = R.tradingWith(s, a).length;
    expect(R.crossingGold(s, a)).toBe(Math.min(10, 2 * near));
  });
});
