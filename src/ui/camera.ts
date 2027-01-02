/** Moves about a map that is larger than the window: wheel or pinch to zoom, drag to move. */
export class Camera {
  private full: [number, number, number, number];
  private x = 0; private y = 0; private k = 1;
  private held = new Map<number, [number, number]>();
  private moved = 0;
  private svg: SVGSVGElement;
  constructor(svg: SVGSVGElement, box: string) {
    this.svg = svg;
    this.full = box.split(" ").map(Number) as [number, number, number, number];
    svg.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), e.clientX, e.clientY); }, { passive: false });
    svg.addEventListener("pointerdown", (e) => { if (!this.held.size) this.moved = 0; this.held.set(e.pointerId, [e.clientX, e.clientY]); });
    addEventListener("pointermove", this.drag);
    for (const t of ["pointerup", "pointercancel"] as const) addEventListener(t, this.drop);
    // A drag that ends over a place is not a choice of that place.
    svg.addEventListener("click", (e) => { if (this.moved > 7) { e.stopPropagation(); e.preventDefault(); } this.moved = 0; }, true);
    this.all();
  }
  private drag = (e: PointerEvent) => {
    const at = this.held.get(e.pointerId);
    if (!at) return;
    if (!this.svg.isConnected) { this.stop(); return; }
    const others = [...this.held].filter(([id]) => id !== e.pointerId).map(([, p]) => p), s = this.scale();
    if (others.length) {
      const o = others[0], was = Math.hypot(at[0] - o[0], at[1] - o[1]), now = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
      if (was > 10 && now > 10) this.zoom(now / was, (e.clientX + o[0]) / 2, (e.clientY + o[1]) / 2);
    }
    this.moved += Math.hypot(e.clientX - at[0], e.clientY - at[1]);
    if (this.moved > 7 || others.length) { const part = others.length ? 0.5 : 1; this.x -= ((e.clientX - at[0]) * part) / s; this.y -= ((e.clientY - at[1]) * part) / s; this.apply(); }
    this.held.set(e.pointerId, [e.clientX, e.clientY]);
  };
  private drop = (e: PointerEvent) => { this.held.delete(e.pointerId); if (!this.svg.isConnected) this.stop(); };
  private stop() { removeEventListener("pointermove", this.drag); removeEventListener("pointerup", this.drop); removeEventListener("pointercancel", this.drop); }
  /** Screen pixels for each unit of the map. */
  private scale() { const b = this.svg.getBoundingClientRect(); return Math.min(b.width / (this.full[2] / this.k), b.height / (this.full[3] / this.k)) || 1; }
  private apply() {
    const [fx, fy, fw, fh] = this.full, w = fw / this.k, h = fh / this.k, in_ = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    // The edge of the window stops at the edge of the map, unless the whole map fits.
    const b = this.svg.getBoundingClientRect(), s = this.scale(), mx = Math.min(fw, b.width / s) / 2, my = Math.min(fh, b.height / s) / 2;
    this.x = in_(this.x, fx + mx, fx + fw - mx); this.y = in_(this.y, fy + my, fy + fh - my);
    this.svg.setAttribute("viewBox", `${this.x - w / 2} ${this.y - h / 2} ${w} ${h}`);
  }
  /** Zooms about a point of the window, or about the middle. */
  zoom(by: number, cx?: number, cy?: number) {
    const b = this.svg.getBoundingClientRect(), dx = (cx ?? b.left + b.width / 2) - b.left - b.width / 2, dy = (cy ?? b.top + b.height / 2) - b.top - b.height / 2, s = this.scale();
    this.k = Math.max(1, Math.min(8, this.k * by));
    const t = this.scale();
    this.x += dx / s - dx / t; this.y += dy / s - dy / t;
    this.apply();
  }
  all() { this.k = 1; this.x = this.full[0] + this.full[2] / 2; this.y = this.full[1] + this.full[3] / 2; this.apply(); }
  /** Centres on a point, close enough that a hex is easy to read and to press. */
  show(x: number, y: number, k?: number) { this.x = x; this.y = y; this.k = Math.max(k ?? 1, this.k); const s = this.scale(); if (s < 0.62) this.k = Math.min(8, (this.k * 0.62) / s); this.apply(); }
  /** Moves there only if it is out of sight. */
  reveal(x: number, y: number) {
    const s = this.scale(), b = this.svg.getBoundingClientRect();
    if (Math.abs(x - this.x) * s > b.width / 2 - 50 || Math.abs(y - this.y) * s > b.height / 2 - 50 || s < 0.4) this.show(x, y);
  }
}
