import "./style.css";
import { aiTurn } from "../ai/ai.ts";
import { act, newGame, resolveTurn, upgrade, whyNot } from "../engine/game.ts";
import * as R from "../engine/rules.ts";
import { centre } from "../engine/hex.ts";
import type { Action, GameEvent, GameState, HexKey, PeopleId, Personality, Spot } from "../engine/types.ts";
import { mountChart } from "./chart.ts";
import { drawLand, drawPieces, viewBox, xy } from "./map.ts";
import { Camera } from "./camera.ts";
import { powersPanel } from "./powers.ts";
import * as P from "./panels.ts";
import { coachCard, lessonList, LESSONS, type Ctx, type Lesson, type View } from "./tutorial.ts";
import { ideasPanel } from "./ideas.ts";
import { crisisPanel, diggable, inCrisis } from "./crisis.ts";
import { faithPanel } from "./faith.ts";
import { reminderBar, reminders } from "./todo.ts";
import { landWords } from "./land.ts";
import { seat } from "./glossary.ts";
import { paint, PEOPLE_IDS, shortName } from "./peoples.ts";
import { closeTips, enrich, openTip, startTips, tipsOpen } from "./tips.ts";
import { barWord, esc, TIER, TYPE } from "./text.ts";

const ME = 0, KEY = "glory-under-the-sun:1";
const $ = <T extends HTMLElement>(q: string, root: ParentNode = document) => root.querySelector(q) as T | null;
const app = $("#app")!, layer = $("#layer")!, tip = $("#tip")!;

interface Saved { v: 1; game: GameState; news: P2[] }
type P2 = { text: string; hex?: HexKey };
let game: GameState | null = null, saved: Saved | null = null;
let news: P2[] = [], sel: HexKey | null = null, army: number | null = null, view: View = "map";
let choices: P.Choices = { me: PEOPLE_IDS[0], rivals: [{ temper: "balanced", people: "" }], many: 1, seed: String(1 + Math.floor(Math.random() * 99999)) };
let charts: P.Charts = {};
let drawn: unknown = null;
/** Zooms and drags the large maps. Small ones fit the window. */
let camera: Camera | null = null;

// ---------- tutorial state ----------
interface Entry { step: number; game: GameState; sel: HexKey | null; army: number | null; view: View }
let tut: { lesson: Lesson; step: number; trail: Entry[]; nudge: string; lit: string } | null = null;
let learnt: string[] = [];
try { const d = JSON.parse(localStorage.getItem(KEY + ":lessons") ?? "[]"); if (Array.isArray(d)) learnt = d; } catch { /* none */ }

// ---------- saving: this browser only, plus a hand-over when a new version of the page loads ----------
const hot = (window as unknown as { claude?: { hot?: { snapshot?(f: () => unknown): void; ready?(f: (d: unknown) => void): void; data?: unknown } } }).claude?.hot;
const store = () => { if (game && !tut) { saved = { v: 1, game, news }; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* storage may be off */ } } };
/** Matches saved by an older version keep working. */
const current = (d: Saved): Saved => ({ ...d, game: upgrade(d.game) });
const valid = (d: unknown): d is Saved => !!d && (d as Saved).v === 1 && !!(d as Saved).game?.map;
function boot(data: unknown) {
  try { const t = localStorage.getItem(KEY), d = t ? JSON.parse(t) : null; if (valid(d)) saved = current(d); } catch { /* none */ }
  const id = (data as { lesson?: string } | null)?.lesson;
  if (id && LESSONS.some((l) => l.id === id)) { startLesson(id); return; }
  if (valid(data)) { saved = current(data); ({ game, news } = saved); }
  draw();
}

// ---------- drawing ----------
function draw() {
  settle();
  render();
  coach();
}
/** An event as news, with its figures opening their own working. */
const tell = (e: GameEvent): P2 => ({ hex: e.hex, text: (e.marks ?? []).reduce((t, [words, key]) => t.replace(words, `<span data-tip="${key}">${words}</span>`), esc(e.text)) });
/** Links up the names and terms in freshly drawn panels. */
function link(root: Element | null) {
  enrich(root);
  // News about a place that no longer has a name still needs a way there.
  root?.querySelectorAll<HTMLElement>("[data-hex-of]").forEach((li) => { if (!li.querySelector(".ref")) li.insertAdjacentHTML("beforeend", ` <span class="ref" role="link" tabindex="0" data-do="select" data-arg="${li.dataset.hexOf}">Show me</span>`); });
}
function render() {
  tip.hidden = true;
  closeTips();
  charts = {};
  if (!game) {
    document.body.className = "poster-page";
    app.innerHTML = P.startScreen(choices, !!saved && !saved.game.over, learnt.length);
    readChoices(); enrich($("#mine"));
    return;
  }
  document.body.className = "playing";
  paint(game);
  if (!$(".board")) {
    drawn = null;
    app.innerHTML = `<div class="top"></div><div class="alert" role="status" hidden></div><nav class="todo" aria-label="Things you can do" hidden></nav><div class="field"><div class="board"><svg viewBox="${viewBox(game)}" aria-label="Map"><g class="land"></g><g class="live"></g></svg>${game.map.wide ? `<div class="zoom"><button data-do="zoom" data-arg="in" aria-label="Closer">+</button><button data-do="zoom" data-arg="out" aria-label="Farther">−</button><button data-do="zoom" data-arg="all" aria-label="Whole map">All</button><button data-do="zoom" data-arg="home" aria-label="Your land">Home</button></div>` : ""}</div><aside></aside></div>`;
    // On a small screen the map is wider than the window, so start over the player's own land.
    const b = $(".board")!, home = R.sitesOf(game, ME)[0];
    b.classList.toggle("wide", !!game.map.wide);
    camera = game.map.wide ? new Camera($(".board svg") as unknown as SVGSVGElement, viewBox(game)) : null;
    if (camera && home) camera.show(...heart(game), 2);
    if (!camera && home) { const [x] = centre(home.key), r = game.map.radius; b.scrollLeft = b.scrollWidth * (0.5 + x / (2 * Math.sqrt(3) * (r + 0.6))) - b.clientWidth / 2; }
  }
  // Digging a canal is the only thing that changes the land.
  if (drawn !== game.map.canals) { drawn = game.map.canals; $(".land")!.innerHTML = drawLand(game); }
  const s = game, focus = document.activeElement as HTMLElement | null;
  const again = focus?.dataset.do ? `[data-do="${focus.dataset.do}"][data-arg="${CSS.escape(focus.dataset.arg ?? "")}"]` : focus?.dataset.hex ? `[data-hex="${focus.dataset.hex}"]` : null;
  if (army !== null && !s.armies.some((a) => a.id === army && a.owner === ME)) army = null;
  $(".top")!.innerHTML = P.topBar(s, ME);
  const w = s.over ? [] : P.band(s, ME), alert = $(".alert")!;
  alert.hidden = !w.length;
  alert.innerHTML = w.map((t) => `<p>${esc(t)}</p>`).join("") + (P.warnings(s, ME).some((t) => !t.startsWith("No army")) ? `<button data-do="ledger">Ledger</button>` : "") + (inCrisis(s, ME) ? `<button data-do="crisis">Ways out</button>` : "");
  const todo = $(".todo")!, chips = tut ? "" : reminderBar(s, ME);
  todo.hidden = !chips; todo.innerHTML = chips;
  const foundMode = s.players[ME].goods.materials >= R.foundingCost(s, ME) && army === null;
  $(".live")!.innerHTML = drawPieces(s, { selected: sel, army, me: ME, foundMode, belief: view === "faith", hints: !tut, digs: tut || army !== null ? undefined : diggable(s, ME) });
  const side = $("aside")!, cmd = s.armies.find((a) => a.id === army) ?? null;
  const tag = `${view}|${sel}|${army}`, keep = side.dataset.tag === tag ? side.scrollTop : 0;
  side.innerHTML = view === "ledger" ? P.ledgerPanel(s, ME) : view === "ideas" ? ideasPanel(s, ME) : view === "faith" ? faithPanel(s, ME) : view === "crisis" ? crisisPanel(s, ME) : view === "powers" && s.powers ? powersPanel(s, ME) : sel ? P.hexPanel(s, ME, sel, cmd, charts) : P.overview(s, ME, news);
  side.dataset.tag = tag;
  side.scrollTop = keep;
  mount(side);
  link(side); link(alert);
  if (again) ($(again) as HTMLElement | null)?.focus({ preventScroll: true });
}
const mount = (root: ParentNode) => root.querySelectorAll<HTMLElement>("[data-chart]").forEach((el) => mountChart(el, charts[el.dataset.chart!], tip));
let wide = innerWidth;
addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; mount(document); } });

function dialog(html: string) {
  layer.innerHTML = `<dialog>${html}</dialog>`;
  const d = layer.firstElementChild as HTMLDialogElement;
  d.addEventListener("close", () => { if (layer.contains(d)) { layer.innerHTML = ""; if (tut) draw(); } });
  // Start on the heading, so a stray Enter can't launch an attack.
  const h = d.querySelector("h1");
  if (h) { h.tabIndex = -1; h.autofocus = true; }
  closeTips();
  link(d);
  d.showModal();
  mount(d);
  if (tut) { settle(); coach(); }
}
const closeDialog = () => ($("dialog", layer) as HTMLDialogElement | null)?.close();

// ---------- tutorial ----------
const context = (): Ctx => ({ g: game!, sel, army, view, dialog: !!$("dialog .forks, dialog .warnlist, dialog .odds", layer), tip: tipsOpen() > 0, was: tut!.trail[tut!.trail.length - 1].game });
function enterStep(i: number) {
  const t = tut!;
  t.step = i; t.nudge = "";
  const s = t.lesson.steps[i];
  if (s.enter) { $(".toast")?.remove(); game = s.enter(game!); sel = army = null; view = "map"; news = []; }
  t.trail.push({ step: i, game: game!, sel, army, view });
}
/** Moves on past every step the player has already completed. */
function settle() {
  while (tut && game && tut.lesson.steps[tut.step].done?.(context()) && tut.step < tut.lesson.steps.length - 1) enterStep(tut.step + 1);
}
function startLesson(id: string) {
  closeDialog();
  const lesson = LESSONS.find((l) => l.id === id)!;
  game = lesson.setup(); sel = army = null; view = "map"; news = []; app.innerHTML = "";
  tut = { lesson, step: 0, trail: [], nudge: "", lit: "" };
  enterStep(0); draw(); scrollTo(0, 0);
}
/** Draws the guide and lights up whatever comes next. */
function coach() {
  document.querySelectorAll(".lit").forEach((x) => x.classList.remove("lit"));
  document.querySelectorAll(".coach, .pointer").forEach((x) => x.remove());
  document.body.classList.toggle("learning", !!tut);
  if (!tut || !game) return;
  const c = context(), step = tut.lesson.steps[tut.step], box = $("dialog", layer);
  if (box && !c.dialog) return; // a menu or help page is open
  const card = document.createElement("section");
  card.className = "coach"; card.setAttribute("aria-label", "Tutorial"); card.setAttribute("aria-live", "polite");
  card.innerHTML = coachCard(tut.lesson, tut.step, c, tut.trail.length > 1, tut.nudge);
  link(card);
  if (box) box.prepend(card); else $(".field")!.append(card);
  const q = step.at?.(c), el = q ? document.querySelector(q) : null, key = `${tut.step}|${q}`;
  if (!el) return;
  el.classList.add("lit");
  const onMap = el instanceof SVGElement && !!el.closest(".live");
  if (onMap) {
    const at = (el.closest("[transform]")!.matches(".army") ? el.parentElement! : el).getAttribute("transform")!, small = el.matches(".army");
    $(".live")!.insertAdjacentHTML("beforeend", `<g class="pointer" transform="${at}"><path class="bob" transform="translate(${small && c.g.sites[c.g.armies.find((a) => String(a.id) === (el as unknown as SVGElement).dataset.army)!.hex] ? -21 : 0} ${small ? -34 : -30})" d="M-7 -34H7V-15H16L0 3L-16 -15H-7z"/></g>`);
  }
  if (key !== tut.lit) {
    tut.lit = key;
    const small = matchMedia("(max-width:900px)").matches;
    if (!box && (small || !onMap)) el.scrollIntoView({ block: small && !onMap ? "start" : "center", inline: "center" });
  }
  if (!box && onMap) {
    const a = el.getBoundingClientRect(), b = card.getBoundingClientRect();
    if (a.left < b.right + 10 && a.right > b.left - 10 && a.top - 60 < b.bottom && a.bottom > b.top - 10) card.classList.add("high");
  }
}
function refuse(): void { if (tut) { tut.nudge = "Not just yet. Follow the arrow first."; closeDialog(); coach(); } }

// ---------- playing ----------
function perform(a: Action) {
  if (!game || whyNot(game, ME, a)) return;
  if (tut && !tut.lesson.steps[tut.step].allow?.(a, context())) { refuse(); return; }
  if (tut) tut.nudge = "";
  const from = game.events.length;
  game = act(game, ME, a);
  if (a.type === "attack" || a.type === "besiege" || a.type === "terms" || a.type === "reply") {
    news = game.events.slice(from).map(tell);
    const alive = a.type !== "reply" && game.armies.some((x) => x.id === a.army);
    army = null; view = "map";
    if (a.type === "attack") sel = alive ? a.to : null; else if (a.type === "besiege") sel = a.to;
    toast(news.map((x) => x.text).join(" "));
  }
  if (a.type === "move") sel = a.to;
  if (a.type === "disband") army = null;
  store(); draw();
  if (game.over) { const h = P.endDialog(game, ME, charts); dialog(h); }
}
function endTurn() {
  if (!game || game.over) return;
  if (tut && !tut.lesson.steps[tut.step].endTurn) { refuse(); return; }
  const from = game.events.length;
  let s = game;
  if (!tut) for (const p of s.players) if (!p.human) s = aiTurn(s, p.id);
  s = resolveTurn(s);
  news = pickNews(s, from).map(tell);
  game = s; army = null; view = "map";
  store(); draw();
  if (s.over) dialog(P.endDialog(s, ME, charts));
  else { const hit = s.events.slice(from).filter((e) => e.players.includes(ME) && ["sack", "occupy", "secede", "battle", "hunger", "raid", "siege", "power"].includes(e.kind)); if (hit.length) toast(hit.map((e) => tell(e).text).join(" ")); }
}
/** The middle of your land. */
const heart = (s: GameState): [number, number] => { const at = R.sitesOf(s, ME).map((x) => xy(x.key)); return [at.reduce((t, a) => t + a[0], 0) / at.length, at.reduce((t, a) => t + a[1], 0) / at.length]; };
/** What to tell after a turn. With many players, most of what happens elsewhere stays there. */
function pickNews(s: GameState, from: number): GameEvent[] {
  const all = s.events.slice(from).filter((e) => e.players.includes(ME));
  if (s.players.length < 4) return all;
  const world = (e: GameEvent) => e.players.length === s.players.length, big = (e: GameEvent) => e.kind !== "idea" || (!!e.hex && s.sites[e.hex]?.owner === ME);
  return [...all.filter((e) => world(e) && big(e)).slice(-4), ...all.filter((e) => !world(e))];
}
let toastTimer = 0;
function toast(html: string) {
  $(".toast")?.remove();
  $(".field")?.insertAdjacentHTML("beforeend", `<div class="toast" role="status">${html}</div>`);
  link($(".toast"));
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $(".toast")?.remove(), 7000);
}
function pickHex(k: HexKey) {
  if (!game) return;
  view = "map";
  const a = game.armies.find((x) => x.id === army);
  if (a && k !== a.hex && !game.over) {
    if (R.targets(game, a).has(k)) { sel = k; draw(); dialog(P.battleDialog(game, a, k)); return; }
    if (R.reachable(game, a).has(k)) { perform({ type: "move", army: a.id, to: k }); return; }
  }
  army = null;
  const here = R.armyAt(game, k);
  if (here?.owner === ME && !game.sites[k]) army = here.id;
  sel = sel === k && army === null ? null : k;
  draw();
}
function pickArmy(id: number) {
  const a = game?.armies.find((x) => x.id === id);
  if (!a) return;
  if (a.owner !== ME) { pickHex(a.hex); return; }
  view = "map"; army = army === id ? null : id; sel = a.hex; draw();
}

/** Goes to a site, an army or a people's greatest site: selects it, centres the map on it and marks the hex. */
function follow(key: string) {
  if (!game) return;
  const [kind, id] = key.split(":"), a = kind === "army" ? game.armies.find((x) => x.id === Number(id)) : undefined;
  if (kind === "power") { closeDialog(); if (view !== "powers") turnTo("powers"); return; }
  const k = kind === "site" ? id : kind === "creed" ? game.creeds?.[Number(id)]?.site : kind === "army" ? a?.hex : seat(game, Number(id))?.key;
  if (!k) return;
  closeDialog();
  view = "map"; sel = k; army = a?.owner === ME ? a.id : null;
  draw(); showHex(k);
}
function showHex(k: HexKey) {
  const h = $(`.hits [data-hex="${k}"]`), live = $(".live");
  if (!h || !live) return;
  if (camera) { camera.reveal(...xy(k)); if (matchMedia("(max-width:900px)").matches) $(".board")!.scrollIntoView({ block: "nearest" }); }
  else if (matchMedia("(max-width:900px)").matches) h.scrollIntoView({ block: "center", inline: "center" });
  live.insertAdjacentHTML("beforeend", `<g class="here" transform="${h.getAttribute("transform")}"><circle r="40"/></g>`);
}

/** Opens a side panel that isn't about the map, or closes it if it is already open. */
function turnTo(to: Exclude<View, "map">) {
  closeDialog(); view = view === to ? "map" : to; draw();
  if (matchMedia("(max-width:900px)").matches && view === to) $("aside")?.scrollIntoView();
}
const verbs: Record<string, (arg: string) => void> = {
  act: (arg) => { closeDialog(); perform(JSON.parse(arg)); },
  end: () => { if (!game) return; if (tut && !tut.lesson.steps[tut.step].endTurn) { refuse(); return; } const w = P.warnings(game, ME); if (w.length && !game.over) dialog(P.warnDialog(w, inCrisis(game, ME))); else endTurn(); },
  endNow: () => { closeDialog(); endTurn(); },
  ledger: () => turnTo("ledger"),
  ideas: () => turnTo("ideas"),
  faith: () => turnTo("faith"),
  powers: () => { if ($<HTMLDialogElement>("dialog")?.open && view === "powers") closeDialog(); else turnTo("powers"); },
  zoom: (how) => { const h = game && R.sitesOf(game, ME)[0]; if (how === "in") camera?.zoom(1.4); else if (how === "out") camera?.zoom(1 / 1.4); else if (how === "home" && h) camera?.show(...heart(game!), 2); else camera?.all(); },
  bid: () => { const n = Math.floor(Number($<HTMLInputElement>("#bid")?.value)); if (Number.isFinite(n)) perform({ type: "bid", gold: Math.max(0, n) }); },
  crisis: () => { closeDialog(); if (view !== "crisis") turnTo("crisis"); },
  alone: (on) => { const a = game?.armies.find((x) => x.id === army); if (game && a && sel) dialog(P.battleDialog(game, a, sel, on === "1")); },
  select: (k) => { sel = k; army = null; view = "map"; draw(); showHex(k); },
  /** Each press goes to the next place the reminder is about. */
  remind: (id) => { const at = game && reminders(game, ME).find((r) => r.id === id)?.at; if (at?.length) verbs.select(at[(at.indexOf(sel ?? "") + 1) % at.length]); },
  remindPanel: (to) => { if (view !== to) turnTo(to as "ideas" | "faith" | "crisis" | "powers"); },
  close: () => { if (view !== "map") view = "map"; else sel = null; army = null; draw(); },
  army: (id) => { if (id) pickArmy(Number(id)); else { army = null; draw(); } },
  menu: () => { if (game) dialog(tut ? P.tutorialMenu(tut.lesson.id) : P.menu(game)); },
  help: () => dialog(P.help()),
  closeDialog,
  leave: () => { tut = null; closeDialog(); game = null; sel = army = null; news = []; choices.seed = String(1 + Math.floor(Math.random() * 99999)); app.innerHTML = ""; draw(); },
  resume: () => { if (saved) { tut = null; app.innerHTML = ""; ({ game, news } = saved); draw(); } },
  lessons: () => { closeDialog(); dialog(lessonList(learnt)); },
  lesson: (id) => startLesson(id),
  tutNext: () => { if (tut) { enterStep(tut.step + 1); draw(); } },
  tutBack: () => {
    if (!tut) return;
    // Go back to the last step that isn't already complete the moment it opens.
    const t = tut;
    t.trail.pop();
    for (;;) {
      const e = t.trail[t.trail.length - 1];
      ({ game, sel, army, view } = e); t.step = e.step; t.nudge = "";
      if (t.trail.length === 1 || !t.lesson.steps[t.step].done?.({ ...context(), dialog: false })) break;
      t.trail.pop();
    }
    news = []; $(".toast")?.remove();
    if ($("dialog", layer)) closeDialog(); else draw();
  },
  tutNextLesson: () => { if (tut) { finishLesson(); startLesson(LESSONS[LESSONS.indexOf(tut.lesson) + 1].id); } },
  tutFinish: () => { finishLesson(); choices.rivals = [{ temper: "builder", people: "" }]; choices.many = 1; verbs.leave(""); },
  setup: () => {
    $(".title-page")!.hidden = true;
    $(".intro")!.hidden = false;
    $("input[name=me]:checked")!.focus({ preventScroll: true });
    scrollTo(0, 0);
  },
  title: () => {
    $(".intro")!.hidden = true;
    $(".title-page")!.hidden = false;
    $("[data-do=setup]")!.focus();
  },
  start: () => {
    readChoices(); tut = null;
    const seed = Number(choices.seed) || 1, who = P.seats(choices);
    game = newGame({ seed, players: [{ human: true, personality: "balanced", people: who[0] }, ...P.rivalsOf(choices).map((r, i) => ({ human: false, personality: r.temper, people: who[i + 1] }))] });
    news = []; sel = null; army = null; view = "map"; app.innerHTML = "";
    store(); draw(); scrollTo(0, 0);
  },
};
function finishLesson() {
  if (!tut || learnt.includes(tut.lesson.id)) return;
  learnt = [...learnt, tut.lesson.id];
  try { localStorage.setItem(KEY + ":lessons", JSON.stringify(learnt)); } catch { /* storage may be off */ }
}
function readChoices() {
  const a = $<HTMLSelectElement>("#r1"), b = $<HTMLSelectElement>("#r2"), c = $<HTMLInputElement>("#seed");
  const own = $<HTMLInputElement>('input[name="me"]:checked'), folk = [$<HTMLSelectElement>("#q1"), $<HTMLSelectElement>("#q2")];
  if (!a || !b || !c || !own) return;
  const many = Number($<HTMLSelectElement>("#size")?.value) || 1;
  document.querySelectorAll<HTMLElement>(".by-hand").forEach((l) => { l.hidden = many > 2 || (many < 2 && l.classList.contains("r2")); });
  // No people plays twice: whoever asked later gives way to chance.
  const taken = [own.value];
  folk.forEach((q, i) => {
    const plays = many < 3 && i < many;
    if (!plays || taken.includes(q!.value)) q!.value = "";
    if (q!.value) taken.push(q!.value);
    q!.disabled = !plays;
  });
  for (const q of folk) for (const o of q!.options) o.disabled = !!o.value && o.value !== q!.value && taken.includes(o.value);
  choices = { me: own.value as PeopleId, rivals: [a, b].map((r, i) => ({ temper: r.value as Personality, people: folk[i]!.value as PeopleId | "" })).filter((r) => r.temper), many, seed: c.value.replace(/\D/g, "") };
}
document.addEventListener("click", (e) => {
  const t = e.target as Element, b = t.closest<HTMLElement>("[data-do]");
  if (b) { verbs[b.dataset.do!]?.(b.dataset.arg ?? ""); return; }
  const a = t.closest<SVGElement>("[data-army]"), h = t.closest<SVGElement>("[data-hex]");
  if (a) pickArmy(Number(a.dataset.army)); else if (h) pickHex(h.dataset.hex!);
});
document.addEventListener("input", (e) => { if ((e.target as Element).closest(".form")) { readChoices(); $("#who")!.innerHTML = P.rivalText(choices); if ((e.target as HTMLInputElement).name === "me") { $("#mine")!.innerHTML = P.mineText(choices); enrich($("#mine")); } } });
document.addEventListener("keydown", (e) => {
  if (!game || $("dialog", layer) || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target as Element;
  if ((e.key === "Enter" || e.key === " ") && t.closest("[data-hex],[data-army]")) { e.preventDefault(); t.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
  else if (e.key === "Escape") verbs.close("");
  else if (e.key.toLowerCase() === "e") verbs.end("");
  else if (e.key.toLowerCase() === "l") verbs.ledger("");
  else if (e.key.toLowerCase() === "i") verbs.ideas("");
  else if (e.key.toLowerCase() === "f" && game.creeds) verbs.faith("");
  else if (e.key.toLowerCase() === "p" && game.powers) verbs.powers("");
});
document.addEventListener("pointermove", (e) => {
  if (!game || e.pointerType !== "mouse" || (e.target as Element).closest?.(".chart")) return;
  if (tipsOpen()) { tip.hidden = true; return; }
  const k = (e.target as Element).closest?.<SVGElement>("[data-hex]")?.dataset.hex, x = k && game.sites[k], spot = k && !R.hidden(game, ME, k) && game.map.hexes[k].spot;
  if (!k || (!x && !spot)) { tip.hidden = true; return; }
  tip.innerHTML = x ? `<b>${x.name}</b><span>${x.owner < 0 ? "Free" : x.owner === ME ? "Your" : esc(shortName(game.players[x.owner]))} ${TIER[x.tier]}, ${barWord(x)}</span>${landWords(x) ? `<span>${landWords(x)}</span>` : ""}` : `<b>Unclaimed ${TYPE[(spot as Spot).type]}</b>${landWords(spot as Spot) ? `<span>${landWords(spot as Spot)}</span>` : ""}<span>${esc(whyNot(game, ME, { type: "found", site: k }) ?? `Found for ${R.foundingCost(game, ME, k)} materials`)}</span>`;
  tip.hidden = false;
  tip.style.left = `${Math.min(e.clientX + 16, innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${Math.min(e.clientY + 18, innerHeight - tip.offsetHeight - 8)}px`;
});

// Rest the pointer on a site and its quick label becomes a full tooltip you can move into.
let rest = 0;
document.addEventListener("pointermove", (e) => {
  clearTimeout(rest);
  const h = (e.target as Element).closest?.<SVGElement>(".hits [data-hex], .live [data-army]");
  if (!game || !h || e.pointerType !== "mouse" || army !== null || tipsOpen()) return;
  rest = window.setTimeout(() => {
    if (!game || !h.isConnected || army !== null || tipsOpen()) return;
    const k = h.dataset.hex;
    h.dataset.tip = h.dataset.army ? `army:${h.dataset.army}` : game.sites[k!] ? `site:${k}` : game.map.hexes[k!].spot ? `spot:${k}` : "";
    if (h.dataset.tip) { tip.hidden = true; openTip(h); }
    delete h.dataset.tip;
  }, 650);
});
startTips(() => game, follow, () => { if (tut && !$("dialog", layer) && tut.lesson.steps[tut.step].done?.(context())) { settle(); coach(); } });

hot?.snapshot?.(() => (tut ? { lesson: tut.lesson.id } : game ? { v: 1, game, news } : null));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
