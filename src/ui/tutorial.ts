import { BUILDINGS } from "../buildings.ts";
import { CONFIG as C } from "../config.ts";
import * as F from "../engine/formulas.ts";
import { compare } from "../engine/forecast.ts";
import { newGame } from "../engine/game.ts";
import { distance, neighbours } from "../engine/hex.ts";
import * as R from "../engine/rules.ts";
import type { Action, GameState, HexKey, Site } from "../engine/types.ts";
import { good } from "./art.ts";
import { warnings } from "./panels.ts";
import { n1, nt as n0, pct, turns } from "./text.ts";
import { traitName } from "./land.ts";
import { ideaName } from "./ideas.ts";
import { num } from "./working.ts";

/**
 * The tutorial runs on the real engine and the real screens. Each lesson sets up its own position,
 * then walks through steps. A step with `done` waits for the player to do the thing; the rest have a Next button.
 */
export type View = "map" | "ledger" | "ideas" | "faith" | "crisis" | "powers";
export interface Ctx {
  g: GameState; sel: HexKey | null; army: number | null; view: View; dialog: boolean;
  /** A tooltip is open. */
  tip: boolean;
  /** The match as it was when this step began. */
  was: GameState;
}
export interface Step {
  title: string;
  say: (c: Ctx) => string;
  /** CSS selector for what to look at or click next. */
  at?: (c: Ctx) => string | null;
  done?: (c: Ctx) => boolean;
  /** What to do, in one line. Shown with steps that wait. */
  cue?: string | ((c: Ctx) => string);
  /** Actions this step allows. Looking around is always allowed. */
  allow?: (a: Action, c: Ctx) => boolean;
  endTurn?: boolean;
  /** Skips ahead to a new position when the step begins. */
  enter?: (g: GameState) => GameState;
}
export interface Lesson { id: string; name: string; about: string; setup: () => GameState; steps: Step[] }

const ME = 0, FOE = 1;
/** Named places on the tutorial's map (seed 4242). tests/tutorial.test.ts checks them. */
export const AT = { mine: "4,1", mine2: "3,2", canal: "3,-3", canal2: "3,-2", canal3: "4,-2", oasis: "5,-1", oasis2: "5,-2", oasis3: "6,-2", flood: "1,-2", farOasis: "1,-1", farOasis2: "1,0" };

// ---------- setting up positions ----------
/** Plain land, so the lessons can teach one thing at a time. The lesson on land puts a trait back. */
const base = () => {
  const g = newGame({ seed: 4242, players: [{ human: true, personality: "balanced" }, { human: false, personality: "builder" }], plain: true });
  for (const h of Object.values(g.map.hexes)) { if (h.spot?.poor) delete h.spot; else if (h.spot) delete h.spot.traits; }
  // Thoughts wait for the lesson that explains them.
  for (const x of Object.values(g.sites)) { delete x.traits; x.thought = true; }
  return g;
};
function change(g: GameState, f: (g: GameState) => void): GameState {
  const c = { ...structuredClone({ ...g, map: null }), map: g.map } as unknown as GameState;
  f(c);
  return c;
}
function put(g: GameState, key: HexKey, name: string, o: Partial<Site>) {
  g.sites[key] = {
    key, name, type: g.map.hexes[key].spot!.type, tier: "settlement", owner: ME, bar: 0, debt: 0, trouble: 0, unpaid: false,
    buildings: [], defunded: false, cooldown: 0, lastPay: null, wreck: 0, secededFrom: null, thought: true, ...o,
  };
}
const goods = (g: GameState, grain: number, materials: number, gold: number) => { g.players[ME].goods = { grain, materials, gold }; };
/** Clears both sides' starting sites, leaving the rival one far corner to live in. */
function clear(g: GameState) {
  for (const k of Object.keys(g.sites)) if (k !== g.map.starts[FOE][0]) delete g.sites[k];
}
const army = (g: GameState, home: HexKey, hex: HexKey, unity: number, name: string) =>
  g.armies.push({ id: g.nextArmyId++, name, owner: g.sites[home].owner, home, hex, health: 1, unity, moves: C.army.moves });

/** A free hex beside the far City to camp on, and another beside that one. */
const empty = (g: GameState, k: HexKey) => !!g.map.hexes[k] && g.map.hexes[k].terrain !== "mountain" && !g.sites[k] && !R.armyAt(g, k);
const stand = (g: GameState) => ["2,-1", "2,0", "1,1", "0,1"].find((k) => empty(g, k))!;
const beside = (g: GameState) => { const at = stand(g); return neighbours(at).find((k) => empty(g, k) && distance(k, AT.farOasis2) > 1)!; };

// ---------- pointing at things ----------
const hex = (k: HexKey) => `.hits [data-hex="${k}"]`;
const actBtn = (type: Action["type"], extra = "") => `aside [data-do="act"][data-arg*='"type":"${type}"']${extra}:not(:disabled)`;
/** The site on the map until it is selected, then something in its panel. */
const inSite = (k: HexKey, sel: string) => (c: Ctx) => (c.sel === k && c.view === "map" && c.army === null ? sel : hex(k));
const END = (c: Ctx) => (c.dialog ? 'dialog [data-do="endNow"]' : '.top [data-do="end"]');
const picked = (k: HexKey) => (c: Ctx) => c.sel === k && c.view === "map" && c.army === null;
const name = (c: Ctx, k: HexKey) => `<b>${c.g.sites[k].name}</b>`;
const myArmy = (c: Ctx) => c.g.armies.find((a) => a.owner === ME);

/** Strength of the army lesson's army on its first turn. */
const setOut = () => { const g = LESSONS.find((l) => l.id === "army")!.setup(); return n0(R.strengthOf(g, g.armies[0])); };

/** Turns for a fresh Community to clear a debt and to reach its first army. */
export function recovery(debt: number): { clear: number; army: number } {
  let x = { tier: "community", type: "mine", bar: 0, debt, buildings: [], trouble: 0 } as unknown as Site, clear = 0, first = 0;
  for (let t = 1; (!clear || !first) && t < 99; t++) {
    x = F.stepBars(x, { seep: 0, flood: 0 });
    if (!clear && x.debt <= 0) clear = t;
    if (!first && x.bar >= C.unity.armyUnlock) first = t;
  }
  return { clear, army: first };
}

export const LESSONS: Lesson[] = [
  {
    id: "settlement", name: "Work the land", about: "Settlements, goods, founding and building",
    setup: () => change(base(), (g) => { goods(g, 60, 120, 60); g.sites[AT.mine].offer = ["deepgalleries", "timbered", "smelting", "workerswell"]; }),
    steps: [
      { title: "What you are here to do", say: () => `<p>Have the most <b>Culture</b> after ${C.match.turns} turns. Only Cities make Culture.</p><p>You can't found a City. You found a <b>Settlement</b>, turn it into a <b>Community</b>, then turn that into a <b>City</b>. The whole game is choosing when.</p>` },
      { title: "Look at a Settlement", say: () => "<p>You start with three: a mine, a canal and an oasis. Teal land is yours.</p>", at: () => hex(AT.mine), done: picked(AT.mine), cue: "Select the mine on the map." },
      { title: "The bar is everything", at: inSite(AT.mine, "aside .bar"), say: (c) => `<p>This bar is <b>Extraction</b>. ${name(c, AT.mine)} is at ${n0(c.g.sites[AT.mine].bar)}%. The ring on the map shows the same thing.</p><p>Output rises faster and faster with it: ${num(n1(F.extractionOutput(0)), `calc:first:${AT.mine}:0:clean`)} a turn at 0, ${num(n1(F.extractionOutput(50)), `calc:first:${AT.mine}:50:clean`)} at 50, ${num(n1(F.extractionOutput(100)), `calc:first:${AT.mine}:100:clean`)} at 100. So waiting is always tempting.</p>` },
      { title: "Everything explains itself", at: inSite(AT.mine, 'aside .bar [data-tip="term:extraction"]'), say: () => "<p>Any underlined word or number has a tooltip: what it means, or how it was worked out.</p>", done: (c) => c.tip, cue: "Point at the word Extraction above the bar, or click it." },
      { title: "Tooltips inside tooltips", say: () => "<p>Words inside a tooltip have tooltips of their own, as deep as you like. Move the pointer into one to follow them. Click a word to keep its tooltip open, and click elsewhere to close it.</p><p>Names are links. Click any site, army or people, here or anywhere else, and the map takes you there.</p>" },
      { title: "Your stores", at: () => ".top .stats", say: () => `<p>Goods are shared across your whole empire. Below each store is what next turn adds and takes away.</p><ul><li>${good("grain")} <b>Grain</b> feeds your Communities, Cities and armies.</li><li>${good("materials")} <b>Materials</b> found sites, build, repair and keep buildings up.</li><li>${good("gold")} <b>Gold</b> pays for Cities and their armies.</li></ul>` },
      { title: "Let a turn pass", at: END, endTurn: true, say: () => "<p>Every site produces, every bill is paid and every bar moves when you end the turn.</p>", done: (c) => c.g.turn > c.was.turn, cue: "End the turn." },
      { title: "It grew by itself", at: inSite(AT.mine, "aside .facts"), say: (c) => `<p>Extraction went up by ${C.extraction.growth} without you doing anything. It always will. You can't hold a site still, only choose when to move it on.</p><p>The first line below the bar always tells you what the site is doing right now.</p>` },
      {
        title: "Found a new site", say: (c) => `<p>Dashed circles are places nobody has claimed. You can settle any within ${C.founding.range} hexes of a site you own.</p><p>It costs <b>${R.foundingCost(c.was, ME)} materials</b> now, and ${C.founding.costPerOwnedSite} more for every site you own after that.</p>`,
        at: inSite(AT.mine2, actBtn("found")), allow: (a) => a.type === "found" && a.site === AT.mine2, done: (c) => !!c.g.sites[AT.mine2], cue: "Select the unclaimed mine beside yours, then found a Settlement.",
      },
      {
        title: "Put up a building", say: () => `<p>Slots open as the bar rises: the first at ${C.slots.unlockAt.settlement[0]}, the second at ${C.slots.unlockAt.settlement[1]}. Your old mine has one open. Each place knows only a few buildings, so no two grow up alike.</p><p>A building is paid for a little each turn and works once it is finished. <b>Deep Galleries</b> speed Extraction up. <b>Timbered Shafts</b> slow it down, which buys time. A <b>Smelting Row</b> adds gold.</p><p>When the site advances its buildings go, but each leaves a <b>gift</b> or a <b>scar</b> that stays for life.</p>`,
        at: inSite(AT.mine, actBtn("build")), allow: (a) => a.type === "build" && a.site === AT.mine, done: (c) => !!c.g.sites[AT.mine].works?.length, cue: "Select the first mine and start any building.",
      },
      { title: "Open the ledger", at: () => '.top [data-do="ledger"]', say: () => "<p>The ledger lists every source and cost behind those small numbers. What it says will happen is exactly what happens.</p>", done: (c) => c.view === "ledger", cue: "Tap any store at the top." },
      {
        title: "Go to market", say: () => `<p>You can sell grain and materials here, normally at <b>${C.trade.surplusPerGold} for 1 gold</b>. Every people shares this one market. The more anyone sells, the lower the price falls, and it takes a few turns to recover.</p><p>So a little at a time pays better than one great sale. You can buy too, at ${C.trade.buyMarkup} times the price. Gold really comes from oases.</p>`,
        at: (c) => (c.view === "ledger" ? actBtn("sell", '[data-arg*="grain"]') : '.top [data-do="ledger"]'), allow: (a) => a.type === "sell" && a.good === "grain", done: (c) => c.g.players[ME].goods.grain < c.was.players[ME].goods.grain, cue: "Sell some grain.",
      },
      { title: "That's a Settlement", say: () => "<p>Settlements are your income. Found them early, because each one makes the next dearer.</p><p>But they never make Culture. Next: when to let one go.</p>" },
    ],
  },
  {
    id: "advance", name: "When to advance", about: "The forecast, inherited debt and your first army",
    setup: () => change(base(), (g) => { goods(g, 90, 60, 60); g.turn = 11; Object.assign(g.sites[AT.mine], { bar: 60, buildings: ["timbered"] }); g.sites[AT.canal].bar = 30; g.sites[AT.oasis].bar = 45; }),
    steps: [
      { title: "A mine with a choice", say: () => "<p>It is turn 11 and your mine is at 60% Extraction. It could become a Community today.</p>", at: () => hex(AT.mine), done: picked(AT.mine), cue: "Select the mine." },
      { title: "Now, or in five turns", at: inSite(AT.mine, "aside .decide table"), say: () => `<p>Every site you own shows this table. The left column is advancing now, the right is waiting ${C.forecast.wait} turns. Yellow numbers mark the better side of each row.</p><p>Notice they don't agree. Waiting makes more goods. Going now gets you an army and a City sooner.</p>` },
      {
        title: "What waiting buys", at: inSite(AT.mine, "aside .decide > p"), say: (c) => {
          const { now, wait } = compare(c.g, AT.mine)!;
          return `<p>Here, waiting earns ${num(n0(wait.output - now.output), `calc:gap:${AT.mine}:goods`)} more materials over ${C.forecast.outputWindow} turns, and puts off your first army by ${num(turns(wait.firstArmy! - now.firstArmy!), `calc:gap:${AT.mine}:army`)}.</p><p>Neither is right in general. If you're desperate for materials, wait. If a rival is arming next door, go.</p>`;
        },
      },
      {
        title: "What it will remember", at: inSite(AT.mine, "aside .memory"), say: (c) => `<p>This mine has Timbered Shafts. They go when it advances, but they leave the gift <b>Miners’ Brotherhood</b>, and its strength depends on the bar: ${pct(c.g.sites[AT.mine].bar / 100)} now, more if you wait.</p><p>So a gift is a reason to stay and a scar is a reason to hurry. Below it is what the Community could build. You always see that before you choose.</p>`,
      },
      { title: "Take the step", at: inSite(AT.mine, actBtn("advance")), say: () => `<p>A site may advance from ${C.advance.minimumBar}% up. There is <b>no way back</b>: a Community makes a flat ${C.unity.communityOutput} of its good, whatever it made before.</p>`, allow: (a) => a.type === "advance" && a.site === AT.mine, done: (c) => c.g.sites[AT.mine].tier === "community", cue: "Advance it to a Community." },
      {
        title: "The debt", at: inSite(AT.mine, "aside .bar"), say: (c) => `<p>A Community's own bar is <b>Unity</b>, and it starts at zero. The ${n0(c.g.sites[AT.mine].debt)} Extraction you built up didn't vanish. The pits, the slag and the bad water are still there, and it is hard to build a life around a place like that.</p><p>That is the <b>debt</b>, the hatched bar. Each point slows Unity by 1%.</p>`,
      },
      {
        title: "The land heals", at: inSite(AT.mine, "aside .bar"), say: () => "<p>The debt drains by itself. Badly spoiled land heals slowly at first, then faster as the worst of it clears.</p><p>As it does, people settle, families put down roots, and Unity starts to grow.</p>",
      },
      {
        title: "More mouths", at: inSite(AT.mine, "aside .facts"), say: () => `<p>A Community is a people, and people eat: ${num(`${C.food.community} grain`, `calc:meal:${AT.mine}`)} a turn. If grain runs out, its Unity stops growing.</p><p>So every site you advance needs farms behind it. But don't hoard. Above ${C.food.storeLimit} in store, grain starts to spoil.</p>`,
      },
      {
        title: "Greed costs time", at: inSite(AT.mine, "aside .bar"), say: () => {
          const a = recovery(50), b = recovery(100);
          return `<p>Inherit 50 and the first army comes after <b>${turns(a.army)}</b>. Inherit 100 and it takes <b>${turns(b.army)}</b>, with the debt lasting ${b.clear} turns instead of ${a.clear}.</p><p>That is the price of milking a Settlement to the end.</p>`;
        },
      },
      {
        title: "Wait for Unity", at: END, endTurn: true, say: (c) => `<p>A Community can raise an army at <b>${C.unity.armyUnlock}% Unity</b>. Watch the hatched ring on the map shrink and the red one start to grow.</p><p>Unity <b>${n1(c.g.sites[AT.mine].bar)}%</b>, debt <b>${n0(c.g.sites[AT.mine].debt)}</b>.</p>`,
        done: (c) => c.g.sites[AT.mine].bar >= C.unity.armyUnlock, cue: "End turns until Unity reaches the mark.",
      },
      {
        title: "Raise the army", at: inSite(AT.mine, actBtn("raise")), say: () => `<p>It costs ${C.army.raiseCost} grain, then eats ${C.army.grainUpkeep} grain a turn. Each Community supports one.</p>`, allow: (a) => a.type === "raise" && a.site === AT.mine, done: (c) => !!myArmy(c), cue: "Select the Community and raise its army.",
      },
      { title: "Unity is strength", at: (c) => `.army[data-army="${myArmy(c)?.id}"]`, say: (c) => `<p>The number on the shield is its strength: ${num(n0(R.strengthOf(c.g, myArmy(c)!)), `calc:strength:${myArmy(c)!.id}`)}. New armies start at ${pct(C.army.startHealth)} health and heal at home.</p><p>Unity multiplies strength: by ${n1(F.armyMultiplier(50) * 100) + "%"} at 50 and ${n1(F.armyMultiplier(100) * 100) + "%"} at 100. So Communities are worth keeping a while too.</p>` },
      { title: "The same choice, twice", say: () => "<p>You'll make this decision for every site: Settlement to Community, then Community to City. Each time, what made the old place work gets in the way of the new one: spoiled land hinders a Community, and parochial loyalty hinders a City.</p>" },
    ],
  },
  {
    id: "land", name: "Read the land", about: "Pollution, floods, aquifers and trouble at 100%",
    setup: () => change(base(), (g) => {
      goods(g, 80, 90, 60); g.turn = C.flood.period * 2;
      g.sites[AT.mine].bar = 92; g.sites[AT.canal].bar = 90; g.sites[AT.oasis].bar = 50;
      put(g, AT.mine2, "Karalat", { bar: 35 }); put(g, AT.canal2, "Orarim", { bar: 30 }); put(g, AT.flood, "Yamebeth", { bar: 62 });
      put(g, AT.oasis2, "Zanudun", { owner: FOE, bar: 85 });
      g.map.hexes[AT.farOasis].spot!.traits = ["spring"];
    }),
    steps: [
      { title: "Something is wrong here", say: () => "<p>Four kinds of site, four different rules. Start with the mine whose land is stained dark.</p>", at: () => hex(AT.mine2), done: picked(AT.mine2), cue: "Select the stained mine." },
      { title: "Fouled by a neighbour", at: inSite(AT.mine2, "aside .facts .bad"), say: (c) => `<p>It is losing ${num(pct(R.pollutionCut(c.g, AT.mine2)), `calc:dirt:${AT.mine2}`)} of its output. Above ${C.pollution.threshold} Extraction, every extra point a site has cuts each neighbour by ${pct(C.pollution.cutPerPoint)}.</p><p>This crosses borders, both ways. In a City it cuts Culture instead.</p>` },
      { title: "Smoke marks the culprit", say: () => "<p>The mine next to it is smoking.</p>", at: () => hex(AT.mine), done: picked(AT.mine), cue: "Select the smoking mine." },
      { title: "The cost of a greedy mine", at: inSite(AT.mine, "aside .facts"), say: () => "<p>A mine fouls <b>every</b> neighbour. Its panel names who it is hurting. Spread mines out, or advance one before it gets this far.</p><p>Advancing doesn't clean it at once: inherited Extraction fouls too, until it drains below 80.</p>" },
      { title: "Canals run one way", say: () => "<p>Arrows show which way the water flows.</p>", at: () => hex(AT.canal), done: picked(AT.canal), cue: "Select the smoking canal site." },
      { title: "Only downstream", at: inSite(AT.canal, "aside .facts"), say: () => `<p>Canal sites gain Extraction half as fast again, and foul only canal sites <b>downstream</b>, up to ${C.pollution.canalReach} hexes. The last site on a canal can be worked hard without hurting anyone.</p><p>In a real match a canal starts shorter, and you can pay to dig it on.</p>` },
      { title: "The river gives and takes", say: () => "<p>Floodplains lie along the river.</p>", at: () => hex(AT.flood), done: picked(AT.flood), cue: "Select your floodplain." },
      { title: "A flood is due", at: END, endTurn: true, say: (c) => `<p>The river floods every ${C.flood.period} turns and strips ${C.flood.strengths[0]} to ${C.flood.strengths[C.flood.strengths.length - 1]} Extraction from <b>every</b> floodplain at once. It is due now. ${c.g.sites[AT.flood].name} stands at ${n0(c.g.sites[AT.flood].bar)}%.</p>`, done: (c) => c.g.turn > c.was.turn, cue: "End the turn and watch it." },
      { title: "Washed clean", at: inSite(AT.flood, "aside .bar"), say: (c) => `<p>Now it is at <b>${n0(c.g.sites[AT.flood].bar)}%</b>. Floodplains rarely reach 100, so they're steady but never spectacular.</p><p>Floods wash away <b>inherited</b> Extraction as well. Advancing a floodplain just before a flood is a cheap way out of debt.</p>` },
      { title: "Shared water", say: () => "<p>Pale blue ground joins oases that drink from one aquifer. A rival has settled on yours.</p>", at: () => hex(AT.oasis), done: picked(AT.oasis), cue: "Select your oasis." },
      { title: "Their pumping is your problem", at: inSite(AT.oasis, "aside .facts"), say: (c) => `<p>Your oasis gains ${num(n1(R.seepInto(c.g, AT.oasis)), `calc:seep:${AT.oasis}`)} extra Extraction a turn from theirs. More gold now, but you reach 100 sooner than you planned.</p><p>In a Community, the same seepage slows the debt from draining.</p>` },
      { title: "Too greedy", at: END, endTurn: true, say: (c) => `<p>Back to the smoking mine, now at <b>${n0(c.g.sites[AT.mine].bar)}%</b>. See what happens at 100.</p>`, done: (c) => c.g.sites[AT.mine].trouble > 0, cue: "End the turn until it reaches 100%." },
      { title: "A red triangle", say: () => "<p>That is trouble.</p>", at: () => hex(AT.mine), done: picked(AT.mine), cue: "Select the mine." },
      { title: "Trouble grows", at: inSite(AT.mine, "aside .facts .bad"), say: () => `<p>At 100% it costs ${num(String(F.troubleCost(1)), "calc:trouble:1:settlement:0")} materials on the first turn, ${num(String(F.troubleCost(2)), "calc:trouble:2:settlement:0")} on the second, ${num(String(F.troubleCost(5)), "calc:trouble:5:settlement:0")} on the fifth, and takes a bigger bite of output each time. Communities at 100% Unity have feuds that cost grain instead.</p><p>You can ride it for a few turns. The only cure is to advance.</p>` },
      { title: "They want an answer", at: inSite(AT.mine, "aside .card"), say: () => `<p>Trouble also tells stories. ${C.stories.open} of them begin here, and every ${C.stories.every} turns one moves on a chapter.</p><p>Gold <b>settles</b> a story for good, and the price rises with each chapter. <b>Putting it off</b> is cheap, but the next chapter is worse. Put off a third, and the place advances by itself and keeps a <b>scar</b> for life. Saying nothing counts as putting it off.</p>` },
      { title: "End it", at: inSite(AT.mine, actBtn("advance")), say: () => "<p>Better late than later.</p>", allow: (a) => a.type === "advance" && a.site === AT.mine, done: (c) => c.g.sites[AT.mine].tier === "community", cue: "Advance the mine." },
      { title: "Still smoking", at: inSite(AT.mine, "aside .bar"), say: (c) => `<p>The trouble is over, but it carries a debt of <b>${n0(c.g.sites[AT.mine].debt)}</b>. It will go on fouling its neighbour until that falls below ${C.pollution.threshold}.</p><p>When you choose a site, you choose its rule. An unclaimed site's panel tells you the rule before you pay.</p>` },
      { title: "No two places alike", say: () => "<p>One more thing to read. This unclaimed oasis has a small round mark beside it.</p>", at: () => hex(AT.farOasis), done: picked(AT.farOasis), cue: "Select the unclaimed oasis by the river." },
      { title: "What the land gives", at: inSite(AT.farOasis, "aside .land"), say: () => `<p>A <b>${traitName("spring")}</b> does one thing while the place is young and another once it is a City. It stays for life, whoever holds it, and most of it grows with the site's bar.</p><p>So ask two questions of every place: what do I want from it now, and what City would it make? The answer changes when you should advance it.</p>` },
      { title: "Every mine has a vein", say: () => `<p>In a real match every mine digs something in particular, such as copper, salt or turquoise, and about five other places near you have a trait too. The best lie toward the middle of the map. Your rivals' land mirrors yours.</p><p>When nothing ordinary is left in reach, <b>hard ground</b> appears: dry wells that cost twice as much and make ${pct(C.hardGround.output)} of the usual gold.</p>` },
    ],
  },
  {
    id: "army", name: "March to war", about: "Moving, wearing down, reading the odds and taking a site",
    setup: () => change(base(), (g) => {
      clear(g); goods(g, 90, 60, 60); g.turn = 32;
      put(g, AT.canal3, "Nimaralat", { tier: "community", bar: 85, buildings: ["raidershall", "bronzefoundry"] });
      put(g, AT.oasis, "Belohesh", { bar: 40 }); put(g, AT.farOasis, "Tamokesh", { owner: FOE, bar: 45 });
      army(g, AT.canal3, AT.canal3, 85, "Hawk Shields");
    }),
    steps: [
      { title: "Your army", say: (c) => `<p>The ${myArmy(c)!.name} stand in their home Community. A shield with a site behind it is guarding that site.</p>`, at: (c) => `.army[data-army="${myArmy(c)!.id}"]`, done: (c) => c.army !== null, cue: "Select the shield." },
      { title: "Fit to march?", at: () => "aside .armycard .three", say: () => `<p><b>Health</b> heals only at home, ${pct(C.army.healPerTurn)} a turn. <b>Unity</b> comes from the home Community, and is regained only there.</p><p>Away from your own sites an army loses health every turn, more the further it goes. Unity reduces that, and at ${C.army.tirelessUnity} an army can campaign for ever.</p>` },
      {
        title: "March", say: (c) => `<p>Dashed hexes are in reach. An army moves ${C.army.moves} hexes a turn and can't cross mountains.</p><p>Your target is ${name(c, AT.farOasis)}, the rival oasis in orange by the river. ${myArmy(c)!.moves ? "" : "It has no moves left, so end the turn."}</p>`,
        at: (c) => { const a = myArmy(c)!; if (!a.moves) return END(c); if (c.army === null) return `.army[data-army="${a.id}"]`;
          const to = [...R.reachable(c.g, a).keys()].filter((k) => k !== a.hex).sort((x, y) => distance(x, AT.farOasis) - distance(y, AT.farOasis))[0]; return hex(to); },
        allow: (a) => a.type === "move", endTurn: true, done: (c) => distance(myArmy(c)!.hex, AT.farOasis) === 1 && myArmy(c)!.moves > 0, cue: "March until you stand beside it with moves to spare.",
      },
      {
        title: "Look before you strike", say: () => "<p>With your army selected, anything it can attack is outlined in red. Choosing one shows the odds. Nothing happens until you confirm.</p>",
        at: (c) => (c.army === null ? `.army[data-army="${myArmy(c)!.id}"]` : hex(AT.farOasis)), done: (c) => c.dialog, cue: "Select your army, then the rival oasis.",
      },
      {
        title: "The odds", say: () => `<p>Strength against strength, and each side swings by up to ${pct(C.combat.luck)}. The winner is hurt more the closer it was. The loser goes home, badly hurt.</p><p>An empty site still has walls. A garrison adds its whole strength on top.</p><p>A <b>raid</b> only takes goods. We want the place itself. Occupying takes <b>all</b> your army's Unity. These are not professional soldiers. They came for this, they have won it, and now they want to go home.</p>`,
        at: (c) => (c.dialog ? 'dialog [data-arg*="occupy"]' : c.army === null ? `.army[data-army="${myArmy(c)?.id}"]` : hex(AT.farOasis)), allow: (a) => a.type === "attack" && a.choice === "occupy", done: (c) => c.g.sites[AT.farOasis].owner === ME, cue: "Attack and occupy.",
      },
      { title: "Yours, while you hold it", at: (c) => `.army[data-army="${myArmy(c)!.id}"]`, say: (c) => `<p>You hold ${name(c, AT.farOasis)}, bar and all. But your army set out at strength ${setOut()}. Hurt, and with its Unity at <b>${n0(myArmy(c)!.unity)}</b>, it is down to ${num(n0(R.strengthOf(c.g, myArmy(c)!)), `calc:strength:${myArmy(c)!.id}`)}.</p><p>They aren't beaten or ashamed. They won. But they are one Community's people on a raid, the raid is over, and what they want now is to go home.</p><p>They can't yet. New subjects obey whoever is standing there. Stay inside for <b>${turns(C.war.holdTurns)}</b>, or the place goes back to its old owner. The map shows the turns left beside it.</p>` },
      { title: "Take them home", say: (c) => `<p>After that, you choose. They can stay and guard it, but they are waiting to leave, and nothing recovers while they wait.</p><p>March them back to <b>${c.g.sites[myArmy(c)!.home].name}</b> and they regain up to ${C.army.unityPerTurnAtHome} Unity a turn, and their health, ready to ride out again. Click its name to find it.</p><p>If its home is ever taken, the army moves to another free Community of yours, or scatters.</p><p>Settlements can't defend themselves for long. Before you leave one near a rival, ask which army would reach it.</p>` },
    ],
  },
  {
    id: "city", name: "Crown a City", about: "Culture, the growing bill, going broke and defunding",
    setup: () => change(base(), (g) => {
      goods(g, 60, 60, 150); g.turn = 40;
      Object.assign(g.sites[AT.mine], { tier: "community", bar: 45 }); g.sites[AT.canal].bar = 40; g.sites[AT.oasis].bar = 60;
      put(g, AT.oasis2, "Zanudun", { bar: 30 });
    }),
    steps: [
      { title: "Ready to be crowned", say: () => "<p>Turn 40. Your old mine is a Community at 45% Unity.</p>", at: () => hex(AT.mine), done: picked(AT.mine), cue: "Select the Community." },
      { title: "A different trade", at: inSite(AT.mine, "aside .decide table"), say: () => `<p>The same table, new rows. Going now makes more Culture over ${C.forecast.cityWindow} turns, but costs more gold, because the bill starts growing sooner.</p><p>Unity becomes a debt too, for a different reason.</p>` },
      { title: "Too close-knit for a City", at: inSite(AT.mine, "aside .decide table"), say: () => "<p>Unity is loyalty to your own. That makes fine warriors, but it is <b>parochial</b>: it distrusts strangers and their ways.</p><p>A great City needs the opposite. It lives on newcomers, trade and many peoples side by side. Until the old local loyalties loosen, it can't open up, and its Luxury grows slowly.</p><p>So the more united the Community, the longer it takes to become a true City. Its bills stay small for longer too.</p>" },
      { title: "The bill you are signing", at: inSite(AT.mine, "aside .chart"), say: () => `<p>A City's bar is <b>Luxury</b>. It rises about ${C.luxury.growth} a turn, for ever, and nothing you do in peace brings it down.</p><p>Culture rises in a straight line with it. The bill curves upward. The green line is the gold you have to spare today, so where they cross is where trouble starts.</p>` },
      { title: "Crown it", at: inSite(AT.mine, actBtn("advance")), say: () => "<p>It will make no more materials, ever, and it will eat more and more grain.</p>", allow: (a) => a.type === "advance" && a.site === AT.mine, done: (c) => c.g.sites[AT.mine].tier === "city", cue: "Advance it to a City." },
      { title: "Cheap while young", at: inSite(AT.mine, "aside .bar"), say: () => `<p>A new City makes almost nothing and costs almost nothing. At Luxury 10 it makes ${n1(F.culturePerTurn(10))} Culture for ${num(n0(F.luxuryBill(10)), "calc:billat:10")} gold a turn. At 50, ${n1(F.culturePerTurn(50))} for ${num(n0(F.luxuryBill(50)), "calc:billat:50")}. At 100, ${n1(F.culturePerTurn(100))} for ${num(n0(F.luxuryBill(100)), "calc:billat:100")}.</p><p>So two young Cities beat one old one for the same Culture. But every young City grows old.</p>` },
      { title: "A City must eat", at: inSite(AT.mine, "aside .facts"), say: () => { const eat = (l: number) => n0(C.food.cityBase + (l * l) / C.food.luxurySquare); return `<p>A rich City draws crowds and grows nothing itself. It eats ${eat(0)} grain a turn when new, ${eat(50)} at Luxury 50 and ${eat(100)} at 100.</p><p>If grain runs out, Cities go short first and make half their Culture. A great City needs a countryside.</p>`; } },
      { title: "See it coming", at: () => ".top .ahead", say: () => "<p>Up here is the turn when gold or grain runs short <b>if nothing changes</b>. It counts every bar that is growing and every bill that grows with it.</p><p>Point at it to see how it gets there. When the turn is near, find more oases or farms, or think twice about the next City.</p>" },
      {
        title: "Skip to turn 75", enter: (g) => change(g, (s) => {
          s.turn = 75; goods(s, 150, 120, 20); s.players[ME].culture = 90; s.players[ME].ideas = 12; Object.assign(s.sites[AT.mine], { bar: 48, debt: 0, lastPay: "full" });
          for (const k of [AT.canal, AT.oasis, AT.oasis2]) Object.assign(s.sites[k], { bar: 55, trouble: 0 });
        }),
        at: () => ".alert", say: (c) => `<p>Thirty-five turns on, Luxury is 48 and the bill is ${num(`${n0(F.luxuryBill(48))} gold`, "calc:billat:48")}. Your oases make about ${n0(R.ledger(c.g, ME).income.filter((l) => l.good === "gold").reduce((t, l) => t + l.amount, 0))}.</p><p>The red band warns you: end the turn like this and the City is <b>defunded</b>. You'd pay ${pct(C.defund.payShare)} of the bill and get no Culture at all.</p>`,
      },
      {
        title: "Find the gold", say: () => "<p>You have grain and materials to spare. This is what the market is for, poor as it pays.</p>",
        at: (c) => (c.view === "ledger" ? actBtn("sell") : '.top [data-do="ledger"]'), allow: (a) => a.type === "sell", done: (c) => !warnings(c.g, ME).length, cue: "Open the ledger and sell until the warning goes.",
      },
      { title: "Pay up", at: END, endTurn: true, say: () => "<p>The warning is gone, so the City will be paid in full.</p>", done: (c) => c.g.turn > c.was.turn, cue: "End the turn." },
      { title: "It won't work twice", at: () => ".top .stats", say: (c) => `<p>You gained <b>${n1(c.g.players[ME].culture - c.was.players[ME].culture)} Culture</b>. But your stores are low, next turn's bill is higher, and what you sold has pushed the price down: 1 gold now takes ${num(n1(C.trade.surplusPerGold / F.priceLevel(Math.max(R.glut(c.g, "grain"), R.glut(c.g, "materials")))), `calc:price:${R.glut(c.g, "grain") >= R.glut(c.g, "materials") ? "grain" : "materials"}`)}, not ${C.trade.surplusPerGold}.</p><p>There are three honest answers: more oases, a little steady trade, or fewer Cities. There is also a dishonest one.</p>` },
      {
        title: "Defund it yourself", say: () => `<p>You can cut a City off on purpose, for the same ${pct(C.defund.payShare)}. You choose which City, and when. You can't change your mind for ${C.defund.cooldown} turns.</p>`,
        at: inSite(AT.mine, actBtn("defund")), allow: (a) => a.type === "defund", done: (c) => c.g.sites[AT.mine].defunded, cue: "Select the City and defund it.",
      },
      { title: "Borrowed time", at: inSite(AT.mine, "aside .facts"), say: () => `<p>Luxury keeps growing while it is defunded, so you come back to a bigger bill than the one you ran from.</p><p>If you can't pay even the ${pct(C.defund.payShare)}, the City gets nothing and has a <b>${pct(C.defund.secessionChance)} chance each turn to secede</b> and become a free City. You may retake it, but you can't sack it.</p>` },
      { title: "Shape its appetite", at: inSite(AT.mine, "aside .slots"), say: () => `<p>A City's buildings pull in opposite directions. Restraint holds it back: a <b>House of Austere Law</b> halves how fast Luxury grows, for a little less Culture. Splendour feeds it: a <b>Festival Ground</b> doubles it, for when you have gold but few turns left. A <b>Monument</b> simply buys ${BUILDINGS.monument.effects[0].by} Culture for ${BUILDINGS.monument.cost} gold.</p><p>Each City knows one building of each kind, and each needs ${C.slots.upkeep.city} materials a turn.</p>` },
      {
        title: "A great thought", enter: (g) => change(g, (n) => { delete n.sites[AT.mine].thought; }),
        say: () => `<p>A place whose bar runs high can have one <b>great thought</b> in its life: a Settlement at ${C.customs.thinkAt.extraction}% Extraction, a Community at ${C.customs.thinkAt.unity}% Unity, a City at ${C.customs.thinkAt.luxury} Luxury. What it thinks of depends on its land.</p><p>That is how your people come by <b>Ideas</b>: lasting habits at every site you hold. Each can be thought of only once in the world, so a rival may get there first.</p>`,
        at: inSite(AT.mine, actBtn("think")), allow: (a) => a.type === "think", done: (c) => !!c.g.players[ME].customs?.length, cue: "Select the City and choose its thought.",
      },
      { title: "Ideas travel", at: (c) => (c.view === "ideas" ? "aside .opt.kept" : '.top [data-do="ideas"]'), say: (c) => `<p>Your people now live by ${ideaName(c.g.players[ME].customs![0])}. Point at any figure it touches and you will find it in the working.</p><p>You live by one Idea for each bar. Neighbours learn the Ideas you live by, and you learn theirs: fast where people are open to strangers, slowly where Unity or old Unity is high. If others take up your Idea, its birthplace makes a little Culture for good.</p><p>Cities also make <b>Learning</b>. It pays for changing an Idea, and for teaching one to a second place. If the only place that knows an Idea is taken or sacked, you lose it.</p>` },
      { title: "And Faith", say: () => `<p>One thing these lessons leave out. In a real match your Communities also make <b>Faith</b>, more the more united they are.</p><p>It can cleanse spoiled land, bless an army so that it doesn't tire, or found a <b>creed</b> that spreads to your neighbours by itself. Armies that share a creed fight side by side without quarrelling. But Luxury wears a creed away, so a rich City soon believes in nothing.</p><p>Tap Faith at the top when you get there.</p>` },
    ],
  },
  {
    id: "conquest", name: "Occupy or sack", about: "What to do with somebody else's City",
    setup: () => change(base(), (g) => {
      clear(g); goods(g, 90, 60, 300); g.turn = 80; g.players[ME].culture = 120; g.players[FOE].culture = 160;
      put(g, AT.canal3, "Nimaralat", { tier: "community", bar: 85, buildings: ["raidershall", "bronzefoundry"] }); put(g, AT.oasis, "Belohesh", { bar: 60 }); put(g, AT.oasis2, "Zanudun", { bar: 50 });
      put(g, AT.farOasis2, "Dorukesh", { tier: "city", owner: FOE, bar: 52 });
      army(g, AT.canal3, stand(g), 85, "Ember Riders");
    }),
    steps: [
      { title: "An unguarded City", say: (c) => `<p>Turn 80. You're ${n0(c.g.players[FOE].culture - c.g.players[ME].culture)} Culture behind. But the rival has left ${name(c, AT.farOasis2)}, Luxury ${n0(c.g.sites[AT.farOasis2].bar)}, without a garrison.</p>`, at: (c) => `.army[data-army="${myArmy(c)!.id}"]`, done: (c) => c.army !== null, cue: "Select your army beside it." },
      { title: "Choose the target", say: () => "<p>A City gives you two ways to win big, and a raid if you only want gold.</p>", at: (c) => (c.army === null ? `.army[data-army="${myArmy(c)!.id}"]` : hex(AT.farOasis2)), done: (c) => c.dialog, cue: "Select the City." },
      {
        title: "The fork", say: (c) => { const u = myArmy(c)?.unity ?? 0, x = c.was.sites[AT.farOasis2]; const a = myArmy(c)?.id, at = AT.farOasis2; return `<p><b>Occupy</b> keeps the City and its Culture every turn, but you inherit the bill, and your army's Unity is gone.</p><p><b>Sack</b> takes about ${a === undefined ? n0(R.outcome(x, u, "sack", ME).culture) : num(n0(R.outcome(x, u, "sack", ME).culture), `calc:take:${a}:${at}:sack`)} Culture now and leaves ruins. Your army loses only a little Unity and can march on to the next one.</p><p>Occupy pays off if you can afford it for long enough. Sack pays now. You decide.</p><p>Point at any number below to see how it was worked out, and why.</p>`; },
        at: (c) => (c.dialog ? "dialog .forks" : c.army === null ? `.army[data-army="${myArmy(c)?.id}"]` : hex(AT.farOasis2)), allow: (a) => a.type === "attack" && a.choice !== "raid",
        done: (c) => c.g.sites[AT.farOasis2].owner === ME || c.g.sites[AT.farOasis2].wreck > 0, cue: "Pick either one.",
      },
      {
        title: "What you chose", at: () => hex(AT.farOasis2), say: (c) => {
          const x = c.g.sites[AT.farOasis2], got = n0(c.g.players[ME].culture - 120), a = myArmy(c)!, last = c.g.stats.conquests.length - 1;
          return x.owner === ME
            ? `<p>You occupied it: ${num(`${got} Culture`, `calc:won:${last}`)} at once and ${num(n1(R.cultureOf(c.g, x)), `calc:culture:${x.key}`)} a turn, for a bill of ${num(`${n0(F.luxuryBill(x.bar))} gold`, `calc:bill:${x.key}`)} that grows. Your army wants to go home, but must stay inside for ${turns(C.war.holdTurns)}, and it is a poor guard.</p><p>Use <b>Back</b> to see what a sack would have done.</p>`
            : `<p>You sacked it: ${num(`${got} Culture`, `calc:won:${last}`)} at once. The rival gets nothing from it until ${num(`${C.conquest.repairTurns} turns`, "calc:ruin")} of repairs are paid, and then its Luxury starts again from zero. Your army still has ${num(`${n0(a.unity)} Unity`, `calc:left:${last}`)}.</p><p>Use <b>Back</b> to see what occupying would have done.</p>`;
        },
      },
      { title: "Two rules to remember", say: () => "<p>You can't sack your own City, however tired you are of paying for it. Nor one that seceded from you.</p><p>And all this can be done to you. The richer your Cities, the more they're worth to a Raider. Keep an army in them, but know that city life drains its Unity while it stands there.</p>" },
    ],
  },
  {
    id: "siege", name: "Starve them out", about: "Strong walls, sieges, and saving a City of your own",
    setup: () => change(base(), (g) => {
      clear(g); goods(g, 120, 60, 200); g.turn = 84; g.players[FOE].goods = { grain: 300, materials: 200, gold: 900 };
      put(g, AT.canal3, "Nimaralat", { tier: "community", bar: 96, buildings: ["raidershall"] }); put(g, AT.oasis, "Belohesh", { bar: 60 }); put(g, AT.oasis2, "Zanudun", { bar: 50 });
      put(g, AT.farOasis2, "Dorukesh", { tier: "city", owner: FOE, bar: 74, buildings: ["citadel"] });
      army(g, AT.canal3, stand(g), 96, "Ember Riders");
    }),
    steps: [
      { title: "Walls that hold", say: (c) => `<p>Turn 84. ${name(c, AT.farOasis2)} has built a Citadel. Look at the odds before you throw your army at it.</p>`, at: (c) => (c.army === null ? `.army[data-army="${myArmy(c)!.id}"]` : hex(AT.farOasis2)), done: (c) => c.dialog, cue: "Select your army, then the City." },
      {
        title: "Hunger opens gates", say: () => `<p>Poor odds. But below them are bars: your chance to win <b>after each turn of siege</b>. Point at any of them for its working.</p><p>In a siege nothing gets out: no goods, and half the Culture. Its stores run down, and its defence with them.</p>`,
        at: (c) => (c.dialog ? "dialog .siege" : c.army === null && !myArmy(c)!.siege ? `.army[data-army="${myArmy(c)!.id}"]` : hex(AT.farOasis2)), allow: (a) => a.type === "besiege", done: (c) => !!myArmy(c)!.siege, cue: "Lay siege to it.",
      },
      { title: "Two clocks", at: inSite(AT.farOasis2, "aside .decide"), say: () => `<p>Their stores are one clock. Your army's Unity is the other. It loses ${C.war.siegeUnity} a turn, because nobody likes sitting in a ditch, and at 0 it goes home.</p><p>The bars show where the two meet. Wait too long and your chance falls again. Armies with more Unity can wait longer.</p>` },
      { title: "Let them go hungry", at: END, endTurn: true, say: () => "<p>You could also offer terms: gold to ride away, or the City whole if they open the gates. Today, just wait.</p>", done: (c) => c.g.turn > c.was.turn, cue: "End the turn." },
      {
        title: "The moment comes", enter: (g) => change(g, (s) => {
          const x = s.sites[AT.farOasis2], a = s.armies.find((y) => y.siege === x.key)!;
          for (let t = 0; t < 14 && R.siegeForecast(s, [a], x)[0] < 0.999; t++) { x.stores = Math.max(0, x.stores! - R.storesEaten(s, x, [a])); a.health -= R.attrition(s, a); a.unity -= C.war.siegeUnity; s.turn++; }
        }),
        say: (c) => `<p>Turn ${c.was.turn}. Nobody came to help, and the stores are down to <b>${pct(c.was.sites[AT.farOasis2].stores ?? 1)}</b>. Look at the odds again. Then take it, whichever way you like.</p>`,
        at: (c) => (c.dialog ? "dialog .forks" : c.army === null ? `.army[data-army="${myArmy(c)?.id}"]` : hex(AT.farOasis2)), allow: (a) => a.type === "attack" && a.choice !== "raid",
        done: (c) => c.g.sites[AT.farOasis2].owner === ME || c.g.sites[AT.farOasis2].wreck > 0, cue: "Select your army, then the City, and attack.",
      },
      {
        title: "Now it's your turn to starve", enter: (g) => change(g, (s) => {
          s.armies = []; s.players[ME].goods = { grain: 200, materials: 100, gold: 400 };
          Object.assign(s.sites[AT.farOasis2], { owner: ME, tier: "city", bar: 55, wreck: 0, stores: 0.8, held: null, buildings: [], defunded: false });
          army(s, AT.canal3, beside(s), 92, "Ember Riders");
          const h = s.map.starts[FOE][0]; s.sites[h].tier = "community"; s.sites[h].bar = 60;
          army(s, h, stand(s), 55, "Ash Wolves"); Object.assign(s.armies[1], { siege: AT.farOasis2, health: 0.7 });
        }),
        at: () => ".alert", say: (c) => `<p>Some time later ${name(c, AT.farOasis2)} is yours, and the ${c.was.armies[1].name} are outside it. The red band tells you how long its stores will last. Its panel lists which of your armies could break the siege.</p>`,
      },
      {
        title: "Break the siege", say: () => { return `<p>Don't wait behind the walls. Attack the army itself. It fights ${pct(C.war.camp)} better from behind its ditch, but it is tired and far from home.</p><p>If you had nobody near, you could pay them to leave when they offer terms.</p>`; },
        at: (c) => { const f = R.besiegers(c.g, AT.farOasis2)[0]; return c.dialog ? 'dialog [data-arg*="attack"]' : c.army === null ? `.army[data-army="${myArmy(c)?.id}"]` : f ? `.army[data-army="${f.id}"]` : null; },
        allow: (a) => a.type === "attack", done: (c) => !R.besiegers(c.g, AT.farOasis2).length, cue: "Select your army, then theirs, and attack.",
      },
      { title: "Armies have characters", at: (c) => `.army[data-army="${myArmy(c)?.id}"]`, say: () => "<p>What an army is like depends on where its people live. Miners are <b>sappers</b>, and starve a place faster. Farmers come in crowds. Desert people hardly tire. An army's panel tells you what it is.</p><p>Armies standing beside a fight join it. Two together can take what neither could alone, but they quarrel, and must go home before they join forces again.</p>" },
      { title: "Before you leave a City alone", say: () => "<p>Rivals do all of this too. They raid what is weak, besiege what is strong, and sometimes offer terms.</p><p>So keep one army where it can reach your Cities. It needn't stand inside them, where its Unity drains.</p>" },
    ],
  },
  {
    id: "plan", name: "Your first match", about: "A plan to start with, and what to watch",
    setup: base,
    steps: [
      { title: "Early: spread", say: () => "<p>Spend materials on new sites while they're cheap. Take a second mine for materials, more oases for gold, and farms to feed what comes next. Check each site's rule before you pay.</p><p>Let your first Settlements grow. Look at each table every few turns.</p>" },
      { title: "Middle: convert", say: () => "<p>Advance sites one at a time, so your income never collapses. Raise armies as Communities allow, and garrison whatever a rival can reach.</p><p>Culture comes late in this game. Don't panic if the score reads zero for a long while.</p>" },
      { title: "Late: spend it all", say: () => `<p>Gold left on turn ${C.match.turns} is worth nothing. Aim for bills that empty your stores just as the match ends. A City founded late is cheap, and it still earns.</p>` },
      { title: "Help is always there", at: () => '.top [data-do="menu"]', say: () => "<p>When nothing is selected, the side panel lists what needs attention. The red band warns you before anything goes unpaid. <b>Menu</b> has a one-page summary of the rules.</p><p>For a first match, choose the <b>Builder</b> as your rival. It guards its own land and rarely attacks.</p>" },
    ],
  },
];

/** The guide's card. It sits over the map, or at the top of a dialog while one is open. */
export function coachCard(l: Lesson, i: number, c: Ctx, canBack: boolean, nudge: string): string {
  const s = l.steps[i], n = LESSONS.indexOf(l), last = i === l.steps.length - 1, next = LESSONS[n + 1];
  const b = (label: string, act: string, cls = "") => `<button class="${cls}" data-do="${act}">${label}</button>`;
  const cue = typeof s.cue === "function" ? s.cue(c) : s.cue;
  return `<div class="prog" role="progressbar" aria-label="Lesson progress" aria-valuemin="1" aria-valuemax="${l.steps.length}" aria-valuenow="${i + 1}"><i style="width:${(100 * (i + 1)) / l.steps.length}%"></i></div>
    <small>Lesson ${n + 1}, ${l.name}. Step ${i + 1} of ${l.steps.length}</small><h2>${s.title}</h2><div class="say">${s.say(c)}</div>
    ${s.done ? `<p class="cue">${cue}</p>` : ""}${nudge ? `<p class="bad" role="status">${nudge}</p>` : ""}
    <div class="btns">${canBack ? b("Back", "tutBack") : ""}${s.done ? "" : last ? (next ? b(`Next lesson: ${next.name}`, "tutNextLesson", "go") : b("Set up a real match", "tutFinish", "go")) : b("Next", "tutNext", "go")}${b("Lessons", "lessons", "quiet")}</div>`;
}
export function lessonList(done: string[]): string {
  const first = LESSONS.find((l) => !done.includes(l.id))?.id;
  return `<h1>Learn to play</h1><p>Eight short lessons on the real game. You do each thing yourself, and the arrow shows you where. Take them in order or jump to one. Your saved match isn't touched.</p>
    <ol class="lessons">${LESSONS.map((l, i) => `<li><button class="${l.id === first ? "go" : ""}" data-do="lesson" data-arg="${l.id}"><b>${i + 1}. ${l.name}</b><span>${l.about}</span>${done.includes(l.id) ? "<em>Done</em>" : ""}</button></li>`).join("")}</ol>
    <div class="btns"><button class="quiet" data-do="closeDialog">Close</button></div>`;
}
