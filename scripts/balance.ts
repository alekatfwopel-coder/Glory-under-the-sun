/**
 * Plays the AI personalities against each other without the interface and prints a report.
 *   npm run balance            200 matches per pairing
 *   npm run balance -- 20      a quick look
 */
import { spawn } from "node:child_process";
import { CONFIG as C } from "../src/config.ts";
import { playRound } from "../src/ai/ai.ts";
import { newGame } from "../src/engine/game.ts";
import type { GameState, Personality } from "../src/engine/types.ts";

const N = Number(process.argv[2] ?? 200);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const f = (x: number, d = 1) => (Number.isNaN(x) ? "-" : x.toFixed(d));
const pc = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(0)}%` : "-");

export function play(seed: number, who: Personality[], truce = false): GameState {
  let s = newGame({ seed, players: who.map((personality) => ({ human: false, personality })) });
  // The first mover rotates so that no seat has an edge.
  while (!s.over) {
    const order = who.map((_, i) => (i + s.turn + seed) % who.length);
    s = playRound(s, order, { truce });
  }
  return s;
}

interface Row {
  games: number; wins: number; culture: number[]; conquest: number[]; small: Record<"songs" | "kin" | "works", number>; built: number; toCommunity: number[]; toCity: number[];
  barCommunity: number[]; barCity: number[]; firstCity: number[]; cities: number[]; cityTurns: number; forced: number; unpaid: number;
  secessions: number; sacks: number; occupied: number; seized: number; eliminated: number; decided: number[]; flow: Record<string, number>;
}
const row = (): Row => ({
  games: 0, wins: 0, culture: [], conquest: [], small: { songs: 0, kin: 0, works: 0 }, built: 0, toCommunity: [], toCity: [], barCommunity: [], barCity: [], firstCity: [], cities: [],
  cityTurns: 0, forced: 0, unpaid: 0, secessions: 0, sacks: 0, occupied: 0, seized: 0, eliminated: 0, decided: [], flow: {},
});
function tally(rows: Record<string, Row>, s: GameState) {
  for (const p of s.players) {
    const r = (rows[p.personality] ??= row()), st = s.stats;
    r.games++; if (s.winner === p.id) { r.wins++; r.decided.push(s.turn); }
    r.culture.push(p.culture); r.conquest.push(p.cultureFromConquest);
    for (const k of ["songs", "kin", "works"] as const) r.small[k] += p.small?.[k] ?? 0;
    r.built += s.events.filter((e) => e.kind === "build" && e.players[0] === p.id).length;
    const adv = st.advances.filter((a) => a.owner === p.id);
    for (const a of adv) { (a.to === "city" ? r.toCity : r.toCommunity).push(a.turn); (a.to === "city" ? r.barCity : r.barCommunity).push(a.bar); }
    const c = adv.filter((a) => a.to === "city");
    if (c.length) r.firstCity.push(c[0].turn);
    r.cities.push(c.length);
    r.cityTurns += st.cityTurns[p.id]; r.forced += st.forcedTurns[p.id]; r.unpaid += st.unpaidTurns[p.id];
    r.secessions += st.secessions.filter((x) => x.owner === p.id).length;
    for (const q of st.conquests) if (q.owner === p.id) { r.flow[q.kind] = (r.flow[q.kind] ?? 0) + 1; r[q.kind === "sack" ? "sacks" : q.kind === "occupy" ? "occupied" : "seized"] += q.kind === "raid" ? 0 : 1; }
    for (const [k, v] of Object.entries(st.flow![p.id])) r.flow[k] = (r.flow[k] ?? 0) + v;
    if (!p.alive) r.eliminated++;
  }
}
function report(title: string, rows: Record<string, Row>) {
  console.log(`\n## ${title}\n`);
  console.log("| | Win rate | Culture | of it, conquest | of it, buildings and gifts / Communities / songs | Buildings finished | Settlement to Community: turn, Extraction | Community to City: turn, Unity | First City (turn) | Cities founded | City-turns forced to defund | City-turns unpaid | Secessions / game | Sacks / game | Cities occupied / game | Lesser sites seized / game | Wiped out |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const [k, r] of Object.entries(rows)) {
    const g = (x: number) => f(x / r.games, 2);
    console.log(`| ${k} | ${pc(r.wins, r.games)} | ${f(mean(r.culture), 0)} | ${f(mean(r.conquest), 0)} | ${f(r.small.works / r.games, 0)} / ${f(r.small.kin / r.games, 0)} / ${f(r.small.songs / r.games, 0)} | ${f(r.built / r.games)} | ${f(mean(r.toCommunity), 0)}, ${f(mean(r.barCommunity), 0)}% | ${f(mean(r.toCity), 0)}, ${f(mean(r.barCity), 0)}% | ${f(mean(r.firstCity), 0)} | ${f(mean(r.cities))} | ${pc(r.forced, r.cityTurns)} | ${pc(r.unpaid, r.cityTurns)} | ${g(r.secessions)} | ${g(r.sacks)} | ${g(r.occupied)} | ${g(r.seized)} | ${pc(r.eliminated, r.games)} |`);
  }
  console.log("\n| | Raids / game | Settlements and Communities taken | Cities taken | Cities sacked | Cities that opened their gates |\n|---|---|---|---|---|---|");
  for (const [k, r] of Object.entries(rows)) console.log(`| ${k} | ${["raid", "seize", "occupy", "sack", "yield"].map((w) => f((r.flow[w] ?? 0) / r.games, 2)).join(" | ")} |`);
  console.log("\n| | Gold from oases | Gold from sales | Gold spent buying | Gold paid to Cities | Gold for each Culture made | Grain grown | Grain eaten | Grain spoiled | Hungry site-turns |\n|---|---|---|---|---|---|---|---|---|---|");
  for (const [k, r] of Object.entries(rows)) {
    const g = (x: string) => f(r.flow[x] / r.games, 0), made = r.culture.reduce((a, b) => a + b, 0) - r.conquest.reduce((a, b) => a + b, 0);
    console.log(`| ${k} | ${g("gold")} | ${g("sold")} | ${g("spent")} | ${g("bills")} | ${f(r.flow.bills / made)} | ${g("grown")} | ${pc(r.flow.eaten, r.flow.grown)} | ${pc(r.flow.spoiled, r.flow.grown)} | ${g("hungry")} |`);
  }
}
const pair = (a: Personality, b: Personality, truce = false) => {
  const rows: Record<string, Row> = {};
  for (let i = 0; i < N; i++) tally(rows, play(1000 + i, i % 2 ? [a, b] : [b, a], truce));
  report(`${a} v ${b}${truce ? " (truce: neither may attack)" : ""}`, rows);
};

const sections: (() => void)[] = [
  () => pair("raider", "builder"),
  () => pair("balanced", "raider"),
  () => pair("builder", "balanced"),
  () => pair("builder", "balanced", true),
  () => {
    const rows: Record<string, Row> = {}, seats: Personality[] = ["builder", "raider", "balanced"];
    for (let i = 0; i < N; i++) tally(rows, play(5000 + i, seats.map((_, j) => seats[(i + j) % 3])));
    report("All three together", rows);
  },
];
if (process.argv[3]) sections[Number(process.argv[3])]();
else {
  // One process per section, printed in order.
  console.log(`# Balance report\n\n${N} matches per pairing, ${C.match.turns} turns each.`);
  const parts = sections.map((_, i) => new Promise<string>((done, fail) => {
    const p = spawn(process.execPath, [process.argv[1], String(N), String(i)], { stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.on("close", (code) => (code ? fail(new Error(`section ${i} failed`)) : done(out)));
  }));
  for (const part of parts) process.stdout.write(await part);
}
