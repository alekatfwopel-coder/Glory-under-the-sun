import { describe, expect, it } from "vitest";
import { CONFIG as C } from "../src/config.ts";
import * as F from "../src/engine/formulas.ts";
import { compare, project } from "../src/engine/forecast.ts";
import { act, newGame, resolveTurn, whyNot } from "../src/engine/game.ts";
import { distance, neighbours } from "../src/engine/hex.ts";
import * as R from "../src/engine/rules.ts";
import type { GameState, Site } from "../src/engine/types.ts";

const start = (seed = 7, n = 2) =>
  newGame({ seed, players: Array.from({ length: n }, () => ({ human: false, personality: "balanced" as const })) });
const edit = (s: GameState, f: (s: GameState) => void) => { const c = structuredClone(s); f(c); return c; };
const first = (s: GameState, p = 0) => R.sitesOf(s, p)[0];
const make = (x: Site, o: Partial<Site>) => Object.assign(x, o);

/** Steps a Community until each milestone. */
function anchors(inherited: number) {
  let x = { ...first(start()), tier: "community", bar: 0, debt: inherited } as Site;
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
  it("forces a defund when it can't, for 25% and no Culture, without a cooldown", () => {
    const s = city(99), L = R.ledger(s, 0), n = resolveTurn(s);
    expect(Object.values(L.cityPay)).toEqual(["forced"]);
    expect(L.culture).toBe(0);
    expect(L.after.gold).toBeCloseTo(74);
    const x = n.sites[first(s).key];
    expect(x.cooldown).toBe(0);
    expect(x.defunded).toBe(false);
    expect(x.bar).toBe(51); // Luxury keeps growing
  });
  it("choosing to defund starts the cooldown", () => {
    const s = city(500), k = first(s).key, n = act(s, 0, { type: "defund", site: k });
    expect(n.sites[k].cooldown).toBe(C.defund.cooldown);
    expect(whyNot(n, 0, { type: "defund", site: k })).toMatch(/again/);
    expect(R.ledger(n, 0).expenses.find((e) => e.hex === k)!.amount).toBeCloseTo(25);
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
    make(theirs, { tier: "city", bar: 40, ...o });
    const at = neighbours(theirs.key).find((k) => s.map.hexes[k] && s.map.hexes[k].terrain !== "mountain" && !s.sites[k])!;
    s.armies.push({ id: 1, name: "Test", owner: 0, home: mine.key, hex: at, health: 1, unity: 80, moves: 2 });
    s.nextArmyId = 2;
    s.sites[mine.key].buildings = ["barracks"];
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
      const t = first(c);
      c.sites = { [a]: { ...t, key: a, type: "mine", bar }, [b]: { ...t, key: b, type: "mine", bar: 0 } };
    });
    expect(R.pollutionCut(at(80), b)).toBe(0);
    expect(R.pollutionCut(at(95), b)).toBeCloseTo(0.3);
  });
  it("canals pollute downstream only", () => {
    const s = start(), ks = s.map.canals[0].slice(1);
    const c = edit(s, (c) => { const t = first(c); c.sites = Object.fromEntries(ks.map((k, i) => [k, { ...t, key: k, type: "canal", bar: i === 1 ? 100 : 0 }])); });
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
    for (let t = 0; t < 40; t++) {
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
