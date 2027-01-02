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
import { atlas, miniature, paint, resource } from "./valley.ts";
import { smoke, unpaidMark, unrest } from "./art.ts";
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

/** Static until a canal is dug. All variation depends only on hex coordinates. */
export function drawLand(s: GameState): string {
  const keys = Object.keys(s.map.hexes);
  const at = (k: HexKey) => `translate(${xy(k).map((v) => v.toFixed(1)).join(" ")})`;
  let detail = "";
  for (const k of keys) {
    const { terrain, spot } = s.map.hexes[k];
    if (spot) continue;
    const [x, y] = xy(k), choice = noise(k, 4);
    if (terrain === "mountain") detail += paint("ridge", 1.24, x, y - 4);
    else if (terrain === "hills") detail += paint("rocks", .8, x, y);
    else if (terrain === "river") {
      if (choice < .32) detail += paint("boat", .59, x, y);
    } else if (choice < .54) {
      const motif = choice < .035 ? "caravan" : choice < .16 ? "blossom" : choice < .26 ? "cypress" : "flowers";
      detail += paint(motif, motif === "caravan" ? .98 : .44 + noise(k, 5) * .49, x + 14 * noise(k) - 7, y);
    }
  }
  const aquifers = new Map<number, HexKey[]>();
  for (const k of keys) { const a = s.map.hexes[k].spot?.aquifer; if (a !== undefined) aquifers.set(a, [...(aquifers.get(a) ?? []), k]); }
  let water = "";
  for (const ks of aquifers.values()) {
    const pts = ks.map((k) => xy(k).join(" ")), d = `M${pts.join("L")}${pts.length > 2 ? "z" : ""}`;
    water += `<g fill="#58b3b8" stroke-linejoin="round" stroke-linecap="round"><path d="${d}" stroke="#58b3b8" stroke-width="72" opacity=".3"/><path d="${d}" fill="none" stroke="#1d7f88" stroke-width="2.2" stroke-dasharray="1 8"/></g>`;
  }
  // Place groves between hex centres, clear of site markers and armies.
  const banks = s.map.rivers.map((r) => r.slice(1).map((k, i) => {
    const [ax, ay] = xy(r[i]), [bx, by] = xy(k);
    const side = noise(k, 6) < .5 ? -1 : 1;
    return paint(i % 3 ? "palms" : "blossom", .44 + noise(k, 8) * .3,
      (ax + bx) / 2 + side * (by - ay) * .4, (ay + by) / 2 - side * (bx - ax) * .4 - 5);
  }).join("")).join("");
  const rivers = s.map.rivers.map((r) => {
    let d = curve(r);
    // Carry the two-player river through the manuscript margins to the frame.
    if (!s.map.wide && s.map.rivers.length === 2) {
      const [x, y] = xy(r[r.length - 1]), sign = Math.sign(y);
      d += `c${x * .6} ${sign * 52} ${-sign * 76} ${sign * 87} ${-sign * 48} ${sign * 180}`;
    }
    return `<path d="${d}" stroke="#718243" stroke-width="41" stroke-opacity=".56"/>
      <path d="${d}" stroke="#60452e" stroke-width="35"/>
      <path d="${d}" stroke="#e8bd66" stroke-width="33"/>
      <path d="${d}" stroke="url(#lapis)" stroke-width="30"/>
      <path d="${d}" class="current" stroke="#fff9ca" stroke-width="1.3" stroke-dasharray="8 28"/>`;
  }).join("");
  const canals = s.map.canals.map((c) => `<path d="${curve(c)}" stroke="#1d6f78" stroke-width="9"/><path d="${curve(c)}" stroke="#62c1c3" stroke-width="5"/>` +
    c.slice(1).map((k, i) => { const [ax, ay] = xy(c[i]), [bx, by] = xy(k), a = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
      return `<path transform="translate(${(ax + bx) / 2} ${(ay + by) / 2}) rotate(${a})" d="M-5 -7L4 0L-5 7" stroke="#0c4d56" stroke-width="3"/>`; }).join("")).join("");
  const grid = keys.map((k) => `<polygon points="${HEX}" transform="${at(k)}"/>`).join("");
  return `${atlas}
    <g>${water}</g>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">${canals}${rivers}</g>
    <g fill="none" class="hex-lines" stroke="#683b24">${grid}</g>
    <g>${detail}${banks}</g>`;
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
      pieces += `<g transform="${at(k)}">${ring(x)}${hot ? smoke : ""}<g transform="scale(${x.tier === "city" ? 1.12 : x.tier === "community" ? 1 : 0.94})">${miniature(x, c)}</g>` +
        `${troubled ? unrest : broke ? unpaidMark : ""}<g transform="translate(0 28)"><rect x="-17" y="-8" width="34" height="16" rx="3" fill="#2c0f2b"/><text y="4.5" class="num">${barWord(x)}</text></g>${landMarks(x)}${siegeMark(s, x)}${v.hints && !v.belief && x.owner === v.me && !troubled && !broke && !x.held && canBuild(s, v.me, x) ? roomMark : ""}</g>`;
      if (v.belief) faith += beliefMark(s, x, at(k));
    } else if (h.spot && !R.hidden(s, v.me, k)) {
      const can = v.foundMode && !["Must", "An en"].some((w) => foundWhy(s, v.me, k).startsWith(w));
      pieces += `<g transform="${at(k)}"><circle r="27" fill="#fff3da" fill-opacity="${can ? 0.64 : 0.30}" stroke="${can ? "#2c0f2b" : "#8a4f2a"}" stroke-width="${can ? 2.4 : 1.2}" stroke-dasharray="4 4"/><g transform="scale(.87) translate(0 1)" opacity="${can ? 1 : .7}">${resource(h.spot.type)}</g>${h.spot.poor ? `<path d="M-15 17L-7 9L-10 2L0 -2L-3 -11" fill="none" stroke="#6b3420" stroke-width="2.4"/>` : ""}${landMarks(h.spot)}</g>`;
    }
    if (v.digs?.has(k) && (k === v.selected || s.map.canals[v.digs.get(k)!].includes(v.selected ?? ""))) marks += `<g transform="${at(k)}"><polygon points="${INNER}" fill="#62c1c3" fill-opacity=".4" stroke="#1d6f78" stroke-width="2.5" stroke-dasharray="6 5"/></g>`;
    if (reach?.has(k) && k !== army!.hex) marks += `<g transform="${at(k)}"><polygon points="${INNER}" fill="#1fb5a5" fill-opacity=".28" stroke="#fff3da" stroke-width="2.5" stroke-dasharray="6 5"/></g>`;
    if (strike?.has(k)) marks += `<g transform="${at(k)}"><polygon points="${INNER}" fill="none" stroke="#c4102e" stroke-width="5"/></g>`;
    if (k === v.selected) marks += `<polygon points="${INNER}" transform="${at(k)}" fill="none" stroke="#2c0f2b" stroke-width="4"/><polygon points="${corners(S - 6.5)}" transform="${at(k)}" fill="none" stroke="#fff" stroke-width="2"/>`;
    if (a) {
      const mine = a.owner === v.me, sel = a.id === v.army, pos = x ? "translate(-21 -12)" : "translate(0 11) scale(1.22)";
      const label = `${mine ? "Your" : a.power !== undefined ? (a.power ? "The East" : "The West") : esc(s.players[a.owner].name)}: army, the ${a.name}, strength ${n1(R.strengthOf(s, a))}`;
      pieces += `<g transform="${at(k)}"><g transform="${pos}" class="army${mine && a.moves ? " ready" : ""}" data-army="${a.id}" role="button" tabindex="${mine ? 0 : -1}" aria-label="${label}"><circle r="17" fill="transparent"/>${paint("rider", x ? .53 : .77, 0, x ? -13 : -18)}<path d="${a.power !== undefined ? "M0 -19L19 0L0 19L-19 0z" : a.hired !== undefined ? "M-14 -12H14V10L0 15L-14 10z" : "M-14 -12H14V2Q13 10 0 14Q-13 10 -14 2z"}" fill="${mapColour(a.owner)}" stroke="${sel ? "#fff" : "#fff3da"}" stroke-width="${sel ? 3.4 : 1.8}"/><text y="4" class="str">${n1(R.strengthOf(s, a))}</text></g></g>`;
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
