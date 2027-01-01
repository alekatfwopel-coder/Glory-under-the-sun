import { expect, it } from "vitest";
import { CONFIG as C } from "../src/config.ts";
import { aiTurn } from "../src/ai/ai.ts";
import { offerOf, ownWork, plan, IDS } from "../src/engine/build.ts";
import { act, newGame, resolveTurn, upgrade, whyNot } from "../src/engine/game.ts";
import * as F from "../src/engine/formulas.ts";
import { habitsOf } from "../src/engine/effects.ts";
import * as R from "../src/engine/rules.ts";
import type { GameState, PeopleId, Site } from "../src/engine/types.ts";
import { lookUp } from "../src/ui/glossary.ts";
import * as P from "../src/ui/panels.ts";
import { PEOPLE_IDS, peopleText } from "../src/ui/peoples.ts";

const match = (me?: PeopleId, foe?: PeopleId, seed = 4242) => newGame({ seed, players: [{ human: true, personality: "balanced", ...(me ? { people: me } : {}) }, { human: false, personality: "raider", ...(foe ? { people: foe } : {}) }] });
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
  const foe = PEOPLE_IDS[(PEOPLE_IDS.indexOf(me) + 1) % 6], marks = /data-tip="(calc:[^"]+)"/g;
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
