import { esc, n1 } from "./text.ts";

export interface Series { name: string; colour: string; values: number[]; dash?: boolean }
export interface Chart {
  series: Series[];
  /** Turn number of the first value. */
  from: number;
  unit: string;
  height: number;
  line?: { value: number; label: string };
  mark?: { turn: number; label: string };
}

/** A line chart with one axis, end labels, and a crosshair readout by pointer or arrow keys. */
export function mountChart(el: HTMLElement, c: Chart, tip: HTMLElement) {
  const draw = () => {
    const W = Math.max(240, el.clientWidth), H = c.height, L = 38, B = 24, T = 14;
    const Rm = Math.min(110, 14 + Math.max(...c.series.map((s) => s.name.length)) * 7.2);
    const n = Math.max(...c.series.map((s) => s.values.length));
    const peak = Math.max(1, ...c.series.flatMap((s) => s.values), c.line?.value ?? 0);
    const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find((v) => peak / v <= 4) ?? 5000;
    const top = Math.ceil(peak / step) * step;
    const x = (i: number) => L + ((W - L - Rm) * i) / Math.max(1, n - 1), y = (v: number) => T + (H - T - B) * (1 - v / top);
    let g = "";
    for (let v = 0; v <= top; v += step) g += `<path d="M${L} ${y(v)}H${W - Rm}" class="grid"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    const every = n > 60 ? 20 : n > 25 ? 10 : 5;
    for (let i = 0; i < n; i++) if ((c.from + i) % every === 0) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${c.from + i}</text>`;
    if (c.mark && c.mark.turn > c.from && c.mark.turn < c.from + n - 1) {
      const m = x(c.mark.turn - c.from);
      g += `<path d="M${m} ${T}V${H - B}" class="mark"/><text x="${m - 5}" y="${T + 9}" text-anchor="end">${esc(c.mark.label)}</text>`;
    }
    if (c.line) g += `<path d="M${L} ${y(c.line.value)}H${W - Rm}" class="ref"/><text x="${L + 5}" y="${y(c.line.value) - 6}">${esc(c.line.label)}</text>`;
    const ends = c.series.map((s) => ({ s, y: y(s.values[s.values.length - 1] ?? 0) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 16);
    const spill = ends.length ? Math.max(0, ends[ends.length - 1].y - (H - B)) : 0;
    for (const s of c.series) g += `<path d="M${s.values.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("L")}" fill="none" stroke="${s.colour}" stroke-width="2.2" ${s.dash ? 'stroke-dasharray="6 4"' : ""}/>`;
    for (const e of ends) g += `<circle cx="${x(e.s.values.length - 1) + 7}" cy="${e.y - spill}" r="4" fill="${e.s.colour}"/><text x="${x(e.s.values.length - 1) + 15}" y="${e.y - spill + 4}" class="end">${esc(e.s.name)}</text>`;
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${esc(c.series.map((s) => `${s.name} ends at ${n1(s.values[s.values.length - 1] ?? 0)} ${c.unit}`).join(". "))}">${g}<path class="cross" d=""/></svg>`;
    const svg = el.firstElementChild as SVGSVGElement, cross = svg.querySelector(".cross")!;
    let at = 0;
    const show = (i: number) => {
      at = Math.max(0, Math.min(n - 1, i));
      cross.setAttribute("d", `M${x(at)} ${T}V${H - B}`);
      tip.innerHTML = `<b>Turn ${c.from + at}</b>${c.series.map((s) => `<span><i style="background:${s.colour}"></i>${esc(s.name)} ${n1(s.values[at] ?? 0)}</span>`).join("")}<small>${esc(c.unit)}</small>`;
      tip.hidden = false;
      const b = svg.getBoundingClientRect(), left = b.left + x(at) + 12;
      tip.style.left = `${left + tip.offsetWidth > innerWidth - 8 ? b.left + x(at) - tip.offsetWidth - 12 : left}px`;
      tip.style.top = `${Math.max(8, b.top + 6)}px`;
    };
    const hide = () => { tip.hidden = true; cross.setAttribute("d", ""); };
    svg.onpointermove = (e) => show(Math.round(((e.clientX - svg.getBoundingClientRect().left - L) / (W - L - Rm)) * (n - 1)));
    svg.onpointerleave = hide; svg.onblur = hide;
    svg.onkeydown = (e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); show(at + d); } };
  };
  draw();
}
