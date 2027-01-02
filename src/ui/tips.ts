import type { GameState } from "../engine/types.ts";
import { lookUp, names, TERMS } from "./glossary.ts";

/** Links names and terms in whatever is on screen, and runs the nested tooltips behind them. */
let game: () => GameState | null = () => null;
let opened: () => void = () => {};

const SKIP = "svg, button, select, option, .chart, .race .track, [data-tip], .coach small";
const BLOCK = "p, li, tr, h1, h2, h3, .row, .cap, small, section, div";
const safe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const termList = Object.entries(TERMS);

export function enrich(root: Element | null, not = "") {
  if (!root) return;
  const s = game(), known = s ? names(s) : new Map<string, string>();
  const nouns = [...known.keys()].sort((a, b) => b.length - a.length).map(safe);
  const terms = [...termList].sort((a, b) => b[1].words.length - a[1].words.length);
  // Longer names win over the words inside them; "free City" wins over "City".
  const order = [terms.find(([id]) => id === "secede")!, ...terms.filter(([id]) => id !== "secede")];
  const re = new RegExp(`\\b(?:(${nouns.join("|") || "(?!)"})|${order.map(([, t]) => `(${t.words})`).join("|")})\\b`, "g");
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), found: Text[] = [];
  while (walk.nextNode()) { const n = walk.currentNode as Text; if (n.data.trim() && !n.parentElement!.closest(SKIP)) found.push(n); }
  const seen = new Map<Element, Set<string>>();
  for (const n of found) {
    const block = n.parentElement!.closest(BLOCK) ?? root, used = seen.get(block) ?? new Set<string>();
    seen.set(block, used);
    const out = document.createDocumentFragment();
    let at = 0;
    for (const m of n.data.matchAll(re)) {
      const noun = m[1], i = m.findIndex((v, j) => j > 1 && v !== undefined);
      const key = noun ? known.get(noun)! : `term:${order[i - 2][0]}`;
      // A term is marked once in each paragraph. Names are always links.
      if (key === not || (!noun && used.has(key))) continue;
      used.add(key);
      const e = document.createElement("span");
      e.className = noun ? "ref" : "term"; e.dataset.tip = key; e.tabIndex = 0; e.setAttribute("role", noun ? "link" : "button"); e.textContent = m[0];
      out.append(n.data.slice(at, m.index), e);
      at = m.index + m[0].length;
    }
    if (at) { out.append(n.data.slice(at)); n.replaceWith(out); }
  }
}

// ---------- the stack ----------
interface Open { el: HTMLElement; from: Element; key: string; pinned: boolean }
const stack: Open[] = [];
let openTimer = 0, closeTimer = 0;
export const tipsOpen = () => stack.length;
export function closeTips(down = 0) {
  clearTimeout(openTimer); clearTimeout(closeTimer);
  while (stack.length > down) stack.pop()!.el.remove();
}
/** How many tooltips deep an element sits. */
const depth = (t: Element | null) => { const box = t?.closest(".tip"); return box ? stack.findIndex((o) => o.el === box) + 1 : 0; };

export function openTip(from: Element, pinned = false) {
  const key = (from as HTMLElement).dataset.tip ?? "", d = depth(from), now = stack[d];
  if (now?.from === from) { if (pinned && !now.pinned) { now.pinned = true; now.el.classList.add("pinned"); } return; }
  const t = lookUp(game(), key);
  if (!t) return;
  closeTips(d);
  const el = document.createElement("div");
  el.className = `tip${pinned ? " pinned" : ""}`; el.setAttribute("role", "tooltip");
  el.innerHTML = `<h3>${t.title}</h3>${t.body}`;
  // A dialog covers everything outside it, so its tooltips live inside it.
  (document.querySelector("dialog[open]") ?? document.body).append(el);
  stack.push({ el, from, key, pinned });
  for (const part of [...el.children].slice(1)) enrich(part, key);
  const a = from.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, gap = 5;
  const below = a.bottom + gap + h <= innerHeight - 6 || a.top - gap - h < 6;
  el.style.left = `${Math.max(6, Math.min(a.left - 10, innerWidth - w - 6))}px`;
  el.style.top = `${below ? Math.max(6, Math.min(a.bottom + gap, innerHeight - h - 6)) : a.top - gap - h}px`;
  opened();
}

/** `follow` is called when a name is clicked. */
export function startTips(getGame: () => GameState | null, follow: (key: string) => void, onOpen: () => void) {
  game = getGame; opened = onOpen;
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const t = e.target as Element, on = t.closest?.("[data-tip]") ?? null, d = depth(t);
    clearTimeout(openTimer);
    if (on) openTimer = window.setTimeout(() => on.isConnected && openTip(on), stack.length ? 160 : 300);
    // Keep what the pointer is in, and what it came from. Let the rest go after a moment.
    const keep = on && stack[d]?.from === on ? d + 1 : d;
    clearTimeout(closeTimer);
    if (stack.length > keep) closeTimer = window.setTimeout(() => { let n = stack.length; while (n > keep && !stack[n - 1].pinned) n--; closeTips(n); }, 380);
  });
  document.addEventListener("click", (e) => {
    const t = e.target as Element, on = t.closest<HTMLElement>("[data-tip]");
    if (on && !on.matches("button")) {
      e.stopPropagation();
      if (/^(site|army|people|creed|power):/.test(on.dataset.tip!) && !on.closest(".live")) { const k = on.dataset.tip!; closeTips(); follow(k); } else openTip(on, true);
      return;
    }
    const d = depth(t);
    if (stack.length > d) closeTips(d);
  }, true);
  document.addEventListener("keydown", (e) => {
    const t = e.target as Element;
    if (e.key === "Escape" && stack.length) {
      e.preventDefault(); e.stopPropagation();
      const top = stack[stack.length - 1];
      closeTips(stack.length - 1); (top.from as HTMLElement).focus?.();
    } else if ((e.key === "Enter" || e.key === " ") && t.matches?.("[data-tip]:not(button)")) {
      e.preventDefault(); e.stopPropagation();
      const link = t.matches(".ref");
      t.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      if (!link) stack[stack.length - 1]?.el.querySelector<HTMLElement>("[data-tip]")?.focus();
    }
  }, true);
  addEventListener("scroll", (e) => { if (stack.length && !(e.target as Element).closest?.(".tip")) closeTips(); }, true);
}
