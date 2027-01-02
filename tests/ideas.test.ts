import { describe, expect, it } from "vitest";
import { CONFIG as C } from "../src/config.ts";
import { habitsOf } from "../src/engine/effects.ts";
import * as H from "../src/engine/faith.ts";
import * as F from "../src/engine/formulas.ts";
import { act, newGame, resolveTurn, upgrade, whyNot } from "../src/engine/game.ts";
import * as I from "../src/engine/ideas.ts";
import { reachOf } from "../src/engine/links.ts";
import * as R from "../src/engine/rules.ts";
import type { CustomId, GameState, PeopleId, Site } from "../src/engine/types.ts";
import { full, n1, pct } from "../src/ui/text.ts";

const match = (me?: PeopleId, foe?: PeopleId) => newGame({ seed: 4242, players: [{ human: true, personality: "balanced", ...(me ? { people: me } : {}) }, { human: true, personality: "balanced", ...(foe ? { people: foe } : {}) }] });
/** A match with nothing in it but these places: mine 4,1 and 3,2 beside it, and a far oasis. */
const A = "4,1", B = "3,2", D = "-3,0";
const put = (s: GameState, key: string, owner: number, o: Partial<Site> = {}): Site => {
  s.map.hexes[key].spot ??= { type: "oasis" } as never;
  return (s.sites[key] = { key, name: `P${key}`, type: s.map.hexes[key].spot!.type, tier: "community", owner, bar: 0, debt: 0, trouble: 0, unpaid: false, buildings: [], defunded: false, cooldown: 0, lastPay: null, wreck: 0, secededFrom: null, god: true, ...o });
};
const two = (mine: Partial<Site>, theirs: Partial<Site>, me?: PeopleId, foe?: PeopleId) => {
  const s = match(me, foe); s.sites = {}; s.armies = [];
  put(s, A, 0, mine); put(s, B, 1, theirs);
  s.players.forEach((p) => { p.goods = { grain: 300, materials: 300, gold: 300 }; });
  return s;
};
const army = (s: GameState, home: string, owner = s.sites[home].owner, unity = 80) => { const a = { id: s.nextArmyId++, name: `N${s.nextArmyId}`, owner, home, hex: home, health: 1, unity, moves: 2 }; s.armies.push(a); return a; };

describe("great thoughts", () => {
  it("come once to a place, suit its land, and can be thought of only once in the world", () => {
    const s = two({ tier: "settlement", bar: 89 }, { tier: "settlement", bar: 95 });
    expect(I.thoughts(s, s.sites[A])).toEqual([]);
    s.sites[A].bar = 90;
    expect(I.thoughts(s, s.sites[A]).sort()).toEqual(["digging", "furnace"]);
    const t = act(s, 0, { type: "think", site: A, id: "digging" });
    expect(t.players[0].customs).toEqual(["digging"]);
    expect(t.sites[A].knows).toEqual(["digging"]);
    expect(I.thoughts(t, t.sites[A])).toEqual([]);
    expect(whyNot(t, 1, { type: "think", site: B, id: "digging" })).toMatch(/already/);
    expect(I.thoughts(t, t.sites[B])).toEqual(["furnace"]);
  });
  it("number three for each people and one of its own, and one more for Zahren with a House of Wisdom", () => {
    for (const people of ["qorridim", "zahrenid"] as const) {
      let s = two({ tier: "settlement", bar: 95 }, {}, people);
      const at = Object.keys(s.map.hexes).filter((k) => s.map.hexes[k].spot && !s.sites[k]);
      let n = 0;
      const all = (over: Partial<Site>) => { const k = at[n++]; put(s, k, 0, { ...over }); const x = I.thoughts(s, s.sites[k])[0]; if (x) s = act(s, 0, { type: "think", site: k, id: x }); };
      for (const o of [{ tier: "settlement", bar: 95 }, { bar: 75 }, { tier: "city", bar: 30 }] as const) for (let i = 0; i < 3; i++) all(o);
      expect(s.invented!.length).toBe(4);
      expect(s.invented!.filter((v) => I.idea(v.id).people).map((v) => I.idea(v.id).people)).toEqual([people]);
      if (people === "zahrenid") { Object.values(s.sites).find((x) => x.tier === "city")!.buildings = ["housewisdom"]; all({ bar: 75 }); all({ bar: 75 }); expect(s.invented!.length).toBe(5); }
    }
  });
});

describe("how Ideas travel", () => {
  const taught = (unity: number, me?: PeopleId, foe?: PeopleId) => { const s = two({ bar: unity }, { knows: ["sworn"] }, me, foe); s.players[1].customs = ["sworn"]; s.invented = [{ id: "sworn", by: 1, site: B, turn: 1, takers: [] }]; return s; };
  it("ten a turn to an open place, nothing to a closed one, and only what is lived by", () => {
    const rate = (s: GameState) => I.hearings(s, s.sites[A])[0]?.rate;
    expect(rate(taught(0))).toBeCloseTo(10);
    expect(rate(taught(75))).toBeCloseTo(2.5);
    const s = taught(0); put(s, "4,2" in s.map.hexes ? "4,2" : "5,1", 1, {});
    expect(rate(s)).toBeCloseTo(20);
    s.players[1].customs = []; expect(rate(s)).toBeUndefined();
    const old = taught(0); Object.assign(old.sites[A], { tier: "city", debt: 40 }); expect(rate(old)).toBeCloseTo(6);
    const young = taught(0); young.sites[A].tier = "settlement"; expect(rate(young)).toBeUndefined();
  });
  it("reach 3 hexes, farther from a grand City or a crossing", () => {
    const s = two({}, {});
    expect(reachOf(s.sites[A])).toBe(3);
    expect(reachOf({ ...s.sites[A], tier: "city", bar: 45 })).toBe(5);
    expect(reachOf({ ...s.sites[A], traits: ["crossing"] })).toBe(5);
  });
  it("come twice as fast to the Zahrenid, and leave them twice as fast", () => {
    expect(I.hearings(taught(0, "zahrenid"), taught(0, "zahrenid").sites[A])[0].rate).toBeCloseTo(20);
    expect(I.hearings(taught(0, undefined, "zahrenid"), taught(0, undefined, "zahrenid").sites[A])[0].rate).toBeCloseTo(20);
  });
  it("are known at 100, and make their birthplace famous once taken up", () => {
    let s = taught(0); s.sites[A].hears = { sworn: 95 };
    s = resolveTurn(s);
    expect(s.sites[A].knows).toEqual(["sworn"]);
    expect(R.fameOf(s, s.sites[B])).toBe(0);
    const before = R.ledger(s, 1).works;
    s = act(s, 0, { type: "custom", id: "sworn" });
    expect(R.fameOf(s, s.sites[B])).toBeCloseTo(0.2);
    expect(R.ledger(s, 1).works - before).toBeCloseTo(0.2);
    s.sites[B].owner = 0; expect(R.ledger(s, 0).works).toBeCloseTo(0.2);
  });
});

describe("keeping and losing Ideas", () => {
  it("a second place costs 10, and nothing with Paper", () => {
    const s = two({ knows: ["sworn"] }, {}); put(s, "5,-1", 0);
    expect(whyNot(s, 0, { type: "copy", site: "5,-1", id: "sworn" })).toBe("Costs 10 Learning.");
    s.players[0].ideas = 12; const t = act(s, 0, { type: "copy", site: "5,-1", id: "sworn" });
    expect([t.players[0].ideas, t.sites["5,-1"].knows]).toEqual([2, ["sworn"]]);
    s.players[0].ideas = 0; s.players[0].customs = ["paper"]; expect(whyNot(s, 0, { type: "copy", site: "5,-1", id: "sworn" })).toBeNull();
  });
  const won = (choice: "occupy" | "sack") => {
    const s = two({ bar: 90 }, { tier: "city", bar: 30, knows: ["writtenlaw"] }); put(s, D in s.map.hexes ? D : "1,0", 1, {});
    s.players[1].customs = ["writtenlaw"]; s.invented = [{ id: "writtenlaw", by: 1, site: B, turn: 1, takers: [] }];
    const a = army(s, A, 0, 100); a.health = 1; s.sites[B].legacies = [];
    for (let i = 0; i < 3; i++) army(s, A, 0, 100).hex = `x${i}`;
    s.armies.length = 1; s.sites[A].buildings = ["raidershall", "bronzefoundry"];
    return act(s, 0, { type: "attack", army: a.id, to: B, choice });
  };
  it("taking a place teaches you, and sacking it loses what only it knew", () => {
    const kept = won("occupy"); expect(kept.sites[B].owner).toBe(0);
    expect(I.known(kept, 0)).toEqual(["writtenlaw"]); expect(kept.players[1].customs).toEqual([]); expect(I.invention(kept, "writtenlaw")!.lost).toBeUndefined();
    const gone = won("sack"); expect(gone.sites[B].wreck).toBeGreaterThan(0);
    expect(gone.invented![0].lost).toBe(true); expect(gone.players[1].customs).toEqual([]);
    Object.assign(gone.sites[A], { tier: "city", bar: 40 }); expect(I.thoughts(gone, gone.sites[A])).not.toContain("writtenlaw");
  });
});

describe("what the new Ideas do", () => {
  const live = (id: CustomId, o: Partial<Site> = {}) => { const s = two(o, {}), t = two(o, {}); t.players[0].customs = [id]; return [s, t] as const; };
  it("each does what it says", () => {
    let [s, t] = live("furnace", { tier: "settlement", bar: 100 });
    expect(R.landYield(t, t.sites[A], 100).find((y) => y.cause.id === "furnace")!.amount).toBeCloseTo(15);
    [s, t] = live("starroads"); expect(R.foundReach(t, 0) - R.foundReach(s, 0)).toBe(1); expect(R.foundingCost(t, 0) / R.foundingCost(s, 0)).toBeCloseTo(0.75);
    [s, t] = live("hillwatch", { bar: 100 }); expect(R.siteDefence(t, t.sites[A]) / R.siteDefence(s, s.sites[A])).toBeGreaterThan(1.1);
    [s, t] = live("harvest"); expect(R.armyPay(t, army(t, A)).amount / R.armyPay(s, army(s, A)).amount).toBeCloseTo(0.5);
    [s, t] = live("ancestors", { bar: 100 }); expect(F.kinCulture(t.sites[A], habitsOf(t, 0)) / F.kinCulture(s.sites[A], [])).toBeCloseTo(2);
    expect(F.kinCulture(s.sites[A], ["kuhrazi", "ancestors"]) / F.kinCulture(s.sites[A], [])).toBeCloseTo(8);
    [s, t] = live("script"); expect(R.saleGold(t, "grain", 50, 0) / R.saleGold(s, "grain", 50, 0)).toBeCloseTo(1.25);
    [s, t] = live("bills"); expect(R.buyGold(t, "grain", 50, 0) / R.buyGold(s, "grain", 50, 0)).toBeCloseTo(0.75);
    [s, t] = live("siegecraft"); { const e = (g: GameState) => R.storesEaten(g, g.sites[B], [army(g, A)]); expect(e(t) / e(s)).toBeCloseTo(1.3); }
    [s, t] = live("longride"); expect(R.recruits(t, t.sites[A]).health).toBe(1);
    [s, t] = live("furrow"); expect(F.foulsFrom(t.sites[A], habitsOf(t, 0))).toBeCloseTo(90);
    [s, t] = live("barracks", { tier: "city", debt: 10 }); expect(R.recruits(t, t.sites[A]).unity).toBe(35);
    [s, t] = live("shareout"); expect(R.loot(t, { ...t.sites[B], bar: 50 }, 0).amount / R.loot(s, { ...s.sites[B], bar: 50 }, 0).amount).toBeCloseTo(1.5);
    [s, t] = live("ledgers", { tier: "city" }); expect(R.repairCost(t, t.sites[A]) / R.repairCost(s, s.sites[A])).toBeCloseTo(0.8); expect(R.buildCost(t, t.sites[A], "monument") / R.buildCost(s, s.sites[A], "monument")).toBeCloseTo(0.8);
    [s, t] = live("fire", { tier: "city" }); expect(R.toll(t, t.sites[A]) / R.toll(s, s.sites[A])).toBeCloseTo(1.5);
    [s, t] = live("muster"); expect(R.recruits(t, t.sites[A]).cost / R.recruits(s, s.sites[A]).cost).toBeCloseTo(0.5);
    [s, t] = live("cord", { tier: "city" }); expect(R.buildCost(t, t.sites[A], "monument") / R.buildCost(s, s.sites[A], "monument")).toBeCloseTo(0.75);
    [s, t] = live("paper", { tier: "city", bar: 50 }); expect(F.ideas(t.sites[A], ["paper"]) / F.ideas(s.sites[A], [])).toBeCloseTo(1.5);
  });
  it("the Village Oath puts feuds off for five turns", () => {
    const run = (habits: CustomId[]) => { let x: Site = { ...two({ bar: 100 }, {}).sites[A] }, n = 0; while (!x.trouble) { x = F.stepBars(x, { seep: 0, flood: 0, habits }); n++; } return n; };
    expect(run(["oath"]) - run([])).toBe(5);
  });
  it("the Founders’ Charter starts new Settlements at 15", () => {
    const s = match(); s.players[0].customs = ["charter"]; s.players[0].goods.materials = 500;
    const k = Object.keys(s.map.hexes).find((h) => !whyNot(s, 0, { type: "found", site: h }))!;
    expect(act(s, 0, { type: "found", site: k }).sites[k].bar).toBe(15);
  });
  it("the River Calendar brings grain with the flood", () => {
    const k = Object.keys(match().map.hexes).find((h) => match().map.hexes[h].spot?.type === "canal")!;
    const end = (c: CustomId[]) => { const s = two({}, {}); put(s, k, 0, { tier: "settlement" }); s.players[0].customs = c; if (c.length) s.sites[A].knows = c; while (R.turnsToFlood(s.turn)) s.turn++; return resolveTurn(s).players[0].goods.grain; };
    expect(end(["calendar"]) - end([])).toBeCloseTo(15);
  });
});

describe("faith", () => {
  it("comes from Communities above 30 Unity, and pays for what it says", () => {
    const s = two({ bar: 50, debt: 40 }, {});
    expect(R.ledger(s, 0).faith).toBeCloseTo(1); expect(F.faith({ ...s.sites[A], bar: 29 })).toBe(0);
    expect(resolveTurn(s).players[0].faith).toBeCloseTo(1);
    s.players[0].faith = 100;
    let t = act(s, 0, { type: "cleanse", site: A }); expect([t.players[0].faith, t.sites[A].debt]).toEqual([85, 25]);
    t = act(act(s, 0, { type: "pilgrimage" }), 0, { type: "pilgrimage" }); expect([t.players[0].faith, t.players[0].culture]).toEqual([50, 6]);
    const a = army(s, A, 0, 20); a.hex = B; s.sites[B].owner = -1; expect(R.attrition(s, a)).toBeGreaterThan(0);
    t = act(s, 0, { type: "bless", army: a.id }); expect(R.attrition(t, t.armies[0])).toBe(0); expect(t.armies[0].blessed).toBe(8);
  });
  it("old gods help their people at home", () => {
    const s = two({ bar: 50 }, {}), a = army(s, A), name = R.fightFactors(s, a, A, false).map((f) => f.times);
    expect(name).toContain(1.2);
    expect(F.growthOf({ ...s.sites[A], bar: 0 })).toBeCloseTo(C.unity.growth * 1.1);
    Object.assign(s.sites[A], { tier: "city", bar: 10, debt: 50 });
    const t = act(s, 0, { type: "temple", site: A }), was = R.ledger(s, 0), now = R.ledger(t, 0);
    expect(now.culture - was.culture).toBeCloseTo(1); expect(was.net.gold - now.net.gold).toBeCloseTo(15);
  });
  const founded = (mine: Partial<Site> = {}, theirs: Partial<Site> = {}) => { const s = two({ bar: 100, ...mine }, theirs); s.players[0].faith = 200; return act(s, 0, { type: "creed", site: A }); };
  it("a creed costs 40, then 10 more for each in the world, half on a holy hill", () => {
    const s = founded(); expect(s.players[0].faith).toBe(160); expect(s.sites[A].creed).toBe(0);
    expect(whyNot(s, 0, { type: "creed", site: A })).toMatch(/already/);
    Object.assign(s.sites[B], { bar: 80 }); s.players[1].faith = 49; expect(whyNot(s, 1, { type: "creed", site: B })).toBe("Costs 50 Faith.");
    s.sites[B].traits = ["holyhill"]; expect(whyNot(s, 1, { type: "creed", site: B })).toBeNull();
  });
  it("spreads without asking, earns its founder Culture once, and can be held off or hurried", () => {
    let s = founded(); const rate = () => H.preaching(s, s.sites[B])[0]?.rate;
    expect(rate()).toBeCloseTo(5);
    expect(H.preaching(act(s, 0, { type: "preach", site: B }), { ...s.sites[B], preached: { creed: 0, left: 10 } })[0].rate).toBeCloseTo(10);
    s.players[1].faith = 10; expect(H.preaching(act(s, 1, { type: "steadfast", site: B }), act(s, 1, { type: "steadfast", site: B }).sites[B])).toEqual([]);
    s.sites[B].belief = { 0: 96 }; const before = s.players[0].culture;
    s = resolveTurn(s); expect(s.sites[B].creed).toBe(0);
    expect(s.players[0].culture - before).toBeGreaterThanOrEqual(1); expect(s.creeds![0].won).toEqual([B]);
    expect(H.convert(s, s.sites[B], 0)).toBe(0);
    s.sites[A] = { ...s.sites[A], tier: "city", bar: 25 }; expect(R.zealOf(s.sites[A])).toBeCloseTo(0.5); s.sites[A].bar = 50; expect(R.zealOf(s.sites[A])).toBe(0);
  });
  it("binds armies together, and makes them unwilling to fight their own", () => {
    const s = founded(); const a = army(s, A); put(s, "4,0" in s.map.hexes ? "4,0" : "5,0", 0, { creed: 0, bar: 90 }); const b = army(s, Object.keys(s.sites)[2]);
    expect(R.hostOrder(s, [a, b])).toBeCloseTo(1.1); expect(R.quarrelOf(s, [a, b])).toBe(0);
    s.sites[b.home].creed = undefined; expect(R.hostOrder(s, [a, b])).toBeCloseTo(0.9); expect(R.quarrelOf(s, [a, b])).toBe(C.war.hostQuarrel);
    expect(R.unityAgainst(s, a, B)).toBe(80); s.sites[B].creed = 0; expect(R.unityAgainst(s, a, B)).toBe(60);
  });
  it("is given up, or paid for, when a believing City grows rich", () => {
    let s = founded(); Object.assign(s.sites[A], { tier: "city", bar: 52, cards: ["workshops", "garden"] });
    s = resolveTurn(s); expect(s.sites[A].card?.id).toBe("reformers");
    expect(act(s, 0, { type: "answer", site: A, answer: 0 }).sites[A].bar).toBeCloseTo(s.sites[A].bar - 10);
    expect(act(s, 0, { type: "answer", site: A, answer: 1 }).sites[A].creed).toBeUndefined();
  });
});

it("a match saved before this round keeps its customs as Ideas, and gains its gods", () => {
  const s = match() as unknown as Record<string, never> & GameState;
  delete s.invented; delete s.creeds; s.players[0].customs = ["digging"]; for (const p of s.players) delete p.faith; for (const x of Object.values(s.sites)) delete x.god;
  const t = resolveTurn(upgrade(JSON.parse(JSON.stringify(s))));
  expect(t.players[0].customs).toEqual(["digging"]); expect(I.known(t, 0)).toEqual(["digging"]);
  expect(t.creeds).toEqual([]); expect(Object.values(t.sites).every((x) => x.god)).toBe(true);
});
it("numbers show one decimal on screen and all they have in tooltips", () => {
  expect([n1(14.5), n1(14), n1(1234.56), pct(0.125), full(14.256), full(3)]).toEqual(["14.5", "14.0", "1,234.6", "12.5%", "14.256", "3"]);
});
