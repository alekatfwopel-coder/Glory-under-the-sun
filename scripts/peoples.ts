/**
 * Each people against tribes with no gift, with the same temperament on both sides, seats swapped.
 *   npm run peoples              16 matches for each people and temperament
 *   npm run peoples -- 40        more
 *   npm run peoples -- 24 kuhrazi
 */
import { CONFIG as C } from "../src/config.ts";
import { playRound } from "../src/ai/ai.ts";
import { ownWork } from "../src/engine/build.ts";
import { newGame } from "../src/engine/game.ts";
import type { PeopleId, Personality } from "../src/engine/types.ts";

const n = Number(process.argv[2] ?? 16), only = process.argv[3]?.split(",");
for (const people of (Object.keys(C.peoples) as PeopleId[]).filter((p) => !only || only.includes(p))) for (const personality of ["builder", "raider", "balanced"] as Personality[]) {
  let wins = 0, mine = 0, theirs = 0, first = 0, cities = 0, built = 0, out = 0, lost = 0, kin = 0, raised = 0;
  for (let i = 0; i < n; i++) {
    const me = i % 2, seed = 3000 + (i >> 1);
    let s = newGame({ seed, players: [0, 1].map((j) => ({ human: false, personality, ...(j === me ? { people } : {}) })) });
    while (!s.over) s = playRound(s, [0, 1].map((j) => (j + s.turn + seed) % 2), {});
    const at = s.stats.advances.filter((a) => a.owner === me && a.to === "city");
    if (s.winner === me) wins++;
    if (!s.players[me].alive) out++;
    mine += s.players[me].culture; theirs += s.players[1 - me].culture; kin += s.players[me].small?.kin ?? 0;
    first += at[0]?.turn ?? C.match.turns; cities += at.length;
    built += Object.values(s.sites).filter((x) => x.owner === me && x.buildings.includes(ownWork(people))).length;
    lost += s.stats.secessions.filter((x) => x.owner === me).length; raised += s.armies.filter((a) => a.owner === me).length;
  }
  const f = (v: number, d = 0) => (v / n).toFixed(d);
  console.log(`${people} ${personality}: won ${((100 * wins) / n).toFixed(0)}%, Culture ${f(mine)} v ${f(theirs)} (festivals ${f(kin)}), first City turn ${f(first)}, Cities ${f(cities, 1)}, own building ${f(built, 1)}, armies ${f(raised, 1)}, Cities lost ${f(lost, 1)}, wiped out ${out}`);
}
