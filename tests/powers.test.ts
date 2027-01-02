import { expect, it } from "vitest";
import { CONFIG as C } from "../src/config.ts";
import { aiTurn } from "../src/ai/ai.ts";
import { homeScores } from "../src/engine/bigmap.ts";
import { act, newGame, resolveTurn, upgrade, whyNot } from "../src/engine/game.ts";
import * as I from "../src/engine/ideas.ts";
import * as W from "../src/engine/powers.ts";
import * as R from "../src/engine/rules.ts";
import type { GameState, Site } from "../src/engine/types.ts";
import { lookUp } from "../src/ui/glossary.ts";
import { ladder, powersPanel } from "../src/ui/powers.ts";

const P = C.powers, T = ["builder", "raider", "balanced"] as const;
const match = (n: number, seed = 5) => newGame({ seed, players: Array.from({ length: n }, (_, i) => ({ human: i === 0, personality: T[i % 3] })) });
/** Ends turns in which nobody does anything, until this one. */
const until = (s: GameState, turn: number) => { while (s.turn < turn) s = resolveTurn(s); return s; };
const rich = (s: GameState) => { for (const p of s.players) p.goods = { grain: 5000, materials: 5000, gold: 5000 }; return s; };
const cities = (s: GameState, p: number, bar = 30) => { for (const x of R.sitesOf(s, p)) { Object.assign(x, { tier: "city", bar, debt: 0 } satisfies Partial<Site>); delete x.plot; delete x.card; } return s; };

it("a large map gives every seat a fair home, half of them in each power's half", () => {
  for (const n of [4, 6, 8]) for (const seed of [1, 2]) {
    const s = match(n, seed), score = homeScores(s.map);
    expect(Object.keys(s.map.hexes).length).toBe(n === 4 ? 229 : 467);
    expect(s.map.sides!.filter((w) => w === 0).length).toBe(n / 2);
    for (const p of s.players) expect(R.sitesOf(s, p.id).length).toBe(3);
    expect(Math.max(...score) / Math.min(...score)).toBeLessThan(1.35);
    expect(s.powers).toBeDefined();
  }
});
it("small matches have no powers, and old saves of them still open", () => {
  for (const n of [2, 3]) { const s = match(n); expect(s.powers).toBeUndefined(); expect(s.map.wide).toBeUndefined(); expect(upgrade(structuredClone(s))).toBeTruthy(); }
});
it("envoys come every five turns, from each power in turn, and stop at turn 50", () => {
  const came = Array.from({ length: 100 }, (_, t) => W.envoyOn(t + 1)).flatMap((w, t) => (w === null ? [] : [[t + 1, w]]));
  expect(came.map(([t]) => t)).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
  expect(came.map(([, w]) => w)).toEqual([0, 1, 0, 1, 0, 1, 0, 1, 0, 1]);
});
it("everyone pays, only the order counts, and equal bids share the better place", () => {
  let s = rich(until(match(8), 5));
  const gold = s.players.map((p) => p.goods.gold), bids = [100, 60, 60, 40, 30, 20, 15, 5];
  bids.forEach((g, p) => { s = act(s, p, { type: "bid", gold: g }); });
  expect(s.players.map((p, i) => gold[i] - p.goods.gold)).toEqual(bids);
  s = resolveTurn(s);
  const v = s.powers!.visits[0];
  expect(v.rank).toEqual([1, 2, 2, 4, 5, 6, 7, 8]);
  expect(v.change).toEqual([P.rep.top, P.rep.good, P.rep.good, P.rep.good, 0, 0, P.rep.bottom, P.rep.bottom]);
  expect(v.winner).toBe(0);
  expect(s.players.every((p) => p.bid === undefined)).toBe(true);
  expect(W.reputation(s, 1, 0)).toBe(P.rep.start); // pleasing one leaves the other alone
});
it("a bid can be changed or taken back, and nobody wins with less than the smallest", () => {
  let s = rich(until(match(4), 5)); const had = s.players[0].goods.gold;
  s = act(act(s, 0, { type: "bid", gold: 200 }), 0, { type: "bid", gold: 9 });
  expect(s.players[0].goods.gold).toBe(had - 9);
  expect(s.players[0].bid).toBe(9);
  expect(whyNot(s, 0, { type: "bid", gold: 99999 })).toBeTruthy();
  s = resolveTurn(s);
  expect(s.powers!.visits[0].winner).toBeNull();
  expect(whyNot(s, 0, { type: "bid", gold: 10 })).toBeTruthy(); // no envoy on turn 6
});
/** Seat 0 has won the visit on this turn. */
const won = (turn: number, n = 4) => { let s = rich(until(match(n), turn)); s = act(s, 0, { type: "bid", gold: 50 }); return resolveTurn(s); };
it("the winner picks a prize, and gets the first one by waiting too long", () => {
  const s = won(5), trade = act(s, 0, { type: "prize", power: 0, prize: "trade" });
  expect(R.haggling(trade, 0) - R.haggling(s, 0)).toBeCloseTo(P.sell);
  expect(whyNot(s, 1, { type: "prize", power: 0, prize: "trade" })).toBeTruthy();
  expect(until(s, 5 + P.choose + 1).powers!.visits[0].prize).toBe("trade");
  const taught = W.teaches(s, 0, 0)[0], t = act(s, 0, { type: "prize", power: 0, prize: taught });
  expect(I.known(t, 0)).toContain(taught);
  expect(W.teaches(t, 0, 1)).not.toContain(taught);
});
it("hired soldiers come for gold, twice at most, and leave when they are not paid", () => {
  let s = act(won(5), 0, { type: "prize", power: 0, prize: "soldiers" });
  const [a, b, c] = R.sitesOf(s, 0).map((x) => x.key), before = s.players[0].goods.gold;
  s = act(act(s, 0, { type: "hire", power: 0, site: a }), 0, { type: "hire", power: 0, site: b });
  expect(before - s.players[0].goods.gold).toBe(2 * P.hire.gold);
  expect(whyNot(s, 0, { type: "hire", power: 0, site: c })).toMatch(/hired all/);
  expect(R.armiesOf(s, 0).every((x) => R.armyPay(s, x).amount === P.hire.pay)).toBe(true);
  for (const x of R.sitesOf(s, 0)) Object.assign(x, { bar: 0, tier: "community" });
  s.players[0].goods = { grain: 500, materials: 0, gold: 0 };
  expect(R.armiesOf(resolveTurn(s), 0).filter((x) => x.hired !== undefined).length).toBe(0);
});
it("only somebody clearly more disliked is singled out, and the main army stays in its half", () => {
  const s = match(8), west = s.players.filter((p) => s.map.sides![p.id] === 0).map((p) => p.id), east = s.players.filter((p) => s.map.sides![p.id] === 1).map((p) => p.id);
  expect(W.marked(s, 0)).toEqual({ main: null, second: null });
  s.powers!.rep[0][west[0]] = 0; expect(W.marked(s, 0)).toEqual({ main: west[0], second: null });
  s.powers!.rep[0][west[1]] = 0; expect([W.marked(s, 0).main, W.marked(s, 0).second].sort()).toEqual([west[0], west[1]].sort());
  s.powers!.rep[0].fill(100); s.powers!.rep[0][east[0]] = 0;
  expect(W.marked(s, 0)).toEqual({ main: null, second: east[0] });
});
it("both powers land on turn 60 and sail on turn 80; what the West took, it keeps", () => {
  let s = match(4, 9);
  for (const p of s.players) cities(s, p.id);
  s.powers!.rep = [[0, 0, 0, 0], [0, 0, 0, 0]];
  const keep = () => { for (const p of s.players) p.goods = { grain: 9000, materials: 9000, gold: 9000 }; };
  let seen = 0;
  while (s.turn <= P.ends + 1) { keep(); s = resolveTurn(s); if (s.turn < P.lands) expect(s.armies.some((a) => a.power !== undefined)).toBe(false); seen = Math.max(seen, s.armies.filter((a) => a.power !== undefined).length); for (const a of s.armies) expect(Number.isFinite(R.strengthOf(s, a))).toBe(true); }
  expect(seen).toBeGreaterThan(1);
  expect(s.powers!.landed).toBeDefined();
  expect(s.armies.filter((a) => a.power !== undefined).every((a) => a.job!.kind === "garrison")).toBe(true);
  for (const x of Object.values(s.sites)) expect(x.owner).not.toBe(R.ownerOf(1)); // the East never stays
});
it("a power lends once in a crisis, and hates a debtor who doesn't pay by the landing", () => {
  const s = rich(match(4));
  s.powers!.loans[0] = { power: 0, owed: P.loan.owed };
  const paid = act(s, 0, { type: "repay" });
  expect(s.players[0].goods.gold - paid.players[0].goods.gold).toBe(P.loan.owed);
  expect(paid.powers!.loans[0]).toBeNull();
  const late = (owes: boolean) => { const t = until(match(4), P.lands - 1); if (owes) t.powers!.loans[0] = { power: 0, owed: P.loan.owed }; return W.reputation(resolveTurn(t), 0, 0); };
  expect(late(true)).toBeCloseTo(Math.max(0, late(false) + P.loan.rep), 0);
});
it("each half of a large map thinks of its own Ideas", () => {
  const s = match(4), side = (w: number) => s.players.find((p) => s.map.sides![p.id] === w)!.id, [a, b] = [side(0), side(1)], id = I.IDEAS.find((x) => !I.idea(x).people && I.idea(x).power === undefined)!;
  I.bring(s, R.sitesOf(s, a)[0], id);
  expect([I.taken(s, id, a), I.taken(s, id, b)]).toEqual([true, false]);
});
it("rivals play a whole turn of envoys within the rules, and the panel explains every number", () => {
  let s = until(match(4, 3), 5);
  for (const p of s.players) p.goods.gold = 800;
  for (const p of s.players.slice(1)) s = aiTurn(s, p.id);
  expect(s.players.slice(1).some((p) => (p.bid ?? 0) >= P.least)).toBe(true);
  expect(powersPanel(s, 0)).not.toMatch(/undefined|NaN/);
  for (const n of [4, 6, 8]) expect(ladder(n)).toContain("highest");
  for (const k of [...powersPanel(s, 0).matchAll(/data-tip="([^"]+)"/g)].map((m) => m[1]).filter((k) => !k.startsWith("why:"))) { const t = lookUp(s, k); expect(t, k).toBeTruthy(); expect(t!.body, k).not.toMatch(/undefined|NaN/); }
});
