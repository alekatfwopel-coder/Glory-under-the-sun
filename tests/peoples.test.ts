import { expect, it } from "vitest";
import { CONFIG as C } from "../src/config.ts";
import { aiTurn } from "../src/ai/ai.ts";
import { CARDS } from "../src/buildings.ts";
import { compare } from "../src/engine/forecast.ts";
import { offerOf, ownWork, plan, IDS } from "../src/engine/build.ts";
import { act, newGame, resolveTurn, upgrade, whyNot } from "../src/engine/game.ts";
import * as F from "../src/engine/formulas.ts";
import { habitsOf } from "../src/engine/effects.ts";
import { distance } from "../src/engine/hex.ts";
import * as R from "../src/engine/rules.ts";
import type { GameState, PeopleId, Site } from "../src/engine/types.ts";
import { lookUp } from "../src/ui/glossary.ts";
import * as P from "../src/ui/panels.ts";
import { PEOPLE_IDS, peopleText } from "../src/ui/peoples.ts";

const match = (me?: PeopleId, foe?: PeopleId, seed = 4242) => newGame({ seed, players: [{ human: true, personality: "balanced", ...(me ? { people: me } : {}) }, { human: false, personality: "raider", ...(foe ? { people: foe } : {}) }] });
/** The same match, with a seat's sites gathered onto the ground around its first. */
const gather = (s: GameState, p: number) => { const [x, ...rest] = R.sitesOf(s, p); const free = Object.keys(s.map.hexes).filter((k) => !s.sites[k]).sort((a, b) => distance(a, x.key) - distance(b, x.key)); rest.forEach((y, i) => { const k = free[i]; s.map.hexes[k].spot = s.map.hexes[y.key].spot; delete s.sites[y.key]; s.sites[k] = { ...y, key: k }; }); return s; };
/** The first site of a seat, changed in place. */
const site = (s: GameState, p: number, o: Partial<Site>) => Object.assign(R.sitesOf(s, p)[0], o);
const grow = (me: PeopleId | undefined, o: Partial<Site>) => { const s = match(me), x = site(s, 0, { trouble: 0, debt: 0, ...o }); return F.growthOf(x, habitsOf(s, 0)); };

it("each people leans into its own bar, and pays where it should", () => {
  expect(grow("qorridim", { tier: "community", bar: 40 })).toBeCloseTo(grow(undefined, { tier: "community", bar: 40 }) * 1.25);
  expect(grow("temeshti", { tier: "city", bar: 10 })).toBeCloseTo(C.luxury.growth * 1.25);
  expect(grow("kuhrazi", { tier: "city", bar: 10 })).toBeCloseTo(C.luxury.growth * 0.75);
  const q = match("qorridim"), x = site(q, 0, { tier: "city", bar: 5, debt: 50 });
  expect(F.loosened(x, habitsOf(q, 0))).toBeCloseTo(F.loosened(x, []) / 2);
  const k = match("kuhrazi"), y = site(k, 0, { tier: "community", bar: 100 });
  expect(F.kinCulture(y, habitsOf(k, 0))).toBeCloseTo(F.kinCulture(y, []) * 7);
});
it("only its own people are offered its building, everywhere it fits", () => {
  for (const p of PEOPLE_IDS) {
    const b = plan(ownWork(p)), mine = match(p), none = match();
    expect(offerOf(mine, site(mine, 0, { tier: b.tier }))).toContain(ownWork(p));
    expect(offerOf(none, site(none, 0, { tier: b.tier })).some((id) => plan(id).people)).toBe(false);
  }
  expect(new Set(IDS.map((id) => plan(id).name)).size).toBe(IDS.length);
});
it("bought soldiers arrive ready, never soften in a City, and take it if they go unpaid", () => {
  const s = match("azgharid"), x = site(s, 0, { tier: "city", bar: 60 });
  s.players[0].goods.gold = 59;
  expect(whyNot(s, 0, { type: "raise", site: x.key })).toContain("60 gold");
  s.players[0].goods.gold = 60;
  let t = act(s, 0, { type: "raise", site: x.key });
  expect(t.armies[0]).toMatchObject({ health: 1, unity: 60 });
  expect(t.players[0].goods.gold).toBe(0);
  expect(R.cityLife(t.sites[x.key], 60, habitsOf(t, 0))).toBe(60);
  for (const y of R.sitesOf(t, 0)) if (y.key !== x.key) delete t.sites[y.key];
  expect(P.band(t, 0).join()).toContain(`seize ${x.name}`);
  t = resolveTurn(t);
  expect(t.sites[x.key]).toMatchObject({ owner: -1, secededFrom: 0 });
  expect(t.armies).toHaveLength(0);
  expect(t.events.filter((e) => e.kind === "secede")).toHaveLength(1);
});
it("a garrison people keeps half its Unity, leaves the rest as debt, and goes home sooner", () => {
  const take = (me?: PeopleId, tier: "community" | "city" = "community", debt = 0) => {
    const s = match(me), home = site(s, 0, { tier: "community", bar: 90 });
    s.players[0].goods.grain = 500;
    const t = act(s, 0, { type: "raise", site: home.key }), a = t.armies[0], foe = R.sitesOf(t, 1)[0];
    Object.assign(foe, { tier, bar: 1, debt, stores: 0 });
    Object.assign(a, { health: 1, unity: 100, moves: 2 });
    Object.assign(a, { hex: Object.keys(t.map.hexes).find((k) => !t.sites[k] && R.targets(t, { ...a, hex: k }).has(foe.key))! });
    for (let i = 0; i < 40; i++) { const u = act({ ...t, rng: t.rng + i * 977 }, 0, { type: "attack", army: a.id, to: foe.key, choice: "occupy" }); if (u.sites[foe.key].owner === 0) return { site: u.sites[foe.key], army: u.armies.find((b) => b.id === a.id)! }; }
    throw new Error("never won");
  };
  const j = take("jundari"), n = take();
  expect(n.army.unity).toBe(0); expect(n.site).toMatchObject({ debt: 0, held: { left: C.war.holdTurns } });
  expect(j.army.unity).toBeCloseTo(50); expect(j.site.resent).toBeCloseTo(50, 1); expect(take("jundari", "community", 60).site.debt).toBe(60); expect(take("jundari", "city").site.debt).toBeCloseTo(50, 1);
  expect(F.growthOf(j.site, [])).toBeCloseTo(F.growthOf({ ...j.site, resent: 0 }, []) / 2, 1);
  let y = j.site, n0 = 0; while (y.resent && n0 < 200) { y = F.stepBars(y, { seep: 0, flood: 0 }); n0++; }
  expect(n0).toBeGreaterThan(5); expect(n0).toBeLessThan(60); expect(y.bar).toBeGreaterThan(j.site.bar);
  expect(j.site.held!.left).toBe(2);
});
it("no people plays twice, and a map number always gives the same rivals", () => {
  expect(() => match("jundari", "jundari")).toThrow();
  for (const me of PEOPLE_IDS) for (let n = 1; n < 40; n++) {
    const c: P.Choices = { me, rivals: [{ temper: "builder", people: "" }, { temper: "raider", people: me === "kuhrazi" ? "" : "kuhrazi" }], seed: String(n) }, who = P.seats(c);
    expect(new Set(who).size).toBe(3);
    expect(P.seats(c)).toEqual(who);
  }
});
it.each(PEOPLE_IDS)("the %s play to the end, and every figure on the way shows its working", (me) => {
  const foe = PEOPLE_IDS[(PEOPLE_IDS.indexOf(me) + 1) % PEOPLE_IDS.length], marks = /data-tip="(calc:[^"]+)"/g;
  expect(peopleText(me)).not.toMatch(/undefined|NaN/);
  let s = match(me, foe, 77);
  while (!s.over) {
    if (s.turn % 12 === 0) {
      const html = P.topBar(s, 0) + P.overview(s, 0, []) + P.ledgerPanel(s, 0) + Object.keys(s.map.hexes).map((k) => (s.sites[k] || R.armyAt(s, k) ? P.hexPanel(s, 0, k, null, {}) : "")).join("") + R.armiesOf(s, 0).flatMap((a) => [...R.targets(s, a).keys()].map((to) => P.battleDialog(s, a, to))).join("");
      expect(html).not.toMatch(/undefined|NaN/);
      for (const m of html.matchAll(marks)) { const t = lookUp(s, m[1]); expect(t, m[1]).not.toBeNull(); expect(t!.body, m[1]).not.toMatch(/undefined|NaN/); }
    }
    for (const p of s.players) if (p.alive) s = aiTurn(s, p.id);
    s = resolveTurn(s);
  }
});
it.each(["city", "community"] as const)("a seized City takes the army standing in it, and the turn still ends (its home a %s)", (tier) => {
  const s = match("azgharid"), [one, two, rest] = R.sitesOf(s, 0);
  Object.assign(one, { tier: "city", bar: 60 }); Object.assign(two, { tier, bar: 60, type: "mine" }); delete s.sites[rest.key];
  Object.assign(s.players[0].goods, { gold: 120, grain: 500 });
  const t = act(act(s, 0, { type: "raise", site: one.key }), 0, { type: "raise", site: two.key });
  t.armies[1].hex = one.key; t.armies[0].hex = two.key;
  Object.assign(t.players[0].goods, { gold: 0, grain: 0 });
  const b = R.ledger(t, 0);
  expect(b.unpaidArmies).toContain(t.armies[0].id);
  expect(tier === "city" ? b.unpaidArmies : b.unfedArmies).toContain(t.armies[1].id);
  const u = resolveTurn(t);
  expect(u.sites[one.key].owner).toBe(-1);
  expect(u.armies).toHaveLength(0);
});
it("a saved match picks up a people's new name, and a match without peoples keeps its own", () => {
  const s = match("jundari", "ashuvari"), old = match();
  s.players[0].name = "Garrison Lords of Jundar";
  expect(upgrade(s).players.map((p) => p.name)).toEqual([C.peoples.jundari.name, C.peoples.ashuvari.name]);
  expect(upgrade(old).players.map((p) => p.name)).toEqual(old.players.map((p) => p.name));
});
it("the Farhavid move a quarter of a debt to like places nearby, and keep it all when there are none", () => {
  const s = gather(match("farhavid"), 0), [x, y, z] = R.sitesOf(s, 0);
  for (const q of [x, y, z]) Object.assign(q, { bar: 50 });
  y.bar = 98;
  const { to } = R.spread(s, x), t = act(s, 0, { type: "advance", site: x.key });
  expect(to.length).toBe(2);
  expect(t.sites[x.key].debt).toBeCloseTo(37.5);
  expect(t.sites[y.key].bar).toBe(100); expect(t.sites[z.key].bar).toBeCloseTo(56.25);
  for (const q of [y, z]) delete s.sites[q.key];
  expect(act(s, 0, { type: "advance", site: x.key }).sites[x.key].debt).toBe(50);
  // What the panel promises is what happens
  const c = match("farhavid"), a = R.sitesOf(c, 0)[0]; a.bar = 40;
  expect(compare(c, a.key)!.now.debts[0]).toBeCloseTo(act(c, 0, { type: "advance", site: a.key }).sites[a.key].debt, 5);
});
it("a House of Records clears debt faster in Communities near it", () => {
  const s = gather(match("farhavid"), 0), [x, y] = R.sitesOf(s, 0);
  Object.assign(x, { tier: "community", bar: 10, debt: 40 }); Object.assign(y, { tier: "city", bar: 10 });
  const before = resolveTurn(s).sites[x.key].debt;
  y.buildings = ["houserecords"];
  expect(40 - resolveTurn(s).sites[x.key].debt).toBeCloseTo((40 - before) * 1.5, 1);
});
it("the Old Empire starts with a City that grows at half speed, and savings", () => {
  const s = match("vasilarii"), n = match(), city = R.sitesOf(s, 0).find((x) => x.tier === "city")!;
  expect(R.sitesOf(s, 0)).toHaveLength(4); expect(city.bar).toBe(10);
  expect(s.players[0].goods.gold).toBe(n.players[0].goods.gold + 150);
  expect(F.growthOf(city, habitsOf(s, 0))).toBeCloseTo(C.luxury.growth / 2);
  expect(R.ledger(s, 0).expenses.some((l) => l.good === "gold" && l.hex === city.key)).toBe(true);
});
it("an army settled on land feeds itself, frees its old home, and keeps its Unity there", () => {
  const s = match("toghrani"), [home, land] = R.sitesOf(s, 0);
  Object.assign(home, { tier: "community", bar: 80 }); s.players[0].goods.grain = 500; s.players[0].goods.materials = 500; s.players[0].goods.gold = 500;
  let t = act(s, 0, { type: "raise", site: home.key }); const id = t.armies[0].id;
  expect(whyNot(t, 0, { type: "grant", army: id, site: land.key })).toContain("stand there");
  t.armies[0].hex = land.key;
  const usual = F.growthOf(t.sites[land.key], habitsOf(t, 0));
  t = act(t, 0, { type: "grant", army: id, site: land.key });
  expect(t.sites[land.key].fief).toBe(true);
  expect(R.siteOutputNow(t, t.sites[land.key])).toBe(0);
  expect(R.armyPay(t, t.armies[0]).amount).toBe(0);
  t.sites[land.key].buildings = ["fishponds"]; expect(R.gives(t, t.sites[land.key])).toEqual([]); t.sites[land.key].buildings = [];
  expect(F.growthOf(t.sites[land.key], habitsOf(t, 0))).toBeCloseTo(usual * 2);
  expect(whyNot(t, 0, { type: "raise", site: home.key })).toBeNull();
  t.armies[0].unity = 79; t = resolveTurn(t);
  expect(t.armies.find((a) => a.id === id)!.unity).toBeCloseTo(80); expect(t.armies.find((a) => a.id === id)!.home).toBe(land.key);
  t.sites[land.key].bar = 30;
  const up = act(t, 0, { type: "advance", site: land.key });
  expect(up.sites[land.key].fief).toBeUndefined(); expect(up.armies[0].granted).toBeUndefined();
  expect(act(t, 0, { type: "disband", army: id }).sites[land.key].fief).toBeUndefined();
  const p = match("qorridim"), h = site(p, 0, { tier: "community", bar: 80 }), q = act(Object.assign(p, {}), 0, { type: "raise", site: h.key });
  q.armies[0].hex = R.sitesOf(q, 0)[1].key;
  expect(whyNot(q, 0, { type: "grant", army: q.armies[0].id, site: q.armies[0].hex })).toContain("pay their armies");
});
it("obelisks use up Extraction, and each one in a place is worth less", () => {
  let s = match("nebhari"); const x = site(s, 0, { bar: 59 }), O = C.peoples.nebhari.obelisk, a = { type: "obelisk", site: x.key } as const;
  s.players[0].goods.materials = 1000;
  expect(whyNot(s, 0, a)).toContain("60%");
  for (let n = 0; n < O.culture / O.less; n++) {
    s.sites[x.key].bar = 100; const had = s.players[0].culture;
    s = act(s, 0, a);
    expect(s.players[0].culture - had).toBeCloseTo(O.culture - n * O.less); expect(s.sites[x.key].bar).toBe(60);
  }
  expect(whyNot(s, 0, a)).toContain("Nobody");
  s = match("nebhari"); site(s, 0, { bar: 80, buildings: ["causeway"] }); s.players[0].goods.materials = 100;
  expect(act(s, 0, a).sites[x.key].bar).toBe(50);
  Object.assign(s.sites[x.key], { bar: 100, trouble: 2, card: { id: Object.keys(CARDS)[0], turn: 1 } });
  const calm = act(s, 0, a).sites[x.key]; expect(calm.trouble).toBe(0); expect(calm.card).toBeUndefined();
});
it("only the Colonists found a Community outright, at a price and with no debt", () => {
  const s = match("antheriad"), n = match();
  const k = Object.keys(s.map.hexes).find((h) => !whyNot(s, 0, { type: "found", site: h }))!, a = { type: "found", site: k, as: "community" } as const;
  s.players[0].goods.materials = n.players[0].goods.materials = 500;
  expect(whyNot(n, 0, a)).toContain("Antheriad");
  const t = act(s, 0, a), x = t.sites[k];
  expect(x).toMatchObject({ tier: "community", debt: 0, bar: C.peoples.antheriad.plants.unity });
  expect(500 - t.players[0].goods.materials).toBe(Math.round(R.foundingCost(s, 0, k) * C.peoples.antheriad.plants.cost));
  expect(F.growthOf(x, habitsOf(t, 0))).toBeCloseTo(C.unity.growth * 0.75 * 1.1);
  // Not a City bought in one turn
  const up = { type: "advance", site: k } as const, settle = C.peoples.antheriad.plants.settle;
  expect(whyNot(t, 0, up)).toContain("just arrived"); expect(compare(t, k)!.now.advanceIn).toBe(settle);
  t.turn += settle; expect(whyNot(t, 0, up)).toBeNull();
});
