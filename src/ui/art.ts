import type { Site, SiteType } from "../engine/types.ts";

/** All drawing is inline SVG around (0,0), roughly 60 units across. The ground line sits at y = 12. */
const INK = "#3a1a24";
const pal = (x: number, y: number, h: number) =>
  `<path d="M${x} ${y}q${h * 0.12} ${-h * 0.5} 0 ${-h}" stroke="#7a4a24" stroke-width="2.4" fill="none"/>` +
  [[-1, -0.1], [-0.8, -0.5], [1, -0.1], [0.8, -0.5], [0.05, -0.75]].map(([a, b]) =>
    `<path d="M${x} ${y - h}q${a * h * 0.4} ${b * h * 0.55 - 2} ${a * h * 0.62} ${b * h * 0.3 + 3}q${-a * h * 0.3} ${-1} ${-a * h * 0.62} ${-b * h * 0.3 - 3}" fill="#3f7a3a"/>`).join("");
const tent = (x: number, y: number, s: number, c = "#f6e6c8") =>
  `<path d="M${x - 8 * s} ${y}L${x} ${y - 11 * s}L${x + 8 * s} ${y}z" fill="${c}" stroke="${INK}" stroke-width="1"/><path d="M${x} ${y - 11 * s}L${x - 2 * s} ${y}h${4 * s}z" fill="${INK}"/>`;
const house = (x: number, y: number, w: number, h: number, c = "#f3dcae") =>
  `<path d="M${x} ${y}v${-h}h${w}v${h}z" fill="${c}" stroke="${INK}" stroke-width="1"/><path d="M${x + w} ${y}v${-h}l3 -2v${h}z" fill="#b98350" stroke="${INK}" stroke-width=".8"/><path d="M${x} ${y - h}l3 -2h${w}l-3 2z" fill="#fff0cf" stroke="${INK}" stroke-width=".8"/><rect x="${x + w / 2 - 1.3}" y="${y - h * 0.55}" width="2.6" height="${h * 0.55}" fill="${INK}"/>`;

export const works: Record<SiteType, string> = {
  mine:
    `<path d="M-22 12Q-16 -9 -4 -12Q9 -14 20 12z" fill="#a4683c" stroke="${INK}"/><path d="M-4 -12Q9 -14 20 12H6Q4 -4 -4 -12z" fill="#7f4a2b"/>` +
    `<path d="M-11 12v-11q6 -7 12 0v11z" fill="#231016"/><path d="M-12 12v-12M2 12v-12M-14 0h18" stroke="#e8b878" stroke-width="2.2"/><path d="M8 12l5 -6l5 6z" fill="#d9c0a0" stroke="${INK}" stroke-width=".8"/>`,
  floodplain:
    `<path d="M-22 12L-15 -4H15L22 12z" fill="#5a4a2a" stroke="${INK}"/>` +
    [-13, -6.5, 0, 6.5, 13].map((x) => `<path d="M${x * 1.3} 11L${x} -3" stroke="#8cab3f" stroke-width="3.4"/><path d="M${x * 1.3} 11L${x} -3" stroke="#d7d76a" stroke-width="1.2" stroke-dasharray="2 2"/>`).join(""),
  canal:
    `<path d="M-22 12L-16 0H16L22 12z" fill="#7d9a45" stroke="${INK}"/><path d="M-5 12L-3 0H4L7 12z" fill="#4fb0b5"/>` +
    `<path d="M-14 5L-9 -13L-5 5M-9 -13" stroke="#6b3f22" stroke-width="2.2" fill="none"/><path d="M-20 -7L10 -16" stroke="#6b3f22" stroke-width="2.2"/><path d="M10 -16V-4" stroke="${INK}" stroke-width=".9"/><path d="M6.5 -4h7l-1.5 6h-4z" fill="#c67a3c" stroke="${INK}" stroke-width=".9"/><circle cx="-20" cy="-6" r="3.2" fill="#8b6a4a" stroke="${INK}" stroke-width=".8"/>`,
  oasis:
    `<ellipse cx="0" cy="7" rx="21" ry="7.5" fill="#7da24a" stroke="${INK}"/><ellipse cx="2" cy="8" rx="13" ry="4.2" fill="#4fb0b5"/><path d="M-6 7.500h7M4 9.500h6" stroke="#d6f3ec" stroke-width="1"/>` +
    pal(-12, 6, 22) + pal(12, 4, 17),
};

function city(dim: boolean, wreck: boolean): string {
  if (wreck) return `<g><path d="M-26 13L-23 2l5 3l3 -9l5 7l4 -13l6 10l5 -6l4 9l6 -4l8 14z" fill="#8f7f78" stroke="${INK}"/><path d="M-12 13v-7h5v7M6 13v-9h5v9" fill="${INK}"/><path d="M-20 13l4 -4l5 4M12 13l5 -5l5 5" fill="#6d5d58" stroke="${INK}" stroke-width=".8"/></g>`;
  const wall = dim ? "#c4aaa0" : "#fbe9c4", shade = dim ? "#8d7068" : "#c98f55", gold = dim ? "#9b8a7a" : "#f7c62f", door = "#5b1f4f";
  const step = (w: number, y: number, h: number) =>
    `<path d="M${-w} ${y}v${-h}h${2 * w}v${h}z" fill="${wall}" stroke="${INK}"/><path d="M${w * 0.35} ${y}v${-h}h${w * 0.65}v${h}z" fill="${shade}" opacity=".55"/>`;
  const tower = (x: number) =>
    `<path d="M${x - 4} 13v-25h8v25z" fill="${wall}" stroke="${INK}"/><path d="M${x + 1} 13v-25h3v25z" fill="${shade}" opacity=".6"/><path d="M${x - 5} -12h10l-1.5 -3h-7z" fill="${door}"/><path d="M${x - 4} -15q4 -8 8 0z" fill="${gold}" stroke="${INK}" stroke-width=".8"/>`;
  return `${tower(-22)}${tower(22)}${step(19, 13, 11)}${step(14, 2, 9)}${step(9, -7, 8)}` +
    `<path d="M-6 -15q0 -9 6 -14q6 5 6 14z" fill="${gold}" stroke="${INK}"/><path d="M0 -29v-6" stroke="${INK}" stroke-width="1.3"/><path d="M0 -35l7 2.200l-7 2.300z" fill="${door}"/>` +
    `<path d="M-4 13v-8q4 -5 8 0v8z" fill="${door}"/>` + [-13, -9, 9, 13].map((x) => `<rect x="${x - 1}" y="5" width="2" height="4" fill="${door}"/>`).join("");
}
const community = (type: SiteType, flag: string) =>
  `<path d="M-24 9L-20 -2H20L24 9V15H-24z" fill="#d9a86a" stroke="${INK}"/>` +
  `<g transform="translate(13 -3) scale(.42)">${works[type]}</g>` +
  house(-18, 6, 9, 9) + house(-7, 4, 10, 13, "#f8e5bd") + house(4, 9, 9, 8) +
  `<path d="M-24 15V8h4v2h4V8h4v2h4V8h4v2h8V8h4v2h4V8h4v2h4V8h4v7z" fill="#efd09a" stroke="${INK}" stroke-width="1"/><path d="M-3.5 15v-5q3.5 -4 7 0v5z" fill="${INK}"/>` +
  `<path d="M-2 -9v-14" stroke="${INK}" stroke-width="1.4"/><path d="M-2 -23h11l-3 3.500l3 3.500h-11z" fill="${flag}" stroke="${INK}" stroke-width=".8"/>`;

export function siteArt(x: Site, flag: string): string {
  if (x.tier === "city") return city(x.lastPay === "forced" || x.lastPay === "unpaid" || x.defunded, x.wreck > 0);
  if (x.tier === "community") return community(x.type, flag);
  return works[x.type] + `<g transform="translate(-19 14)">${tent(0, 0, 0.62)}</g>` + `<g transform="translate(20 14)">${tent(0, 0, 0.5, flag)}</g>`;
}
export const smoke = `<g class="smoke" fill="#33222a"><circle cx="-4" cy="-19" r="4.5"/><circle cx="1" cy="-25" r="6"/><circle cx="8" cy="-31" r="7.5"/></g>`;
export const unrest = `<g transform="translate(21 -16)"><path d="M0 -9L9 7H-9z" fill="#d11f3a" stroke="#fff3da" stroke-width="1.6"/><path d="M0 -3.500v5" stroke="#fff3da" stroke-width="2.2"/><circle cx="0" cy="4.3" r="1.2" fill="#fff3da"/></g>`;
export const unpaidMark = `<g transform="translate(21 -16)"><circle r="7.5" fill="#f7c62f" stroke="${INK}" stroke-width="1.3"/><path d="M-6 6L6 -6" stroke="#b3122f" stroke-width="2.6"/></g>`;
export const good = (g: "grain" | "materials" | "gold" | "culture" | "ideas" | "faith") => {
  const p = {
    grain: `<path d="M8 15V4" stroke="#e9d36a" stroke-width="1.5"/><path d="M8 5q-4 -1 -4 -4q4 0 4 4q0 -4 4 -4q0 3 -4 4M8 9q-4 -1 -4 -4q4 0 4 4q0 -4 4 -4q0 3 -4 4M8 13q-4 -1 -4 -4q4 0 4 4q0 -4 4 -4q0 3 -4 4" fill="#e9d36a"/>`,
    materials: `<path d="M1 14V9h6v5zM8 14V9h7v5zM4 8V3h7v5z" fill="#d79a66"/>`,
    gold: `<circle cx="8" cy="8" r="6.5" fill="#f7c62f"/><circle cx="8" cy="8" r="3.5" fill="none" stroke="#8a5a10" stroke-width="1.3"/>`,
    faith: `<path d="M8 1.500C11 5 12.500 7 12.500 10A4.500 4.500 0 0 1 3.500 10C3.500 7 5 5 8 1.500z" fill="#9fd8e8"/><path d="M8 6.500C9.300 8 9.800 9 9.800 10.300A1.800 1.800 0 0 1 6.200 10.300C6.200 9 6.700 8 8 6.500z" fill="#fff3da"/>`,
    ideas: `<path d="M3 9.500h10q-.5 3.500 -4 4h-2q-3.500 -.5 -4 -4z" fill="#d79a66"/><path d="M12.500 10q2.500 -.3 2.500 -2.500" stroke="#d79a66" stroke-width="1.5" fill="none"/><path d="M4.500 9q-2 -3.500 1 -7.500q2.500 3.500 1 7.500z" fill="#f7c62f"/>`,
    culture: `<path d="M1 14h14v-3h-2V8h-2V5H9.500L8 1L6.5 5H5v3H3v3H1z" fill="#ff9db8"/>`,
  }[g];
  return `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true">${p}</svg>`;
};

/** The same miniature used on the board, set against its local landscape. */
export function panorama(site: Site, flag: string): string {
  const dry = site.type === "mine";
  const horizon = dry
    ? '<path fill="#924637" d="M0 85L50 38 67 49 90 20 129 66 164 74 280 73 355 25 400 55V98H0Z"/><path fill="#dc8246" d="M90 20L68 79 39 85ZM355 25L329 72 280 73Z"/>'
    : '<path fill="#258888" d="M0 73H400V98H0Z"/><path stroke="#ffdfa2" stroke-width="2" d="M48 78h62m-33 5h61m-71 4h18m181 -8h93m-80 6h61"/>';
  const houses = site.tier === "settlement" || site.wreck
    ? ""
    : [111,125,139,251,265,279].map((x, i) => house(x, 85, 13, 10 + (i * 7) % 16)).join("");
  return `<svg class="vista" viewBox="0 0 400 112" aria-hidden="true">
    <defs><linearGradient id="dawn" x2="0" y2="1"><stop stop-color="#cd6043"/><stop offset=".62" stop-color="#ffdb86"/></linearGradient></defs>
    <path fill="url(#dawn)" d="M0 0H400V112H0Z"/>
    <circle cx="116" cy="44" r="31" fill="#fff2b1"/><circle cx="116" cy="44" r="36" fill="none" stroke="#ffeabc"/>
    <path fill="#c16a49" d="M0 28L31 51 50 45 100 65 162 48 231 63 311 32 341 47 400 17V90H0Z"/>
    <path fill="#79404a" d="M0 42L79 71 142 62 214 73 267 57 311 64 400 39V81H0Z"/>
    ${horizon}
    <path fill="#e69e55" d="M0 78Q60 103 137 82T400 81V112H0Z"/>
    ${houses}
    <path fill="#ffce7a" d="M0 100Q184 68 400 99V112H0Z"/>
    <ellipse cx="215" cy="92" rx="89" ry="6" fill="#b36442"/>
    <g transform="translate(200 64) scale(2.12)">${siteArt(site, flag)}</g>
    <path fill="#432239" d="M0 76Q49 93 162 112H0ZM400 73Q369 95 257 112H400Z"/>
    <g style="filter:brightness(.45)">${pal(27,94,57)}${pal(61,101,38)}${pal(364,94,66)}${pal(326,103,43)}</g>
    <path fill="none" stroke="#572938" stroke-width="1.6" d="M250 21q5 -1 8 4q2 -6 8 -6m5 12q4 0 6 3q2 -5 7 -5"/>
  </svg>`;
}
