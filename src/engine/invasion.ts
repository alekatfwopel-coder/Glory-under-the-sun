import { CONFIG as C } from "../config.ts";
import * as F from "./formulas.ts";
import { distance, neighbours, parse } from "./hex.ts";
import { next } from "./rng.ts";
import * as R from "./rules.ts";
import { grudges, inHalf, marked, musterOf, POWER_NAME, POWERS } from "./powers.ts";
import type { Army, EventKind, GameState, Good, HexKey, Power, Site } from "./types.ts";

/** What the two powers do once they land. The engine passes in the few things it shares with ordinary battles. */
export interface Hooks {
  say(s: GameState, kind: EventKind, players: number[], text: string, hex?: HexKey): void;
  beaten(s: GameState, a: Army, site?: HexKey): void;
  rehome(s: GameState): void;
}
const P = C.powers, NAMES = { main: ["Iron Host", "Great Horde"], second: ["Second Host", "Second Horde"], band: ["Free Company", "Raiding Band"], garrison: ["Castle Guard", "Horde Guard"] } as const;
const side = (w: Power) => (w ? P.east : P.west), everyone = (s: GameState) => s.players.map((q) => q.id), one = (x: number) => (Math.round(x * 10) / 10).toLocaleString("en-US");
const open = (s: GameState, k: HexKey) => !!s.map.hexes[k] && s.map.hexes[k].terrain !== "mountain";

function muster(s: GameState, w: Power, kind: "main" | "second" | "band" | "garrison", target: number, strength: number, hex: HexKey, most = 0): Army {
  const unity = 80, used = new Set(s.armies.map((a) => a.name)), base = NAMES[kind][w];
  let name: string = base;
  for (let i = 2; used.has(name); i++) name = `${["", "", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth"][i] ?? i} ${base}`.replace("Second Second", "Other Second");
  const a: Army = { id: s.nextArmyId++, name, owner: R.ownerOf(w), home: hex, hex, health: 1, unity, moves: 0, power: w, force: strength / (C.army.baseStrength * F.armyMultiplier(unity)), job: { kind, target, took: 0, most } };
  s.armies.push(a);
  return a;
}
/** A free hex on a power's own edge, as near as can be to where it means to go. */
function shore(s: GameState, w: Power, to: HexKey): HexKey {
  const x = (k: HexKey) => parse(k)[0] + parse(k)[1] / 2, half = s.map.wide!.w;
  return Object.keys(s.map.hexes).filter((k) => open(s, k) && !s.sites[k] && !R.armyAt(s, k) && (w ? half - x(k) : x(k) + half) < 1.5).sort((a, b) => distance(a, to) - distance(b, to) || (a < b ? -1 : 1))[0];
}
const seat = (s: GameState, p: number, w: Power) => R.sitesOf(s, p).sort((a, b) => ["settlement", "community", "city"].indexOf(b.tier) - ["settlement", "community", "city"].indexOf(a.tier) || distance(a.key, shore(s, w, a.key)) - distance(b.key, shore(s, w, b.key)))[0];

/** Both powers come ashore, each with a plan made from what it thinks of everybody that day. */
export function land(s: GameState, on: Hooks) {
  const plans = POWERS.map((w) => ({ w, ...marked(s, w), list: grudges(s, w).map((g) => g.player), by: Math.max(P.floor, musterOf(s, w)) }));
  s.powers!.landed = [0, 1].map((w) => ({ main: plans[w].main, second: plans[w].second, list: plans[w].list })) as [never, never];
  for (const { w, main, second, by } of plans) {
    const S = side(w), name = POWER_NAME[w], people = (p: number) => `the ${s.players[p].name}`, cap = (t: string) => t[0].toUpperCase() + t.slice(1);
    if (main !== null) muster(s, w, "main", main, by * S.main, shore(s, w, seat(s, main, w).key), S.takes[0]);
    if (second !== null) muster(s, w, "second", second, by * S.second, shore(s, w, seat(s, second, w).key), S.takes[1]);
    const bands = s.players.filter((q) => q.alive && inHalf(s, w, q.id) && q.id !== main && q.id !== second);
    if (main === null || second === null) for (const q of main === null ? bands : bands.slice(0, 2)) muster(s, w, "band", q.id, by * S.band, shore(s, w, seat(s, q.id, w).key));
    const who = [main, second].filter((p): p is number => p !== null).map(people);
    on.say(s, "power", everyone(s), who.length ? `${cap(name)} has landed, and it has come for ${who.join(" and ")}.` : `${cap(name)} has landed. It hates nobody above the rest, so its soldiers go raiding wherever they please.`);
  }
}

/** Hexes still to go from everywhere to a goal. Other armies are in the way unless `through` is set. */
function road(s: GameState, a: Army, goal: HexKey, through: boolean): Map<HexKey, number> {
  const far = new Map<HexKey, number>([[goal, 0]]), full = new Set(s.armies.filter((b) => b !== a).map((b) => b.hex));
  let edge = [goal];
  while (edge.length && !far.has(a.hex)) {
    const more: HexKey[] = [];
    for (const k of edge) for (const n of neighbours(k)) if (open(s, n) && !far.has(n) && (n === a.hex || (!s.sites[n] && (through || !full.has(n))))) { far.set(n, far.get(k)! + 1); more.push(n); }
    edge = more;
  }
  return far;
}
/** Walks towards a goal and stops beside it. Returns an army that blocks the way, if one does. */
function march(s: GameState, a: Army, goal: HexKey): Army | undefined {
  let far = road(s, a, goal, false);
  if (!far.has(a.hex)) far = road(s, a, goal, true);
  while (a.moves > 0 && distance(a.hex, goal) > 1) {
    const to = neighbours(a.hex).filter((k) => far.has(k) && far.get(k)! < (far.get(a.hex) ?? Infinity)).sort((x, y) => far.get(x)! - far.get(y)!)[0];
    if (!to) return;
    const there = R.armyAt(s, to);
    if (there) return there.owner >= 0 && there.hired !== a.power ? there : undefined;
    a.hex = to; a.moves--;
  }
}
/** The place as an invader meets it: hired soldiers stand aside for their own people. */
const facing = (s: GameState, w: Power): GameState => ({ ...s, armies: s.armies.filter((b) => b.hired !== w) });
const odds = (s: GameState, a: Army, k: HexKey, raid = false) => { const f = facing(s, a.power!); return R.winChance(R.fightStrength(f, a, k, true), R.defenceAt(f, k, raid)); };

/** One attack by an invader, on a place or on an army in the open. */
function strike(s: GameState, a: Army, k: HexKey, how: "take" | "sack" | "raid", on: Hooks): boolean {
  const w = a.power!, f = facing(s, w), site = s.sites[k] as Site | undefined, foe = R.armyAt(f, k), guard = R.defenders(f, k), victim = site?.owner ?? foe!.owner, them = POWER_NAME[w];
  const roll = () => 1 - C.combat.luck + 2 * C.combat.luck * next(s), atk = R.fightStrength(f, a, k, true) * roll(), def = R.defenceAt(f, k, how === "raid") * roll(), toll = R.toll(s, site);
  a.moves = 0; a.siege = null; if (a.job) a.job.camped = 0;
  const where = site?.name ?? "the open desert", folk = victim >= 0 ? `the ${s.players[victim].name}` : "its people";
  if (atk <= def) {
    a.health *= 1 - Math.min(0.9, C.war.beatenLoss * toll * Math.min(1.5, def / atk));
    for (const b of guard) b.health *= 1 - R.battleLoss(atk, def);
    on.say(s, "power", [victim], `The ${a.name} of ${them} broke against ${folk} ${site ? "at" : "in"} ${where}.`, k);
    return false;
  }
  a.health *= 1 - R.battleLoss(def, atk, toll);
  for (const b of guard) if (b === foe && how !== "raid") on.beaten(s, b, site ? k : undefined); else b.health *= 0.8;
  if (!site) { on.say(s, "power", [victim], `The ${a.name} of ${them} beat the ${foe!.name} in the open.`, k); return true; }
  if (how === "raid") {
    const l = R.loot(s, site);
    if (victim >= 0) s.players[victim].goods[l.good] -= l.amount;
    (a.bag ??= {})[l.good] = (a.bag[l.good] ?? 0) + l.amount;
    site.bar = Math.max(0, site.bar - (site.tier === "city" ? C.war.raidLuxury : C.war.raidBar)); site.raided = C.war.raidRest;
    on.say(s, "power", [victim], `The ${a.name} of ${them} raided ${site.name} and carried off ${one(l.amount)} ${l.good}.`, k);
    return true;
  }
  a.job!.took++;
  for (const b of R.besiegers(s, k)) b.siege = null;
  delete site.card; delete site.plot; delete site.relief; delete site.loan; delete site.temple; delete site.held; site.terms = null;
  Object.assign(site, { works: [], idle: false, defunded: false, cooldown: 0, lastPay: null, trouble: 0 });
  if (how === "sack") {
    delete site.knows; delete site.hears;
    const gold = R.loot(s, site); if (victim >= 0) s.players[victim].goods.gold -= gold.amount;
    (a.bag ??= {}).gold = (a.bag.gold ?? 0) + gold.amount;
    Object.assign(site, { bar: site.bar * (1 - C.conquest.sackLuxuryLoss), wreck: C.conquest.repairTurns, buildings: [] });
    on.say(s, "power", everyone(s), `${them[0].toUpperCase() + them.slice(1)} sacked ${site.name}, and rode on with ${one(gold.amount)} gold.`, k);
    return true;
  }
  Object.assign(site, { owner: R.ownerOf(w), secededFrom: victim >= 0 ? victim : null, bar: site.bar * (1 - C.conquest.occupyLuxuryLoss) });
  for (const b of s.armies.filter((b) => b.hex === k)) on.beaten(s, b, k);
  s.armies = s.armies.filter((b) => b.hex !== k);
  muster(s, w, "garrison", victim, Math.max(P.floor, musterOf(s, w)) * side(w).garrison, k);
  on.say(s, "power", everyone(s), `${them[0].toUpperCase() + them.slice(1)} took ${site.name} from ${folk}, and left a garrison in it.`, k);
  on.rehome(s);
  return true;
}

/** Everything the invaders do in one turn. */
export function campaign(s: GameState, on: Hooks) {
  for (const { id } of s.armies.filter((a) => a.power !== undefined)) {
    const a = s.armies.find((b) => b.id === id);
    if (!a || a.job!.kind === "garrison") continue;
    const w = a.power!, S = side(w), job = a.job!, mine = job.kind === "band" ? null : job.target;
    if (a.health < 0.25) { s.armies = s.armies.filter((b) => b !== a); on.say(s, "power", [job.target], `What was left of the ${a.name} went home.`, a.hex); continue; }
    a.moves = R.movesOf(s, a);
    // An army that has come close is dealt with first, if that looks easy.
    const bold = s.armies.filter((b) => b.owner >= 0 && b.hired !== w && !s.sites[b.hex] && distance(b.hex, a.hex) === 1).map((b) => ({ b, c: odds(s, a, b.hex) })).filter((o) => o.c >= 0.75).sort((x, y) => y.c - x.c)[0];
    if (bold && !a.siege) { strike(s, a, bold.b.hex, "take", on); continue; }
    if (mine !== null && s.players[mine].alive && job.took < job.most) {
      const cities = R.sitesOf(s, mine).filter((x) => x.tier === "city" && !x.wreck);
      // The main army stops at the middle of the land. Only the second goes farther.
      const fit = cities.filter((x) => job.kind === "second" || (w ? 1 : -1) * (parse(x.key)[0] + parse(x.key)[1] / 2) > -2).map((x) => ({ x, v: (0.15 + odds(s, a, x.key)) * (20 + x.bar) / (4 + distance(x.key, a.hex)) })).sort((p, q) => q.v - p.v);
      const aim = a.siege && s.sites[a.siege]?.owner === mine ? s.sites[a.siege] : fit[0]?.x;
      if (aim) {
        const block = march(s, a, aim.key);
        if (block) { strike(s, a, block.hex, "take", on); continue; }
        if (distance(a.hex, aim.key) > 1) continue;
        const c = odds(s, a, aim.key);
        if ((c >= S.storms && (job.camped ?? 0) >= S.waits) || (job.camped ?? 0) >= Math.max(1, S.camps)) { strike(s, a, aim.key, w ? "sack" : "take", on); continue; }
        if (S.camps) { if (!a.siege) on.say(s, "power", [mine], `The ${a.name} of ${POWER_NAME[w]} laid siege to ${aim.name}.`, aim.key); a.siege = aim.key; job.camped = (job.camped ?? 0) + 1; aim.besieged = true; continue; }
        job.camped = (job.camped ?? 0) + 1; // the East waits a turn for a better chance, and robs the countryside meanwhile
      }
    }
    // Raiding: goods from whatever lies open, never a City.
    const prey = R.sitesOf(s, job.target).filter((x) => x.tier !== "city" && !x.raided && !x.wreck).map((x) => ({ x, v: odds(s, a, x.key, true) / (2 + distance(x.key, a.hex)) })).sort((p, q) => q.v - p.v)[0]?.x;
    if (!prey) continue;
    const block = march(s, a, prey.key);
    if (block && odds(s, a, block.hex) > 0.4) strike(s, a, block.hex, "take", on); else if (distance(a.hex, prey.key) === 1 && odds(s, a, prey.key, true) >= 0.5) strike(s, a, prey.key, "raid", on);
  }
}
/** The invaders go home. Garrisons stay until somebody drives them out. */
export function depart(s: GameState, on: Hooks) {
  s.armies = s.armies.filter((a) => a.power === undefined || a.job!.kind === "garrison");
  const kept = Object.values(s.sites).filter((x) => R.powerOf(x.owner) !== null);
  on.say(s, "power", everyone(s), `The ships and the horses are gone.${kept.length ? ` Foreign garrisons still hold ${kept.map((x) => x.name).join(", ").replace(/, ([^,]*)$/, " and $1")}.` : ""}`);
}
/** What was found in a beaten invader's baggage. */
export const baggage = (a: Army): [Good, number][] => Object.entries(a.bag ?? {}).filter(([, n]) => n! > 0) as [Good, number][];
