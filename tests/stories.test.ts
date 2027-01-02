import { describe, expect, it } from "vitest";
import { CONFIG as C } from "../src/config.ts";
import { aiTurn } from "../src/ai/ai.ts";
import { cardOf } from "../src/engine/build.ts";
import { LEGACY } from "../src/engine/effects.ts";
import * as F from "../src/engine/formulas.ts";
import { act, newGame, resolveTurn, upgrade, whyNot } from "../src/engine/game.ts";
import { linked } from "../src/engine/links.ts";
import * as R from "../src/engine/rules.ts";
import type { GameState, Site } from "../src/engine/types.ts";
import { STORIES, STORY_IDS, type Story } from "../src/stories.ts";
import { troubleCard } from "../src/ui/buildings.ts";
import { crisisPanel, digCard } from "../src/ui/crisis.ts";
import { working } from "../src/ui/working.ts";

const match = () => newGame({ seed: 7, players: [{ human: true, personality: "balanced" }, { human: true, personality: "builder" }] });
function given(x: Partial<Site>): [GameState, string] {
  const s = match(), k = R.sitesOf(s, 0).find((y) => y.type === "mine")!.key;
  Object.assign(s.sites[k], x); s.players[0].goods = { grain: 400, materials: 2000, gold: 5000 };
  return [s, k];
}
/** Plays on, answering every chapter the same way, until the place changes. */
function until(s: GameState, k: string, answer: 0 | 1 | null, most = 60) {
  const tier = s.sites[k].tier; let chapters = 0, n = 0;
  for (; n < most && s.sites[k].tier === tier; n++) {
    s.players[0].goods.materials = 2000;
    if (answer !== null && s.sites[k].card) { chapters++; s = act(s, 0, { type: "answer", site: k, answer }); }
    s = resolveTurn(s);
  }
  return { s, chapters, n };
}

describe("stories at 100", () => {
  it("are complete, and every one leaves a scar that is known", () => {
    for (const id of STORY_IDS) { const t: Story = STORIES[id]; expect(t.chapters.length).toBe(3); expect(LEGACY[t.scar].kind).toBe("scar"); }
    for (const tier of ["settlement", "community"] as const) for (const land of ["mine", "floodplain", "canal", "oasis"])
      expect(STORY_IDS.filter((id) => { const t: Story = STORIES[id]; return t.tier === tier && (!t.land || t.land === land); }).length, `${tier} ${land}`).toBe(C.stories.open);
  });
  it("put off, they end with a place that advances by itself and keeps a scar", () => {
    for (const tier of ["settlement", "community"] as const) for (const how of [1, null] as const) {
      const [s, k] = given({ tier, bar: 100 }), r = until(s, k, how);
      expect(r.s.sites[k].tier).toBe(tier === "settlement" ? "community" : "city");
      expect(r.n).toBeGreaterThanOrEqual(15); expect(r.n).toBeLessThanOrEqual(42);
      expect(r.s.sites[k].legacies!.some((l) => STORY_IDS.some((id) => STORIES[id].scar === l.id))).toBe(true);
      expect(r.s.sites[k].plot).toBeUndefined();
      if (how) { expect(r.chapters).toBeGreaterThanOrEqual(3); expect(r.chapters).toBeLessThanOrEqual(7); }
    }
  });
  it("all settled, they still can't be used to stay for ever", () => {
    const [s, k] = given({ bar: 100 }), r = until(s, k, 0);
    expect(r.chapters).toBe(C.stories.open);
    expect(r.s.sites[k].tier).toBe("community");
    expect(r.s.sites[k].legacies ?? []).toEqual([]);
  });
  it("cost more gold the later they are settled", () => {
    let [s, k] = given({ bar: 100 });
    s = resolveTurn(s);
    const plot = s.sites[k].plot!, o = plot.open.find((y) => y.id === s.sites[k].card!.id)!;
    for (const at of [0, 1, 2]) { o.at = at; expect(cardOf(s.sites[k])!.answers[0].pay).toEqual(["gold", C.stories.settle[at]]); }
    const before = s.players[0].goods.gold;
    const n = act(s, 0, { type: "answer", site: k, answer: 0 });
    expect(before - n.players[0].goods.gold).toBe(C.stories.settle[2]);
    expect(n.sites[k]).toMatchObject({ bar: 100, trouble: 0 }); // no answer lowers what the place will inherit
    expect(troubleCard(s, 0, s.sites[k])).not.toMatch(/undefined|NaN/); expect(troubleCard(n, 0, n.sites[k])).toContain("settled");
  });
  it("wait while the place is below 100, and go on from there", () => {
    let [s, k] = given({ bar: 100 });
    s = act(resolveTurn(s), 0, { type: "answer", site: k, answer: 1 });
    const open = structuredClone(s.sites[k].plot!.open);
    s.sites[k].bar = 40;
    for (let i = 0; i < 8; i++) s = resolveTurn(s);
    expect(s.sites[k].plot!.open).toEqual(open);
  });
  it("old saves with a single trouble waiting go on", () => {
    const [s, k] = given({ bar: 100, trouble: 2 });
    (s.sites[k] as { card: unknown }).card = { id: "mine", turn: 1 };
    const u = resolveTurn(upgrade(s)); expect(u.sites[k].plot!.open.length).toBe(3);
  });
});

describe("digging canals", () => {
  const ready = () => { const s = match(); s.players[0].goods = { grain: 100, materials: 1000, gold: 2000 }; const c = s.map.canals.findIndex((_, i) => R.holdsOn(s, 0, i)); return { s, c }; };
  it("opens land for a Settlement, and costs more each time", () => {
    const { s, c } = ready(); expect(s.map.canals[c].length).toBe(C.digging.start + 1);
    const to = R.digs(s, 0, c)[0], n = act(s, 0, { type: "dig", canal: c, to });
    expect(digCard(s, 0, to)).not.toMatch(/undefined|NaN/); expect(working(s, "dig", [String(c)])).toBeTruthy();
    expect(s.map.hexes[to].spot).toBeUndefined(); // the earlier state is untouched
    expect(n.map.hexes[to].spot).toMatchObject({ type: "canal", canal: c, order: C.digging.start, traits: [R.dugLand(s, to)] });
    expect(2000 - n.players[0].goods.gold).toBe(C.digging.gold); expect(1000 - n.players[0].goods.materials).toBe(C.digging.materials);
    expect(R.digCost(n, c).gold).toBe(C.digging.gold * C.digging.more);
    expect(whyNot(n, 0, { type: "found", site: to })).toBeNull();
    expect(() => resolveTurn(act(n, 0, { type: "found", site: to }))).not.toThrow();
  });
  it("is only for those who hold a place on it", () => {
    const { s, c } = ready(); expect(R.digs(s, 1, c)).toEqual([]);
    expect(whyNot(s, 1, { type: "dig", canal: c, to: R.digs(s, 0, c)[0] })).toMatch(/place on this canal/);
  });
  it("carries Ideas as far as the water goes", () => {
    let { s, c } = ready(); const first = s.map.canals[c][1];
    for (let i = 0; i < 4; i++) { const to = R.digs(s, 0, c).sort((a, b) => Number(linked(s, { ...s.sites[first], key: a }, s.sites[first])) - Number(linked(s, { ...s.sites[first], key: b }, s.sites[first])))[0]; if (to) s = act(s, 0, { type: "dig", canal: c, to }); }
    const end = s.map.canals[c][s.map.canals[c].length - 1];
    expect(linked(s, { ...s.sites[first], key: end }, s.sites[first])).toBe(true);
  });
});

describe("an empty treasury", () => {
  const broke = () => {
    const s = match(), [a, b] = R.sitesOf(s, 0).map((x) => x.key);
    Object.assign(s.sites[a], { tier: "city", bar: 60 }); Object.assign(s.sites[b], { tier: "city", bar: 40 });
    s.players[0].goods = { grain: 300, materials: 0, gold: 0 };
    return { s, a, b };
  };
  it("opens ways out only while the gold falls short, each once", () => {
    const { s, a, b } = broke(); expect(R.shortOf(s, 0).length).toBeGreaterThan(0);
    expect(crisisPanel(s, 0)).not.toMatch(/undefined|NaN/); expect(working(s, "strip", [a])).toBeTruthy();
    const t = act(s, 0, { type: "crisis", way: "strip", site: a });
    expect(t.sites[a].bar).toBe(30); expect(t.players[0].goods.gold).toBe(240);
    t.players[0].goods.gold = 0; expect(whyNot(t, 0, { type: "crisis", way: "strip", site: b })).toMatch(/once already/);
    s.players[0].goods.gold = 9999; expect(whyNot(s, 0, { type: "crisis", way: "levy" })).toMatch(/covers/);
  });
  it("lets a City go and eases the rest for a while", () => {
    const { s, a, b } = broke(), full = F.luxuryBill(40);
    let t = act(s, 0, { type: "crisis", way: "letGo", site: a });
    expect(t.sites[a].owner).toBe(-1); expect(R.billOf(t, t.sites[b])).toBeCloseTo(full * (1 - C.crisis.letGo.off));
    t.players[0].goods.gold = 9999;
    for (let i = 0; i < C.crisis.letGo.turns; i++) { expect(t.sites[b].relief).toBeTruthy(); t = resolveTurn(t); }
    expect(t.sites[b].relief).toBeUndefined();
  });
  it("taxes the camps, and asks the faithful only where there are any", () => {
    const { s, b } = broke(), c = R.sitesOf(s, 0).find((x) => x.tier === "settlement")!;
    c.bar = 50; const t = act(s, 0, { type: "crisis", way: "levy" });
    expect(t.players[0].goods.gold).toBe(C.crisis.levy.gold); expect(t.sites[c.key].bar).toBe(50 + C.crisis.levy.extraction);
    s.players[0].faith = 50; expect(whyNot(s, 0, { type: "crisis", way: "faithful" })).toMatch(/creed/);
    s.creeds!.push({ name: "the Test", by: 0, site: b, turn: 1, won: [] }); s.sites[b].creed = 0;
    const u = act(s, 0, { type: "crisis", way: "faithful" });
    expect(u.players[0].faith).toBe(20); expect(R.billOf(u, u.sites[b])).toBeCloseTo(F.luxuryBill(40) / 2);
  });
});

it("rivals play whole turns with all of it", () => {
  let s = newGame({ seed: 3, players: (["builder", "raider"] as const).map((personality) => ({ human: false, personality })) });
  for (let i = 0; i < 45; i++) { s = aiTurn(aiTurn(s, 0), 1); s = resolveTurn(s); }
  expect(s.turn).toBe(46);
});
