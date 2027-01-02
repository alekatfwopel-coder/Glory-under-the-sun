import type { Site, SiteType } from "../engine/types.ts";
import { siteArt } from "./art.ts";
import mine from "./valley/mine.webp?inline";
import fields from "./valley/fields.webp?inline";
import canal from "./valley/canal.webp?inline";
import oasis from "./valley/oasis.webp?inline";
import camp from "./valley/camp.webp?inline";
import village from "./valley/village.webp?inline";
import city from "./valley/city.webp?inline";
import rider from "./valley/rider.webp?inline";
import ridge from "./valley/ridge.webp?inline";
import palms from "./valley/palms.webp?inline";
import blossom from "./valley/blossom.webp?inline";
import flowers from "./valley/flowers.webp?inline";
import caravan from "./valley/caravan.webp?inline";
import boat from "./valley/boat.webp?inline";
import cypress from "./valley/cypress.webp?inline";
import rocks from "./valley/rocks.webp?inline";

const paintings = { mine, fields, canal, oasis, camp, village, city, rider, ridge, palms, blossom, flowers, caravan, boat, cypress, rocks };
type Motif = keyof typeof paintings;

// Keep the embedded images out of the markup redrawn after each action.
export const atlas = `<defs>
  <pattern id="lapis" patternUnits="userSpaceOnUse" width="39" height="21">
    <rect width="39" height="21" fill="#243f98"/>
    <path d="M0 4q5 -3 10 0t10 0m3 9q4 -3 8 0t8 0M4 17q4 -3 9 0" fill="none" stroke="#ffdda0" stroke-width=".85"/>
  </pattern>
  ${Object.entries(paintings).map(([id, url]) =>
    `<image id="valley-${id}" href="${url}" x="-30" y="-30" width="60" height="60"/>`
  ).join("")}
</defs>`;

export const paint = (id: Motif, scale = 1, x = 0, y = 0) =>
  `<use href="#valley-${id}" transform="translate(${x} ${y}) scale(${scale})"/>`;

export function resource(type: SiteType): string {
  return paint(type === "floodplain" ? "fields" : type);
}

export function miniature(site: Site, colour: string): string {
  // The original City artwork distinguishes ruins and unpaid Cities.
  if (site.tier === "city") {
    if (site.wreck || site.defunded || site.lastPay === "forced" || site.lastPay === "unpaid") return siteArt(site, colour);
    return paint("city", .94, 0, -3);
  }
  const scene = site.tier === "community"
    ? paint("village", .85, -3, -2) + `<g transform="translate(13 7) scale(.44)">${resource(site.type)}</g>`
    : resource(site.type) + paint("camp", .42, -12, 10);
  return scene + `<path d="M-15 -7v-16" stroke="#341e26" stroke-width="2"/><path d="M-15 -23h14l-3 4 3 4h-14z" fill="${colour}" stroke="#341e26" stroke-width="1.3"/>`;
}

/** Reuse the board's illustrations at the larger scale of a site portrait. */
export function panorama(site: Site, colour: string): string {
  const back = site.type === "mine"
    ? paint("ridge", 2.3, 122, 36) + paint("rocks", 1.7, 284, 54)
    : '<path d="M0 63Q100 40 200 60T400 55V86Q290 103 200 82T0 92Z" fill="url(#lapis)"/>' + paint("boat", .78, 314, 59);
  return `<svg class="vista" viewBox="0 0 400 116" aria-hidden="true">
    ${back}${paint("palms", 1.83, 41, 47)}${paint("blossom", 1.54, 371, 66)}
    ${paint("flowers", .74, 75, 99)}${paint("flowers", .7, 302, 94)}
    <g transform="translate(200 54) scale(1.94)">${miniature(site, colour)}</g>
  </svg>`;
}
