// #44 (ADR-0012) — hình thu nhỏ riêng cho từng loại trong lưới "Loại biểu đồ": vẽ đúng dáng biểu đồ, chỉ dùng token màu.
// Khoá = type của Kiểu, hoặc `collection:<view>` cho 6 Kiểu hiển thị Bản ghi. Loại chưa có hình riêng rơi về hình cột chung.
const A = "var(--pd-accent)";
const H = "var(--pd-hair)";
const M = "var(--pd-muted)";
const T = "var(--pd-text)";

const rect = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2" fill="${fill}"/>`;
const path = (d: string, stroke: string, fill = "none", w = 1.6) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const circle = (cx: number, cy: number, r: number, fill: string) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
const arc = (r: number, a0: number, a1: number, stroke: string, w = 5) => {
  const p = (a: number) => `${(32 + r * Math.cos(a)).toFixed(1)} ${(18 + r * Math.sin(a)).toFixed(1)}`;
  return path(`M${p(a0)} A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`, stroke, "none", w);
};
const bars = (vs: number[], fill: string) => vs.map((v, i) => rect(6 + i * 10, 32 - v, 7, v, i === 2 ? A : fill)).join("");

const SHAPES: Record<string, () => string> = {
  "collection:list": () => [0, 1, 2, 3].map((i) => rect(6, 5 + i * 7.5, 4, 4, A) + rect(13, 6 + i * 7.5, [40, 32, 44, 28][i], 2.4, H)).join(""),
  "collection:table": () => rect(5, 4, 54, 6, H) + [0, 1, 2].map((i) => rect(5, 13 + i * 7.5, 54, 0.8, M)).join("") + [0, 1].map((i) => rect(22 + i * 19, 4, 0.8, 28, M)).join(""),
  "collection:gallery": () => [0, 1, 2, 3, 4, 5].map((i) => rect(5 + (i % 3) * 19, 5 + Math.floor(i / 3) * 15, 17, 12, i === 0 ? A : H)).join(""),
  "collection:board": () => [0, 1, 2].map((i) => rect(5 + i * 19, 4, 17, 28, H) + rect(7 + i * 19, 7, 13, 5, i === 1 ? A : M) + rect(7 + i * 19, 14, 13, 5, M)).join(""),
  "collection:calendar": () => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => rect(5 + (i % 7) * 8, 6 + Math.floor(i / 7) * 12, 6.4, 9.6, i === 9 ? A : H)).join(""),
  "collection:timeline": () => [[6, 6, 24], [18, 14, 30], [30, 22, 26]].map(([x, y, w], i) => rect(x, y, w, 5, i === 1 ? A : H)).join(""),
  kpi: () => `<text x="32" y="22" text-anchor="middle" font-size="15" font-weight="700" fill="${A}">128</text>` + rect(20, 27, 24, 2, H),
  donut: () => arc(11, 0, Math.PI * 1.3, A) + arc(11, Math.PI * 1.3, Math.PI * 2 - 0.05, H),
  "bar-rank": () => [0, 1, 2, 3].map((i) => rect(6, 5 + i * 8, [50, 40, 28, 16][i], 5, i === 0 ? A : H)).join(""),
  "line-area": () => path("M4 30 L16 20 L28 24 L40 10 L58 14 L58 32 L4 32Z", "none", H, 0) + path("M4 30 L16 20 L28 24 L40 10 L58 14", A),
  "dc-scorecard": () => [0, 1].map((i) => rect(5 + i * 29, 5, 26, 26, H) + rect(9 + i * 29, 11, 14, 5, i ? M : A) + rect(9 + i * 29, 21, 18, 2, M)).join(""),
  "dc-funnel": () => [[6, 52], [12, 40], [18, 28], [24, 16]].map(([x, w], i) => rect(x, 4 + i * 7, w, 6, i === 0 ? A : H)).join(""),
  "dc-grouped-bars": () => [0, 1, 2].map((g) => rect(6 + g * 18, 32 - [20, 14, 24][g], 7, [20, 14, 24][g], A) + rect(14 + g * 18, 32 - [12, 22, 10][g], 7, [12, 22, 10][g], H)).join(""),
  "dc-databar": () => [0, 1, 2, 3].map((i) => rect(5, 4 + i * 7.5, 54, 5.5, H) + rect(5, 4 + i * 7.5, [44, 30, 38, 18][i], 5.5, i === 0 ? A : M)).join(""),
  "dc-combo": () => bars([14, 20, 12, 22, 16], H) + path("M9 14 L19 8 L29 16 L39 6 L49 10", A),
  "dc-pivot": () => rect(5, 4, 54, 5, H) + rect(5, 4, 12, 28, H) + [0, 1, 2].map((r) => [0, 1, 2].map((c) => rect(20 + c * 13, 12 + r * 7, 11, 5, (r + c) % 4 === 0 ? A : M)).join("")).join(""),
  gauge: () => arc(13, Math.PI, Math.PI * 1.65, A) + arc(13, Math.PI * 1.65, Math.PI * 2, H),
  rings: () => arc(13, 0, Math.PI * 1.5, A, 3) + arc(8, 0, Math.PI * 1.1, M, 3) + arc(3.5, 0, Math.PI * 1.8, H, 3),
  "dc-bullet": () => [0, 1].map((i) => rect(5, 8 + i * 13, 54, 7, H) + rect(5, 10 + i * 13, [38, 26][i], 3, A) + rect([46, 40][i], 7 + i * 13, 1.6, 9, T)).join(""),
  "dc-kpi-thermo": () => [0, 1, 2].map((i) => rect(12 + i * 16, 4, 7, 28, H) + rect(12 + i * 16, 32 - [20, 12, 24][i], 7, [20, 12, 24][i], i === 2 ? A : M)).join(""),
  "dc-actual-target": () => [0, 1, 2].map((i) => rect(5, 5 + i * 10, [46, 32, 40][i], 6, i === 0 ? A : M) + rect([52, 44, 36][i], 4 + i * 10, 1.6, 8, T)).join(""),
  "dc-progress-list": () => [0, 1, 2, 3].map((i) => rect(5, 6 + i * 7, 20, 2.4, M) + rect(28, 5.5 + i * 7, 31, 3.4, H) + rect(28, 5.5 + i * 7, [26, 18, 12, 22][i], 3.4, A)).join(""),
  "dc-treemap": () => rect(5, 4, 30, 28, A) + rect(36, 4, 23, 16, M) + rect(36, 21, 11, 11, H) + rect(48, 21, 11, 11, M),
  "dc-sunburst": () => arc(7, 0, Math.PI * 1.2, A, 5) + arc(7, Math.PI * 1.2, Math.PI * 2 - 0.05, M, 5) + arc(13, 0, Math.PI * 0.7, A, 4) + arc(13, Math.PI * 0.7, Math.PI * 1.2, H, 4) + arc(13, Math.PI * 1.2, Math.PI * 2 - 0.05, M, 4),
  "dc-decomp": () => rect(5, 14, 14, 8, A) + [0, 1, 2].map((i) => path(`M19 18 C24 18 24 ${7 + i * 11} 30 ${7 + i * 11}`, M, "none", 1) + rect(31, 4 + i * 11, 26, 7, i === 1 ? M : H)).join(""),
  "dc-heat-calendar": () => Array.from({ length: 21 }, (_, i) => rect(5 + (i % 7) * 8, 6 + Math.floor(i / 7) * 9, 6.4, 7, [A, H, M][(i * 5) % 3])).join(""),
  "dc-heat-matrix": () => Array.from({ length: 12 }, (_, i) => rect(5 + (i % 4) * 14, 5 + Math.floor(i / 4) * 9.5, 12.5, 8.5, i % 5 === 0 ? A : i % 2 ? M : H)).join(""),
  "dc-heattable": () => rect(5, 4, 54, 5, M) + Array.from({ length: 8 }, (_, i) => rect(20 + (i % 4) * 10, 12 + Math.floor(i / 4) * 10, 9, 8, i === 2 || i === 5 ? A : H)).join("") + rect(5, 12, 12, 18, H),
  "dc-histogram": () => [6, 14, 24, 18, 9, 4].map((v, i) => rect(5 + i * 9.2, 32 - v, 8.4, v, i === 2 ? A : M)).join("") + rect(4, 33, 56, 0.8, T),
  "dc-boxplot": () => [0, 1, 2].map((i) => rect(6, 7 + i * 9, 50, 0.8, M) + rect([14, 20, 26][i], 5 + i * 9, [14, 16, 12][i], 5, i === 1 ? A : H)).join(""),
  "dc-violin": () => [12, 32, 52].map((x, i) => path(`M${x} 4 C${x + 7} 14 ${x + 7} 22 ${x} 32 C${x - 7} 22 ${x - 7} 14 ${x} 4Z`, i === 1 ? A : M, "none", 1.4)).join(""),
  "dc-pareto": () => [24, 16, 10, 6, 3].map((v, i) => rect(6 + i * 11, 32 - v, 8, v, i < 2 ? A : H)).join("") + path("M10 20 L21 11 L32 7 L43 5 L54 4", T, "none", 1.2),
  "dc-stack-col": () => [0, 1, 2, 3, 4].map((i) => rect(6 + i * 11, 32 - (10 + i * 3), 8, 10 + i * 3, H) + rect(6 + i * 11, 32 - (5 + i), 8, 5 + i, A)).join(""),
  "dc-ci": () => [14, 20, 17, 24].map((v, i) => rect(7 + i * 13, 32 - v, 9, v, i === 3 ? A : H) + rect(11 + i * 13, 28 - v, 1, 8, T)).join(""),
  "dc-forecast": () => path("M4 30 L14 24 L22 26 L32 18 L38 16", A) + path("M38 16 L58 6 L58 16 Z", "none", H, 0) + path("M4 28 L58 10", M, "none", 1),
  "dc-corr": () => [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => rect(14 + j * 9, 2 + i * 8, 8, 7, i === j ? H : (i + j) % 3 === 0 ? A : M))).join(""),
  "dc-spc": () => rect(4, 8, 56, 0.8, M) + rect(4, 28, 56, 0.8, M) + path("M4 18 L12 20 L20 16 L28 19 L36 6 L44 18 L52 20 L60 17", A) + circle(36, 6, 2.2, T),
  "dc-gantt": () => [[6, 18, 1], [14, 22, 0], [26, 20, 0], [38, 16, 0]].map(([x, w, a], i) => rect(x, 5 + i * 7.5, w, 5, a ? A : H)).join("") + rect(32, 3, 0.9, 30, T),
  "dc-ohlc": () => [[8, 10, 20, 1], [16, 14, 22, 0], [24, 8, 16, 1], [32, 12, 24, 0], [40, 6, 14, 1], [48, 10, 18, 1]].map(([x, y, y2, up]) => rect(x + 2.6, y - 3, 0.8, y2 - y + 6, M) + rect(x, y, 6, y2 - y, up ? A : M)).join(""),
  "dc-marimekko": () => [[5, 18, 0.6], [24, 12, 0.4], [37, 22, 0.7]].map(([x, w, s]) => rect(x, 4, w - 1, 28 * s, A) + rect(x, 4 + 28 * s, w - 1, 28 * (1 - s), H)).join(""),
  "dc-scatter": () => [[10, 26, 2], [18, 20, 3], [26, 22, 2], [34, 13, 4], [44, 15, 2.5], [52, 8, 3]].map(([x, y, r], i) => circle(x, y, r, i === 3 ? A : M)).join(""),
  "dc-waterfall": () => [[6, 8, 24, A], [16, 8, 8, M], [26, 12, 6, H], [36, 18, 6, H], [46, 14, 18, A]].map(([x, y, hh, f]) => rect(x as number, y as number, 8, hh as number, f as string)).join(""),
  "dc-sankey": () => rect(4, 5, 4, 12, A) + rect(4, 20, 4, 11, M) + rect(56, 5, 4, 16, A) + rect(56, 24, 4, 7, H) + path("M8 11 C32 11 32 13 56 13", A, "none", 5) + path("M8 25 C32 25 32 27 56 27", M, "none", 4),
  "dc-ribbon": () => path("M4 8 L20 8 L36 18 L60 18", A, "none", 5) + path("M4 18 L20 18 L36 8 L60 8", M, "none", 5) + path("M4 28 L60 28", H, "none", 5),
  "dc-slope": () => [[8, 24], [24, 8], [16, 30]].map(([a, b], i) => path(`M12 ${a} L52 ${b}`, i === 0 ? A : M, "none", 1.8) + circle(12, a, 2.2, i === 0 ? A : M) + circle(52, b, 2.2, i === 0 ? A : M)).join(""),
  "dc-dumbbell": () => [[12, 44], [20, 36], [8, 50]].map(([a, b], i) => rect(a, 8 + i * 9, b - a, 1.6, H) + circle(a, 8.8 + i * 9, 2.4, M) + circle(b, 8.8 + i * 9, 2.8, A)).join(""),
  "dc-radar": () => path("M32 4 L50 13 L46 30 L18 30 L14 13 Z", H) + path("M32 9 L45 15 L40 27 L22 25 L19 15 Z", A, "none", 1.6),
  "dc-influencers": () => [0, 1, 2, 3].map((i) => rect(5, 5 + i * 7.5, 18, 2.4, M) + rect(26, 4.5 + i * 7.5, [30, 22, 16, 10][i], 3.4, i === 0 ? A : H)).join(""),
  "dc-tilemap": () => [[2, 0], [3, 0], [1, 1], [2, 1], [2, 2], [3, 3], [1, 4], [2, 4]].map(([c, r], i) => rect(14 + c * 7, 2 + r * 6.5, 6, 5.5, i === 7 || i === 0 ? A : i % 2 ? M : H)).join(""),
  "dc-narrative": () => [0, 1, 2, 3].map((i) => rect(6, 7 + i * 6.5, [52, 46, 50, 30][i], 2.4, H) + (i === 1 ? rect(22, 13.5, 10, 2.4, A) : "")).join(""),
  "dc-code-visual": () => rect(4, 4, 56, 6, H) + circle(8, 7, 1.6, A) + path("M8 31 L56 14", A) + [[12, 28], [20, 27], [28, 23], [36, 22], [44, 17], [52, 16]].map(([x, y]) => circle(x, y, 1.6, M)).join(""),
  // #47 — Life (Chuyên dụng + Bản ghi)
  "life-water": () => [0, 1, 2, 3, 4, 5].map((i) => rect(6 + i * 9, 8, 7, 18, i < 4 ? A : H)).join("") + rect(6, 30, 52, 2.4, H) + rect(6, 30, 34, 2.4, A),
  "life-workout": () => [10, 18, 6, 22, 14, 20, 8].map((v, i) => rect(6 + i * 8, 30 - v, 5, v, v >= 14 ? A : M)).join("") + rect(4, 30 - 14, 56, 1.2, T),
  "life-focus": () => arc(12, -Math.PI / 2, Math.PI * 0.9, A, 4) + arc(12, Math.PI * 0.9, Math.PI * 1.5 - 0.05, H, 4) + circle(32, 18, 3, M),
  "life-habit-grid": () => [0, 1, 2].map((r) => rect(5, 7 + r * 9, 12, 3, M) + Array.from({ length: 6 }, (_, c) => circle(24 + c * 6.5, 8.5 + r * 9, 2.2, (r + c) % 3 ? A : H)).join("")).join(""),
  "life-streak": () => path("M32 6 C38 14 40 18 36 26 C34 30 30 30 28 26 C25 20 30 16 32 6Z", A, A, 1) + [0, 1, 2, 3, 4, 5, 6].map((i) => circle(11 + i * 7, 33, 1.6, i < 5 ? A : H)).join(""),
  // #48
  radar: () => path("M32 4 L52 16 L44 32 L20 32 L12 16 Z", H) + path("M32 10 L46 17 L38 28 L24 26 L18 18 Z", A, "none", 1.6) + circle(32, 10, 1.8, A),
  "goal-tracker": () => [0, 1, 2].map((i) => rect(5, 6 + i * 10, 24, 2.4, M) + rect(5, 10 + i * 10, 54, 3.4, H) + rect(5, 10 + i * 10, [40, 28, 16][i], 3.4, A)).join(""),
  "dc-stacked": () => [0, 1, 2, 3, 4].map((i) => rect(7 + i * 11, 30 - [8, 12, 6, 14, 10][i], 7, [8, 12, 6, 14, 10][i], A) + rect(7 + i * 11, 30 - [8, 12, 6, 14, 10][i] - [6, 4, 8, 5, 7][i], 7, [6, 4, 8, 5, 7][i], M)).join("") + rect(4, 30, 56, 0.8, T),
  "heatmap-cal": () => Array.from({ length: 48 }, (_, i) => rect(4 + Math.floor(i / 4) * 4.8, 8 + (i % 4) * 5, 3.8, 4, [H, H, M, A][(i * 5) % 4])).join(""),
  "life-heatmap": () => Array.from({ length: 30 }, (_, i) => rect(5 + Math.floor(i / 3) * 5.6, 8 + (i % 3) * 6.5, 4.6, 5.4, [H, M, A][(i * 7) % 3])).join(""),
  "life-mood-week": () => [3, 4, 2, 5, 4, 3, 5].map((v, i) => rect(6 + i * 8, 28 - v * 4, 5, v * 4, v >= 4 ? A : M)).join("") + [0, 1, 2, 3, 4, 5, 6].map((i) => circle(8.5 + i * 8, 32, 1.4, M)).join(""),
  "life-mood-month": () => Array.from({ length: 28 }, (_, i) => circle(8 + (i % 7) * 8, 7 + Math.floor(i / 7) * 7.5, 2.8, [A, M, H, A][(i * 3) % 4])).join(""),
  "life-cashflow": () => [0, 1, 2, 3].map((i) => rect(7 + i * 14, 18 - [10, 12, 8, 13][i], 5, [10, 12, 8, 13][i], A) + rect(13 + i * 14, 18, 5, [6, 9, 4, 7][i], M)).join("") + rect(4, 18, 56, 0.8, T),
  "life-lang-streak": () => rect(6, 8, 52, 6, H) + rect(6, 8, 34, 6, A) + [0, 1, 2, 3, 4].map((i) => rect(6 + i * 11, 22, 8, 8, i < 3 ? A : H)).join(""),
  "life-screen-time": () => rect(5, 8, 54, 8, H) + rect(5, 8, 24, 8, A) + rect(29, 8, 14, 8, M) + [0, 1].map((i) => rect(5, 22 + i * 6, [40, 28][i], 2.4, M)).join(""),
  "life-sleep": () => [[6, 8, M], [14, 12, A], [26, 6, H], [32, 14, A], [46, 8, M], [54, 4, H]].map(([x, w, f], i) => rect(x as number, [10, 22, 6, 22, 14, 6][i], w as number, [6, 8, 4, 8, 6, 4][i], f as string)).join("") + rect(4, 32, 56, 0.8, T),
  "life-heart": () => path("M4 20 L18 20 L22 10 L27 28 L31 16 L35 20 L60 20", A, "none", 1.8) + [0, 1, 2, 3].map((i) => rect(6 + i * 14, 30, 12, 3, i === 2 ? A : H)).join(""),
  "life-steps": () => arc(12, -Math.PI / 2, Math.PI * 1.1, A, 5) + arc(12, Math.PI * 1.1, Math.PI * 1.5 - 0.05, H, 5),
  "life-weight": () => path("M4 10 L14 13 L24 12 L34 18 L44 20 L58 24", A) + rect(4, 27, 56, 1, M) + circle(58, 24, 2.4, A),
  "life-budget": () => [0, 1, 2].map((i) => rect(5, 6 + i * 10, 54, 5, H) + rect(5, 6 + i * 10, [40, 54, 22][i], 5, i === 1 ? T : i === 0 ? A : M) + rect(44, 4 + i * 10, 1.2, 9, T)).join(""),
  "life-savings": () => [0, 1].map((i) => circle(10, 11 + i * 14, 4, i ? M : A) + rect(18, 9 + i * 14, 40, 4, H) + rect(18, 9 + i * 14, [28, 14][i], 4, i ? M : A)).join(""),
  "life-networth": () => path("M4 30 L14 26 L24 27 L34 18 L44 14 L58 6 L58 32 L4 32Z", "none", H, 0) + path("M4 30 L14 26 L24 27 L34 18 L44 14 L58 6", A) + circle(58, 6, 2.4, A),
  "life-energy": () => path("M4 26 C14 26 16 8 26 8 C36 8 38 22 46 22 C52 22 56 16 60 16", A) + circle(26, 8, 2.6, A) + rect(4, 32, 56, 0.8, M),
  "life-reading": () => [0, 1, 2].map((i) => rect(5, 6 + i * 10, 18, 2.4, M) + rect(26, 5.5 + i * 10, 33, 3.6, H) + rect(26, 5.5 + i * 10, [24, 12, 30][i], 3.6, i === 0 ? A : M)).join("") + rect(5, 32, 10, 1.6, A),
  "life-bills": () => [0, 1, 2].map((i) => circle(8, 9 + i * 9, 2.4, i === 0 ? A : M) + rect(14, 8 + i * 9, 26, 2.4, H) + rect(46, 7 + i * 9, 13, 4, i === 0 ? A : H)).join(""),
  // #48 — widget Bản ghi vẽ từng bản ghi
  routine: () => [0, 1, 2, 3].map((i) => rect(5, 5 + i * 7.5, 9, 3, M) + rect(18, 5 + i * 7.5, [34, 26, 40, 22][i], 3, i === 1 ? A : H)).join(""),
  "task-table": () => rect(5, 4, 54, 5, H) + [0, 1, 2].map((i) => rect(6, 13 + i * 7, 4, 4, i === 0 ? A : M) + rect(13, 14 + i * 7, 44, 2, H)).join(""),
  timetable: () => [0, 1, 2, 3, 4].map((i) => rect(5 + i * 11, 4, 9, 28, H) + rect(5 + i * 11, 8 + (i % 3) * 7, 9, 6, i === 2 ? A : M)).join(""),
  calendar: () => rect(5, 4, 54, 4, M) + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((i) => rect(5 + (i % 7) * 8, 10 + Math.floor(i / 7) * 8, 6.4, 6.4, i === 11 ? A : H)).join(""),
  "reminder-events": () => [0, 1, 2].map((i) => rect(5, 5 + i * 10, 10, 8, i === 0 ? A : H) + rect(19, 6 + i * 10, 38, 2.4, H) + rect(19, 10 + i * 10, 22, 1.6, M)).join(""),
  "academic-calendar": () => [0, 1, 2, 3, 4, 5, 6].map((i) => rect(4 + i * 8.2, 4, 7, 28, H) + (i % 2 ? rect(4 + i * 8.2, 12 + i * 2, 7, 5, i === 3 ? A : M) : "")).join(""),
  // #46 — Garmin (Chuyên dụng)
  "garmin-body-battery": () => [0, 1, 2, 3, 4].map((i) => rect(8 + i * 11, 32 - [8, 14, 6, 11, 5][i], 3, [8, 14, 6, 11, 5][i], H)).join("") + path("M4 24 C14 6 22 8 30 18 S48 28 60 30", A),
  "garmin-hypnogram": () => [[4, 14, 20, M], [18, 8, 26, A], [26, 10, 14, M], [36, 6, 6, T], [42, 12, 20, M], [54, 6, 26, A]].map(([x, w, y, f]) => rect(x as number, y as number, w as number, 32 - (y as number), f as string)).join(""),
  "garmin-readiness": () => arc(11, -Math.PI / 2, Math.PI * 0.9, A, 4) + arc(11, Math.PI * 0.9, Math.PI * 1.5 - 0.05, H, 4) + [0, 1, 2].map((i) => rect(48, 8 + i * 8, 12, 3, i ? M : A)).join(""),
  "garmin-training-status": () => [0, 1, 2, 3].map((i) => rect(4 + i * 14, 8, 13, 6, i === 2 ? A : H)).join("") + [0, 1, 2].map((i) => rect(4 + i * 20, 22, 16, 8, i ? H : M)).join(""),
  "garmin-calories": () => rect(4, 8, 56, 8, H) + rect(4, 8, 18, 8, A) + rect(22, 8, 26, 8, M) + rect(4, 22, 56, 1, T) + rect(44, 20, 1.2, 6, A),
  "garmin-steps-flow": () => path("M4 30 L14 28 L24 20 L34 22 L44 12 L58 8 L58 32 L4 32Z", "none", H, 0) + path("M4 30 L14 28 L24 20 L34 22 L44 12 L58 8", A) + rect(4, 4, 20, 2.4, M),
  "garmin-stress": () => [6, 4, 10, 18, 22, 12, 5, 16, 24, 9, 4, 7].map((v, i) => rect(4 + i * 4.8, 30 - v, 3, v, v > 15 ? A : v > 8 ? M : H)).join("") + rect(4, 31, 56, 0.8, T),
  "garmin-fitness-age": () => circle(14, 16, 9, H) + circle(14, 16, 5, A) + [0, 1, 2].map((i) => rect(30, 8 + i * 8, [28, 20, 24][i], 3, i ? M : A)).join(""),
  "garmin-vo2max": () => rect(4, 26, 56, 4, H) + rect(4, 26, 40, 4, A) + path("M4 20 L16 18 L28 14 L40 15 L56 10", M) + circle(56, 10, 2.4, A),
  "garmin-intensity-minutes": () => [3, 5, 8, 11, 15, 18, 22].map((v, i) => rect(6 + i * 8, 30 - v, 6, v, i === 6 ? A : M)).join("") + rect(4, 8, 56, 0.8, T),
  "garmin-floors": () => path("M6 30 L6 24 L16 24 L16 18 L26 18 L26 12 L36 12 L36 6 L46 6", A, "none", 2) + rect(50, 6, 8, 24, H),
  "garmin-hrv": () => rect(4, 12, 56, 10, H) + path("M4 18 L12 15 L20 19 L28 14 L36 16 L44 13 L58 15", A) + circle(58, 15, 2.4, A),
  "life-gratitude": () =>circle(11, 12, 6, A) + [0, 1, 2].map((i) => rect(22, 7 + i * 8, [34, 26, 30][i], 2.4, i ? H : M)).join("") + rect(5, 26, 54, 0.8, H),
  "dc-kpi-tiles": () => [0, 1, 2, 3].map((i) => rect(4 + (i % 2) * 29, 4 + Math.floor(i / 2) * 15, 27, 13, H) + rect(8 + (i % 2) * 29, 9 + Math.floor(i / 2) * 15, 12, 4, i ? M : A)).join(""),
};

/** SVG (chuỗi) hình thu nhỏ của một loại; khoá lạ → hình cột chung. */
export function thumbSvg(key: string): string {
  const body = (SHAPES[key] ?? (() => bars([12, 20, 16, 24, 10], M) + rect(4, 33, 56, 0.8, T)))();
  return `<svg viewBox="0 0 64 36" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}
