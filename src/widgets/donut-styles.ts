// 6 kiểu vẽ donut dùng chung (prototype/donut-v1.html): A vòng + chú thích, B nửa vòng + chip, C một nhóm trọng tâm,
// D nhãn ngoài vòng, E vòng đồng tâm, F cung lớn nhất tách ra + thanh 100%. Nhóm theo trạng thái việc → màu + icon Pie Tasks.
import { arcPath, polar } from "./chart-primitives";
import { h, mono } from "./life-kit";
import { svgEl, svgIn } from "./dc-kit";
import { seriesColor } from "./chart-models";
import { STATE_COLOR, stateIcon, taskState } from "../views/task-tones";
import { spreadLabels, type DonutModel } from "./dc-1-models";
import { vt } from "../i18n";

export const DONUT_STYLES = ["vong", "nua-vong", "trong-tam", "nhan-ngoai", "dong-tam", "tach-cung"] as const;
export type DonutStyle = (typeof DONUT_STYLES)[number];

interface Seg { key: string; label: string; pct: number; v: string; color: string }
const segsOf = (m: DonutModel, status: boolean): Seg[] =>
  m.segs.map((s, i) => ({ key: s.key ?? s.label, label: s.label, pct: s.pct, v: s.v ?? `${s.pct}%`, color: status ? STATE_COLOR[taskState(s.key ?? s.label)] : seriesColor(i, m.segs.length) }));

export type Pick = ((key: string) => void) | null;
/** Cross-filter + trạng thái chọn; không truyền = chỉ vẽ (widget cũ). */
export interface DonutSelect { pick: Pick; active: (key: string) => boolean }

/** Gắn Cross-filter vào phần tử: chỉ khi được phép, chỉ chạy khi người dùng bấm. Lọc theo `key`, đọc `label`. */
export function pickable(el: Element, key: string, label: string, pick: Pick): void {
  if (!pick) return;
  (el as HTMLElement).addClass?.("pd-chart-pick", "pd-clickable");
  el.setAttribute("data-value", key);
  el.setAttribute("role", "button");
  el.setAttribute("aria-label", vt("Lọc theo ") + label);
  (el as HTMLElement).onclick = () => pick(key);
}

/** Bấm-lọc + mờ phần không chọn (khi đang có lựa chọn), y như donut/pie. Trả độ đục gốc để hover khôi phục. */
function selector(segs: Seg[], sel?: DonutSelect): (el: Element, sg: Seg) => string {
  const any = !!sel && segs.some((x) => sel.active(x.key));
  return (el, sg) => {
    const base = any && !sel.active(sg.key) ? "0.35" : "1";
    if (base !== "1") el.setAttribute("opacity", base);
    if (any && base === "1") (el as HTMLElement).addClass?.("is-active");
    pickable(el, sg.key, sg.label, sel?.pick ?? null);
    return base;
  };
}
const mark = (parent: HTMLElement, s: Seg, status: boolean) => {
  if (status) stateIcon(parent, taskState(s.key));
  else h(parent, "span", `width:9px;height:9px;border-radius:calc(3 * var(--pd-ru));background:${s.color};flex:none`);
};
/** Góc (độ) bắt đầu/kết thúc của từng cung, trừ `gap` độ để hai cung không dính nhau. */
function spans(segs: Seg[], gap: number, sweep = 360, start = 0): Array<[number, number]> {
  const tot = segs.reduce((a, s) => a + s.pct, 0) || 1;
  let a = start;
  return segs.map((s) => {
    const sw = (s.pct / tot) * sweep;
    const r: [number, number] = [a + gap / 2, a + Math.max(sw - gap / 2, gap / 2 + 0.5)];
    a += sw;
    return r;
  });
}
const arc = (s: SVGSVGElement, cx: number, cy: number, r: number, a: [number, number], color: string, w: number, cap = "round") =>
  svgEl(s, "path", { d: arcPath(cx, cy, r, a[0], a[1]), fill: "none", stroke: color, "stroke-width": w, "stroke-linecap": cap });
const centerText = (s: SVGSVGElement, cx: number, cy: number, big: string, small: string, size = 26) => {
  const b = svgEl(s, "text", { x: cx, y: cy + 4, "text-anchor": "middle", "font-size": size, "font-weight": 700, fill: "var(--text-normal)" }, big);
  const c = svgEl(s, "text", { x: cx, y: cy + 20, "text-anchor": "middle", "font-size": 10.5, fill: "var(--pd-faint)" }, small);
  return [b, c];
};

function paintRing(body: HTMLElement, m: DonutModel, status: boolean, sel?: DonutSelect): void {
  const segs = segsOf(m, status);
  const bind = selector(segs, sel);
  const wrap = h(body, "div", "display:flex;align-items:center;gap:var(--pd-s4)");
  const s = svgIn(wrap, 140, 140, "flex:none;width:140px;height:140px");
  svgEl(s, "circle", { cx: 70, cy: 70, r: 56, fill: "none", stroke: "var(--pd-card-2)", "stroke-width": 11 });
  const paths = spans(segs, 9).map((a, i) => arc(s, 70, 70, 56, a, segs[i].color, 11));
  const base = paths.map((p, i) => bind(p, segs[i]));
  const [big, small] = centerText(s, 70, 66, m.total, m.caption);
  const legend = h(wrap, "div", "flex:1;min-width:0;display:flex;flex-direction:column;gap:var(--pd-s1)");
  const rows = segs.map((sg) => {
    const r = h(legend, "div", "display:flex;align-items:center;gap:var(--pd-s2);font-size:var(--pd-fs-row);padding:3px 6px;margin:0 -6px;border-radius:var(--pd-radius-sm)");
    mark(r, sg, status);
    h(r, "span", "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", sg.label);
    mono(h(r, "b", "font-weight:600", sg.v));
    if (sg.v !== `${sg.pct}%`) h(r, "span", "width:34px;text-align:right;color:var(--pd-faint)", `${sg.pct}%`);
    bind(r, sg);
    return r;
  });
  const focus = (i: number | null) => {
    paths.forEach((p, j) => p.setAttribute("opacity", i === null ? base[j] : i === j ? "1" : ".3"));
    rows.forEach((r, j) => (r.style.background = i === j ? "var(--pd-card-2)" : ""));
    big.textContent = i === null ? m.total : segs[i].v;
    big.setAttribute("fill", i === null ? "var(--text-normal)" : segs[i].color);
    small.textContent = i === null ? m.caption : segs[i].label;
  };
  [...paths, ...rows].forEach((e, k) => {
    const i = k % segs.length;
    e.addEventListener("mouseenter", () => focus(i));
    e.addEventListener("mouseleave", () => focus(null));
  });
}

function paintHalf(body: HTMLElement, m: DonutModel, status: boolean, sel?: DonutSelect): void {
  const segs = segsOf(m, status);
  const bind = selector(segs, sel);
  const s = svgIn(body, 240, 132, "width:100%;max-width:260px;display:block;margin:0 auto");
  spans(segs, 2, 180, 270).forEach((a, i) => bind(arc(s, 120, 120, 100, a, segs[i].color, 18, "butt"), segs[i]));
  centerText(s, 120, 100, m.total, m.caption, 30);
  const chips = h(body, "div", "display:flex;flex-wrap:wrap;gap:var(--pd-s1);justify-content:center;margin-top:var(--pd-s3)");
  segs.forEach((sg) => {
    const c = h(chips, "span", "display:inline-flex;align-items:center;gap:5px;font-size:var(--pd-fs-sub);padding:3px 8px 3px 6px;border-radius:999px;background:var(--pd-card-2)");
    mark(c, sg, status);
    c.appendText(sg.label + " ");
    mono(h(c, "b", "font-weight:600", sg.v));
    bind(c, sg);
  });
}

function paintFocus(body: HTMLElement, m: DonutModel, status: boolean, pick: string, sel?: DonutSelect): void {
  const segs = segsOf(m, status);
  const bind = selector(segs, sel);
  let cur = Math.max(0, segs.findIndex((s) => s.label === pick));
  const box = h(body, "div", "display:flex;flex-direction:column;align-items:center");
  const draw = () => {
    box.empty();
    const s = svgIn(box, 160, 160, "width:150px;height:150px");
    const greys = [50, 40, 32, 26, 22].map((p) => `color-mix(in srgb, var(--text-normal) ${p}%, transparent)`);
    let g = 0;
    spans(segs, 1.5).forEach((a, i) => bind(arc(s, 80, 80, 64, a, i === cur ? segs[i].color : greys[Math.min(g++, greys.length - 1)], i === cur ? 16 : 12, "butt"), segs[i]));
    centerText(s, 80, 74, `${segs[cur].pct}%`, segs[cur].label, 30);
    const tabs = h(box, "div", "display:flex;gap:4px;flex-wrap:wrap;justify-content:center;margin-top:var(--pd-s2)");
    segs.forEach((sg, i) => {
      const b = h(tabs, "button", `font-size:var(--pd-fs-sub);padding:2px 8px;border-radius:999px;background:none;box-shadow:none;border:1px solid ${i === cur ? "var(--pd-faint)" : "var(--pd-hair)"};color:${i === cur ? "var(--text-normal)" : "var(--pd-muted)"};cursor:pointer;height:auto`, sg.label);
      b.onclick = () => { cur = i; draw(); };
    });
    const ft = h(box, "div", "width:100%;display:flex;justify-content:space-between;margin-top:var(--pd-s3);padding-top:var(--pd-s2);border-top:1px solid var(--pd-hair);font-size:var(--pd-fs-row);color:var(--pd-muted)");
    mono(h(ft, "span", "", `${segs[cur].v} / ${m.total}`));
    h(ft, "span", "", m.caption);
  };
  draw();
}

function paintLabels(body: HTMLElement, m: DonutModel, status: boolean, sel?: DonutSelect): void {
  const segs = segsOf(m, status);
  const bind = selector(segs, sel);
  const cx = 170, cy = 100, r = 50;
  const s = svgIn(body, 340, 200, "width:100%;display:block");
  const sp = spans(segs, 3);
  sp.forEach((a, i) => bind(arc(s, cx, cy, r, a, segs[i].color, 14, "butt"), segs[i]));
  const mids = sp.map(([a, b]) => (a + b) / 2);
  const right = mids.map((d) => d <= 180);
  const rawY = mids.map((d) => polar(cx, cy, r + 22, d)[1]);
  const ys = [...rawY];
  for (const side of [true, false]) {
    const idx = right.map((v, i) => (v === side ? i : -1)).filter((i) => i >= 0);
    spreadLabels(idx.map((i) => rawY[i]), 14).forEach((y, k) => (ys[idx[k]] = y));
  }
  segs.forEach((sg, i) => {
    const [x1, y1] = polar(cx, cy, r + 9, mids[i]);
    const xe = right[i] ? cx + r + 30 : cx - r - 30;
    svgEl(s, "polyline", { points: `${x1.toFixed(1)},${y1.toFixed(1)} ${((x1 + xe) / 2).toFixed(1)},${ys[i].toFixed(1)} ${xe},${ys[i].toFixed(1)}`, fill: "none", stroke: "var(--pd-faint)", "stroke-width": 0.8 });
    const t = svgEl(s, "text", { x: xe + (right[i] ? 4 : -4), y: ys[i] + 3.5, "text-anchor": right[i] ? "start" : "end", "font-size": 10.5, fill: "var(--pd-muted)" }, `${sg.label} `);
    svgEl(t, "tspan", { fill: "var(--text-normal)", "font-weight": 600 }, sg.v);
    bind(t, sg);
  });
  centerText(s, cx, cy - 4, m.total, m.caption, 22);
}

function paintRadial(body: HTMLElement, m: DonutModel, status: boolean, sel?: DonutSelect): void {
  // Nhóm lớn nhất ở vòng TRONG cùng: vòng ngoài dài hơn cùng một góc, xếp ngược để bù cảm giác độ dài.
  const segs = segsOf(m, status).slice(0, 6).reverse();
  const bind = selector(segs, sel);
  const max = Math.max(...segs.map((x) => x.pct), 1);
  const cx = 150, cy = 96;
  const s = svgIn(body, 300, 186, "width:100%;display:block");
  segs.forEach((sg, i) => {
    const r = 82 - i * 13;
    arc(s, cx, cy, r, [0, 270], "var(--pd-card-2)", 8);
    bind(arc(s, cx, cy, r, [0, Math.max((sg.pct / max) * 270, 6)], sg.color, 8), sg);
    const t = svgEl(s, "text", { x: cx - 8, y: cy - r + 4, "text-anchor": "end", "font-size": 10.5, fill: "var(--pd-muted)" }, `${sg.label} `);
    svgEl(t, "tspan", { fill: "var(--text-normal)", "font-weight": 600 }, sg.v);
    bind(t, sg);
  });
  const ft = h(body, "div", "font-size:var(--pd-fs-row);color:var(--pd-muted);margin-top:var(--pd-s1)");
  ft.appendText(`${m.caption} `);
  mono(h(ft, "b", "color:var(--text-normal)", m.total));
}

function paintExplode(body: HTMLElement, m: DonutModel, status: boolean, sel?: DonutSelect): void {
  const segs = segsOf(m, status);
  const bind = selector(segs, sel);
  const top = segs.reduce((b, x, i) => (x.pct > segs[b].pct ? i : b), 0);
  const s = svgIn(body, 180, 180, "width:170px;height:170px;display:block;margin:0 auto");
  spans(segs, 1.2).forEach((a, i) => {
    const [dx, dy] = i === top ? polar(0, 0, 8, (a[0] + a[1]) / 2) : [0, 0];
    bind(arc(s, 90 + dx, 90 + dy, 60, a, segs[i].color, i === top ? 26 : 22, "butt"), segs[i]);
  });
  centerText(s, 90, 86, `${segs[top].pct}%`, segs[top].label, 28);
  const bar = h(body, "div", "display:flex;height:8px;border-radius:calc(4 * var(--pd-ru));overflow:hidden;gap:2px;margin-top:var(--pd-s3)");
  segs.forEach((sg) => {
    const piece = h(bar, "i", `flex:${sg.pct || 0.5};background:${sg.color}`);
    piece.setAttribute("title", `${sg.label}: ${sg.v}`);
    bind(piece, sg);
  });
  const ft = h(body, "div", "display:flex;justify-content:space-between;font-size:var(--pd-fs-row);color:var(--pd-muted);margin-top:var(--pd-s2)");
  h(ft, "span", "", vt("{length} nhóm", { length: segs.length }));
  mono(h(ft, "span", "", `${m.total} ${m.caption}`));
}

/** Vẽ donut theo kiểu; `status` = nhóm theo trạng thái việc (màu + icon Pie Tasks); `sel` = Cross-filter + trạng thái chọn. */
export function paintDonutStyle(body: HTMLElement, m: DonutModel, style: string, status: boolean, focus = "", sel?: DonutSelect): void {
  switch (style as DonutStyle) {
    case "nua-vong": return paintHalf(body, m, status, sel);
    case "trong-tam": return paintFocus(body, m, status, focus, sel);
    case "nhan-ngoai": return paintLabels(body, m, status, sel);
    case "dong-tam": return paintRadial(body, m, status, sel);
    case "tach-cung": return paintExplode(body, m, status, sel);
    default: return paintRing(body, m, status, sel);
  }
}
