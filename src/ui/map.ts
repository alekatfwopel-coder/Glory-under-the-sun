import { preaching } from "../engine/faith.ts";
import { canBuild } from "./todo.ts";
import { CONFIG as C } from "../config.ts";
import { whyNot } from "../engine/game.ts";
import { centre, parse } from "../engine/hex.ts";
import * as R from "../engine/rules.ts";
import type { GameState, HexKey, Site } from "../engine/types.ts";
import { MAP_COLOURS, mapColour } from "./colours.ts";
import { landWords, marks as landMarks } from "./land.ts";
import { habitsOf } from "../engine/effects.ts";
import * as F from "../engine/formulas.ts";
import { siteArt, smoke, unpaidMark, unrest, works } from "./art.ts";
import { barWord, esc, n1, TIER, TYPE } from "./text.ts";

const S = 42;
export const BAR_COLOURS = { settlement: "#3b2620", community: "#cf2350", city: "#f7c62f" };
export const xy = (k: HexKey) => { const [x, y] = centre(k); return [x * S, y * S] as const; };
const corners = (r: number) => Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 180) * (60 * i - 30);
  return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`;
}).join(" ");
const HEX = corners(S), INNER = corners(S - 3);
const noise = (k: HexKey, i = 0) => { const [q, r] = parse(k); const v = Math.sin(q * 127.1 + r * 311.7 + i * 74.7) * 43758.5; return v - Math.floor(v); };

/** A smooth line through hex centres. */
function curve(keys: HexKey[]): string {
  const p = keys.map(xy);
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)];
    d += `C${b[0] + (c[0] - a[0]) / 6} ${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6} ${c[1] - (e[1] - b[1]) / 6} ${c[0]} ${c[1]}`;
  }
  return d;
}
function arc(r: number, share: number): string {
  if (share <= 0) return "";
  const a = Math.min(0.9999, share) * Math.PI * 2;
  return `M0 ${-r}A${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${r * Math.sin(a)} ${-r * Math.cos(a)}`;
}

// Reuse the etched details across the map, including on eight-player boards.
const atlas = `<defs>
  <linearGradient id="sunlight" x2=".6" y2="1">
    <stop stop-color="#ffefa9" stop-opacity=".4"/>
    <stop offset=".48" stop-color="#ffdd89" stop-opacity=".1"/>
    <stop offset="1" stop-color="#ac4625" stop-opacity=".21"/>
  </linearGradient>
  <g id="ridge" stroke-linejoin="round">
    <path fill="#894130" opacity=".4" d="M-35 18Q-18 28 18 25L36 17 5 2Z"/>
    <path fill="#df8748" stroke="#723329" stroke-width="1.6" d="M-35 16L-18 -20 -8 -7 5 -30 17 -12 21 -14 35 17 15 20 -3 17 -12 22Z"/>
    <path fill="#813c36" d="M-18 -20L-8 -7 -15 8ZM5 -30L17 -12 13 -2 20 13 8 7 2 -8ZM21 -14L35 17 28 13Z"/>
    <path fill="#ffcf81" d="M-35 16L-18 -20 -24 2 -25 -1ZM5 -30L-13 12 -4 0 -6 9 2 -8 6 -4Z"/>
    <path stroke="#6e342c" stroke-width="1.3" fill="none" d="M-29 15l6 -9m-2 10l5 -7m8 9L-2 6m-5 11l4 -5m12 -8l5 10m-4 -3l2 5m8 -15l6 13m-4 -3l2 5"/>
  </g>
  <g id="dune">
    <path fill="#c57b3e" opacity=".5" d="M-24 6Q-7 -11 7 -3L24 5Q3 0 -4 5L1 -2Q-8 -4 -24 6"/>
    <path fill="none" stroke="#fff0b8" stroke-width="2" d="M-24 6Q-7 -11 7 -3L24 5"/>
    <path stroke="#b57342" stroke-linecap="round" d="M-7 11h4m4 -1h9m4 2h2m-36 -12h2m1 -4h4"/>
  </g>
</defs>`;

/** Land never changes during a match, so it is drawn once. */
export function drawLand(s: GameState): string {
  const keys = Object.keys(s.map.hexes);
  const at = (k: HexKey) => `translate(${xy(k).map((v) => v.toFixed(1)).join(" ")})`;
  const sands = ["#f0cb8a", "#ebba73", "#f6d696", "#edc27a"];
  let base = "", detail = "";
  for (const k of keys) {
    const t = s.map.hexes[k].terrain;
    const fill = t === "river" ? "#a8bc79" : t === "hills" ? "#d59a5c" : t === "mountain" ? "#c98a56" : sands[Math.floor(noise(k) * 4)];
    base += `<polygon points="${HEX}" transform="${at(k)}" fill="${fill}" stroke="${fill}"/>`;
    if (t === "sand" && (!s.map.hexes[k].spot || s.map.hexes[k].spot.poor)) {
      const y = Math.round(noise(k, 2) * 18 - 9);
      const size = (.48 + noise(k, 1) * .55).toFixed(2);
      detail += `<g transform="${at(k)} translate(0 ${y}) scale(${size})" opacity=".72"><use href="#dune"/>${noise(k, 3) > .55 ? '<use href="#dune" transform="translate(-7 -12) scale(.55)"/>' : ""}</g>`;
    }
    if (t === "mountain") detail += `<use href="#ridge" transform="${at(k)}"/>`;
    if (t === "hills" && !s.map.hexes[k].spot) detail += `<path transform="${at(k)}" d="M-24 10q10 -18 22 0q8 -12 20 0" fill="none" stroke="#9b5c33" stroke-width="2"/>`;
  }
  const aquifers = new Map<number, HexKey[]>();
  for (const k of keys) { const a = s.map.hexes[k].spot?.aquifer; if (a !== undefined) aquifers.set(a, [...(aquifers.get(a) ?? []), k]); }
  let water = "";
  for (const ks of aquifers.values()) {
    const pts = ks.map((k) => xy(k).join(" ")), d = `M${pts.join("L")}${pts.length > 2 ? "z" : ""}`;
    water += `<g fill="#58b3b8" stroke-linejoin="round" stroke-linecap="round"><path d="${d}" stroke="#58b3b8" stroke-width="72" opacity=".3"/><path d="${d}" fill="none" stroke="#1d7f88" stroke-width="2.2" stroke-dasharray="1 8"/></g>`;
  }
  const rivers = s.map.rivers.map((r) => {
    const d = curve(r);
    return `<path d="${d}" stroke="#65814b" stroke-width="31" stroke-opacity=".55"/><path d="${d}" stroke="#456d55" stroke-width="24"/><path d="${d}" stroke="#ffdc91" stroke-width="20"/><path d="${d}" stroke="#135473" stroke-width="17"/><path d="${d}" stroke="#209eac" stroke-width="11"/><path d="${d}" class="current" stroke="#bfece4" stroke-width="1.5" stroke-dasharray="14 22"/>`;
  }).join("");
  const canals = s.map.canals.map((c) => `<path d="${curve(c)}" stroke="#1d6f78" stroke-width="9"/><path d="${curve(c)}" stroke="#62c1c3" stroke-width="5"/>` +
    c.slice(1).map((k, i) => { const [ax, ay] = xy(c[i]), [bx, by] = xy(k), a = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
      return `<path transform="translate(${(ax + bx) / 2} ${(ay + by) / 2}) rotate(${a})" d="M-5 -7L4 0L-5 7" stroke="#0c4d56" stroke-width="3"/>`; }).join("")).join("");
  const grid = keys.map((k) => `<polygon points="${HEX}" transform="${at(k)}"/>`).join("");
  return `${atlas}<g>${base}</g><g fill="url(#sunlight)">${grid}</g><g>${water}</g><g>${detail}</g><g fill="none" stroke-linecap="round" stroke-linejoin="round">${canals}${rivers}</g><g fill="none" stroke="#8a4f2a" stroke-opacity=".28">${grid}</g>`;
}
export function viewBox(s: GameState): string {
  if (s.map.wide) { const w = Math.sqrt(3) * S * (s.map.wide.w + 0.6), h = 1.5 * S * s.map.wide.h + S + 6; return `${-w} ${-h} ${2 * w} ${2 * h}`; }
  const w = Math.sqrt(3) * S * (s.map.radius + 0.6), h = 1.5 * S * s.map.radius + S + 6;
  return `${-w} ${-h} ${2 * w} ${2 * h}`;
}

export interface View { selected: HexKey | null; army: number | null; me: number; foundMode: boolean; /** Show what each place believes. */ belief?: boolean; /** Mark places with room for a building. */ hints?: boolean; /** Where canals could be dug on, and which. */ digs?: Map<HexKey, number> }

const ring = (x: Site) => {
  const r = 32, c = BAR_COLOURS[x.tier];
  const gate = x.tier === "city" ? "" : `<path d="M0 ${-r - 4}V${-r + 4}" transform="rotate(${C.advance.minimumBar * 3.6})" stroke="#fff3da" stroke-width="2.2"/>`;
  return `<circle r="${r}" fill="#fff3da" fill-opacity=".38" stroke="#fff3da" stroke-width="5.5"/><path d="${arc(r, x.bar / 100)}" fill="none" stroke="${c}" stroke-width="5.5"/>${gate}` +
    (x.debt > 0 ? `<path d="${arc(r - 5.2, x.debt / 100)}" fill="none" stroke="${x.tier === "community" ? BAR_COLOURS.settlement : BAR_COLOURS.community}" stroke-width="3.2" stroke-dasharray="2.5 1.8"/>` : "");
};

/** A besieged place's stores under its name, and how long a new conquest must be held. */
const siegeMark = (s: GameState, x: Site) => {
  const shut = R.besiegers(s, x.key).length > 0, st = x.stores ?? 1;
  return (shut ? `<circle r="38.5" fill="none" stroke="#c4102e" stroke-width="3.4" stroke-dasharray="5 4"/>` : "") + (shut || st < 0.995 ? `<g transform="translate(-17 37.5)"><rect width="34" height="5" rx="2" fill="#2c0f2b"/><rect x="1" y="1" width="${(32 * st).toFixed(1)}" height="3" fill="${st > 0.5 ? "#8fe0b5" : st > 0.2 ? "#f7c62f" : "#ff6a55"}"/></g>` : "") +
    (x.held ? `<g transform="translate(23 -25)"><circle r="9" fill="#fff3da" stroke="#2c0f2b" stroke-width="1.6"/><text y="4.5" style="fill:#2c0f2b" class="num">${x.held.left}</text></g>` : "");
};

/** A hammer: there is room for a building here, and something to put in it. */
const roomMark = `<g transform="translate(23 -24)"><circle r="9.5" fill="#f7c62f" stroke="#2c0f2b" stroke-width="1.6"/><path d="M-1.4 -1V6H1.4V-1zM-5.5 -5.5H4L6 -3.5V-1H-5.5z" fill="#2c0f2b"/></g>`;

/** The belief map: a creed has its founder's colour, an old god none, and a ring fills as a creed wins a place over. */
function beliefMark(s: GameState, x: Site, at: string): string {
  if (x.tier === "settlement" || x.wreck || !s.creeds) return "";
  const c = x.creed === undefined ? null : s.creeds[x.creed], next = preaching(s, x).sort((a, b) => (x.belief?.[b.creed] ?? 0) - (x.belief?.[a.creed] ?? 0))[0];
  const drop = "M0 -11C5 -4 8 0 8 4A8 8 0 0 1 -8 4C-8 0 -5 -4 0 -11z", seat = c?.site === x.key;
  return `<g transform="${at}"><circle r="24" fill="#fff3da" stroke="${next ? "#cdb58e" : c ? MAP_COLOURS[c.by] : "#8a6a4a"}" stroke-width="5"/>${next ? `<path d="${arc(24, (x.belief?.[next.creed] ?? 0) / 100)}" fill="none" stroke="${MAP_COLOURS[s.creeds[next.creed].by]}" stroke-width="5"/>` : ""}<g transform="translate(0 1) scale(1.35)"><path d="${drop}" fill="${c ? MAP_COLOURS[c.by] : "none"}" stroke="${c ? "none" : "#8a6a4a"}" stroke-width="1.6"/>${seat ? `<circle cy="4" r="2.6" fill="#fff3da"/>` : ""}</g></g>`;
}
/** Lines from each believing place to those its creed is winning over. */
function preachers(s: GameState): string {
  return Object.values(s.sites).flatMap((x) => preaching(s, x).map((h) => {
    const [ax, ay] = xy(h.from.key), [bx, by] = xy(x.key), d = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / d, uy = (by - ay) / d, ex = bx - ux * 30, ey = by - uy * 30, c = MAP_COLOURS[s.creeds![h.creed].by];
    return `<g fill="none" stroke-linecap="round"><path d="M${ax.toFixed(1)} ${ay.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}" stroke="#fff3da" stroke-width="8"/><path d="M${ax.toFixed(1)} ${ay.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}" stroke="${c}" stroke-width="4" stroke-dasharray="2 8"/></g><path transform="translate(${ex.toFixed(1)} ${ey.toFixed(1)}) rotate(${((Math.atan2(uy, ux) * 180) / Math.PI).toFixed(1)})" d="M4 0L-9 -7V7z" fill="${c}" stroke="#fff3da" stroke-width="1.5"/>`;
  })).join("");
}

export function drawPieces(s: GameState, v: View): string {
  const at = (k: HexKey) => `translate(${xy(k).map((n) => n.toFixed(1)).join(" ")})`;
  let faith = "", land = "", stains = "", pieces = "", marks = "", hits = "";
  const army = s.armies.find((a) => a.id === v.army && a.owner === v.me);
  const reach = army ? R.reachable(s, army) : null, strike = army ? R.targets(s, army) : null;

  for (const [k, h] of Object.entries(s.map.hexes)) {
    const x = s.sites[k], a = R.armyAt(s, k);
    if (x) {
      const c = mapColour(x.owner);
      land += `<polygon points="${INNER}" transform="${at(k)}" fill="${c}" fill-opacity=".34" stroke="${c}" stroke-width="4.5" stroke-linejoin="round"/>`;
      const cut = R.pollutionCut(s, k);
      if (cut > 0.01) stains += `<g transform="${at(k)}" opacity="${(0.25 + cut * 0.7).toFixed(2)}"><ellipse cx="-14" cy="16" rx="19" ry="9" fill="#3b2620"/><ellipse cx="15" cy="-14" rx="16" ry="8" fill="#3b2620"/><ellipse cx="10" cy="21" rx="14" ry="6" fill="#3b2620"/></g>`;
      const hot = R.extractionIn(x) > F.foulsFrom(x, habitsOf(s, x.owner)) && x.type !== "oasis";
      const troubled = x.trouble > 0, broke = x.owner === v.me ? x.lastPay === "forced" || x.lastPay === "unpaid" || x.defunded : false;
      pieces += `<g transform="${at(k)}">${ring(x)}${hot ? smoke : ""}<g transform="scale(${x.tier === "city" ? 1.12 : x.tier === "community" ? 1 : 0.94})">${siteArt(x, mapColour(x.owner))}</g>` +
        `${troubled ? unrest : broke ? unpaidMark : ""}<g transform="translate(0 28)"><rect x="-17" y="-8" width="34" height="16" rx="3" fill="#2c0f2b"/><text y="4.5" class="num">${barWord(x)}</text></g>${landMarks(x)}${siegeMark(s, x)}${v.hints && !v.belief && x.owner === v.me && !troubled && !broke && !x.held && canBuild(s, v.me, x) ? roomMark : ""}</g>`;
      if (v.belief) faith += beliefMark(s, x, at(k));
    } else if (h.spot && !R.hidden(s, v.me, k)) {
      const can = v.foundMode && !["Must", "An en"].some((w) => foundWhy(s, v.me, k).startsWith(w));
      pieces += `<g transform="${at(k)}"><circle r="27" fill="#fff3da" fill-opacity="${can ? 0.75 : 0.28}" stroke="${can ? "#2c0f2b" : "#8a4f2a"}" stroke-width="${can ? 2.4 : 1.2}" stroke-dasharray="4 4"/><g transform="scale(.8) translate(0 1)" opacity="${can ? 1 : 0.62}">${works[h.spot.type]}</g>${h.spot.poor ? `<path d="M-15 17L-7 9L-10 2L0 -2L-3 -11" fill="none" stroke="#6b3420" stroke-width="2.4"/>` : ""}${landMarks(h.spot)}</g>`;
    }
    if (v.digs?.has(k) && (k === v.selected || s.map.canals[v.digs.get(k)!].includes(v.selected ?? ""))) marks += `<g transform="${at(k)}"><polygon points="${INNER}" fill="#62c1c3" fill-opacity=".4" stroke="#1d6f78" stroke-width="2.5" stroke-dasharray="6 5"/></g>`;
    if (reach?.has(k) && k !== army!.hex) marks += `<g transform="${at(k)}"><polygon points="${INNER}" fill="#1fb5a5" fill-opacity=".28" stroke="#fff3da" stroke-width="2.5" stroke-dasharray="6 5"/></g>`;
    if (strike?.has(k)) marks += `<g transform="${at(k)}"><polygon points="${INNER}" fill="none" stroke="#c4102e" stroke-width="5"/></g>`;
    if (k === v.selected) marks += `<polygon points="${INNER}" transform="${at(k)}" fill="none" stroke="#2c0f2b" stroke-width="4"/><polygon points="${corners(S - 6.5)}" transform="${at(k)}" fill="none" stroke="#fff" stroke-width="2"/>`;
    if (a) {
      const mine = a.owner === v.me, sel = a.id === v.army, pos = x ? "translate(-21 -17)" : "scale(1.5)";
      const label = `${mine ? "Your" : a.power !== undefined ? (a.power ? "The East" : "The West") : esc(s.players[a.owner].name)}: army, the ${a.name}, strength ${n1(R.strengthOf(s, a))}`;
      pieces += `<g transform="${at(k)}"><g transform="${pos}" class="army${mine && a.moves ? " ready" : ""}" data-army="${a.id}" role="button" tabindex="${mine ? 0 : -1}" aria-label="${label}"><circle r="17" fill="transparent"/><path d="${a.power !== undefined ? "M0 -19L19 0L0 19L-19 0z" : a.hired !== undefined ? "M-14 -12H14V10L0 15L-14 10z" : "M-14 -12H14V2Q13 10 0 14Q-13 10 -14 2z"}" fill="${mapColour(a.owner)}" stroke="${sel ? "#fff" : "#fff3da"}" stroke-width="${sel ? 3.4 : 1.8}"/><text y="4" class="str">${n1(R.strengthOf(s, a))}</text></g></g>`;
    }
    const seen = h.spot && !R.hidden(s, v.me, k);
    const what = x ? `${x.name}, ${x.owner < 0 ? (R.powerOf(x.owner) === null ? "free" : R.powerOf(x.owner) ? "held by the East," : "held by the West,") : s.players[x.owner].name + ","} ${TIER[x.tier]}, ${barWord(x)}${landWords(x) ? `, ${landWords(x)}` : ""}${R.besiegers(s, k).length ? `, besieged, stores at ${n1(100 * (x.stores ?? 1))}%` : ""}${x.held ? `, hold for ${x.held.left} more turns` : ""}` : seen ? `Unclaimed ${TYPE[h.spot!.type]}${landWords(h.spot!) ? `, ${landWords(h.spot!)}` : ""}` : h.terrain;
    const useful = x || v.digs?.has(k) || seen || reach?.has(k) || strike?.has(k);
    hits += `<polygon points="${HEX}" transform="${at(k)}" data-hex="${k}"${useful ? ` role="button" tabindex="0" aria-label="${esc(what)}"` : ""}/>`;
  }
  // Click targets lie under the pieces' badges, but the pieces ignore the pointer except armies.
  return `<g>${land}${stains}</g><g class="marks">${marks}</g><g class="hits">${hits}</g><g class="pieces">${pieces}</g><g class="pieces">${v.belief ? preachers(s) + faith : ""}</g>`;
}
const foundWhy = (s: GameState, p: number, k: HexKey) => whyNot(s, p, { type: "found", site: k }) ?? "";
