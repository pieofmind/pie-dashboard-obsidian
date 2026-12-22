import { vt } from "../i18n";
// Nền SVG trang trí (prototype/bg-layout-v1.html, anh duyệt 20/11): hình tự vẽ, màu chỉ là tên biến CSS
// (--pdbg-1..3, --pdbg-light, --pdbg-c1..5) nên đổi màu nhấn không phải vẽ lại. Hàm thuần, test trong Node.
export const BG_PATTERNS = [
  ["blobs", vt("Mảng màu")],
  ["ridges", vt("Đồi đêm")],
  ["topo", vt("Đồng mức")],
  ["flowers", vt("Đồi hoa")],
] as const;
export type BgPattern = (typeof BG_PATTERNS)[number][0];
export const isBgPattern = (v: unknown): v is BgPattern => BG_PATTERNS.some(([k]) => k === v);

/** PRNG có hạt giống: hình cố định giữa các lần vẽ. */
const rnd = (seed: number) => () => {
  seed = (Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5) | 0;
  return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296;
};
const f1 = (n: number) => n.toFixed(1);

/** Dải đồi: tổng 3 sóng sin, khép xuống đáy khung. */
function ridge(base: number, amp: number, seed: number, f: number): string {
  const r = rnd(seed);
  const k = [r() * 6, r() * 6, r() * 6];
  let d = `M0 1000 L0 ${base}`;
  for (let x = 0; x <= 1600; x += 20) {
    const y = base - amp * (Math.sin((x / 260) * f + k[0]) * 0.55 + Math.sin((x / 97) * f + k[1]) * 0.3 + Math.sin(x / 53 + k[2]) * 0.15);
    d += ` L${x} ${f1(y)}`;
  }
  return d + " L1600 1000 Z";
}

/** Khối tròn méo khép kín, nối các điểm bằng Catmull-Rom → Bezier. */
function blob(cx: number, cy: number, r: number, seed: number, n = 9): string {
  const g = rnd(seed);
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.78 + g() * 0.4);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    d += ` C${f1(p1[0] + (p2[0] - p0[0]) / 6)},${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)},${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return d + "Z";
}

const OPEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">`;

function stars(seed: number, n: number, maxY: number, fill: string, op: [number, number]): string {
  const r = rnd(seed);
  let s = "";
  for (let i = 0; i < n; i++) s += `<circle cx="${(r() * 1600).toFixed(0)}" cy="${(r() * maxY).toFixed(0)}" r="${f1(1 + r() * 2.2)}" fill="var(${fill})" opacity="${(op[0] + r() * op[1]).toFixed(2)}"/>`;
  return s;
}

const ART: Record<BgPattern, () => string> = {
  blobs: () =>
    `<path d="${blob(120, 80, 330, 3)}" fill="var(--pdbg-2)"/><path d="${blob(1500, 140, 260, 7)}" fill="var(--pdbg-1)"/>` +
    `<path d="${blob(1480, 960, 340, 11)}" fill="var(--pdbg-2)" opacity=".8"/><path d="${blob(260, 1000, 240, 5)}" fill="var(--pdbg-1)"/>` +
    `<circle cx="560" cy="150" r="54" fill="var(--pdbg-3)"/>` +
    `<path d="M1080 150 q30-40 60 0 t60 0 t60 0 t60 0 t60 0" fill="none" stroke="var(--pdbg-3)" stroke-width="14" stroke-linecap="round"/>` +
    `<path d="M1300 600 l14 30 30 14-30 14-14 30-14-30-30-14 30-14z" fill="var(--pdbg-light)" opacity=".55"/>`,
  ridges: () =>
    `<defs><radialGradient id="pdbg-glow" cx=".72" cy=".22" r=".5"><stop offset="0" stop-color="var(--pdbg-3)" stop-opacity=".55"/><stop offset="1" stop-color="var(--pdbg-1)" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="1600" height="1000" fill="url(#pdbg-glow)"/>${stars(42, 70, 480, "--pdbg-light", [0.25, 0.5])}` +
    `<circle cx="1420" cy="170" r="60" fill="var(--pdbg-light)" opacity=".85"/><circle cx="1446" cy="152" r="55" fill="var(--pdbg-surface)" opacity=".9"/>` +
    `<path d="${ridge(620, 70, 1, 1)}" fill="var(--pdbg-1)"/><path d="${ridge(720, 60, 2, 1.3)}" fill="var(--pdbg-2)" opacity=".7"/>` +
    `<path d="${ridge(830, 50, 3, 1.7)}" fill="var(--pdbg-2)"/><path d="${ridge(920, 40, 4, 2.1)}" fill="var(--pdbg-3)" opacity=".55"/>`,
  topo: () => {
    let t = "";
    for (const [cx, cy, n, seed] of [[1350, 180, 9, 13], [180, 880, 7, 29]]) {
      for (let i = 1; i <= n; i++) t += `<path d="${blob(cx, cy, i * 62, seed + i, 11)}" fill="none" stroke="var(${i % 3 ? "--pdbg-2" : "--pdbg-3"})" stroke-width="${i % 3 ? 2.5 : 4}" opacity="${(1 - i / (n + 2)).toFixed(2)}"/>`;
    }
    return t;
  },
  flowers: () => {
    const r = rnd(77);
    let fl = "";
    for (let i = 0; i < 26; i++) {
      const x = r() * 1600, y = 800 + r() * 190, sz = 4 + r() * 4;
      const petals = [0, 72, 144, 216, 288].map((a) => `<circle cx="${f1(Math.cos((a * Math.PI) / 180) * sz)}" cy="${f1(Math.sin((a * Math.PI) / 180) * sz)}" r="${f1(sz * 0.62)}" fill="var(--pdbg-c4)"/>`).join("");
      fl += `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})">${petals}<circle r="${f1(sz * 0.45)}" fill="var(--pdbg-c5)" opacity=".85"/></g>`;
    }
    const cloud = (x: number, y: number, k: number, c: string) => `<g transform="translate(${x} ${y}) scale(${k})" fill="var(${c})" opacity=".7"><rect x="-90" y="0" width="180" height="40" rx="20"/><rect x="-40" y="-26" width="110" height="40" rx="20"/></g>`;
    const bird = (x: number, y: number, k: number) => `<path transform="translate(${x} ${y}) scale(${k})" d="M-22 0 q11 -12 22 0 q11 -12 22 0" fill="none" stroke="var(--pdbg-c4)" stroke-width="4" stroke-linecap="round"/>`;
    const hill = (b: number, a: number, s: number, f: number, c: string, o: number) => `<path d="${ridge(b, a, s, f)}" fill="var(${c})" opacity="${o}"/>`;
    return (
      `<defs><linearGradient id="pdbg-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--pdbg-surface)"/><stop offset="1" stop-color="var(--pdbg-sky)"/></linearGradient></defs>` +
      `<rect width="1600" height="1000" fill="url(#pdbg-sky)"/>${stars(78, 40, 380, "--pdbg-c5", [0.2, 0.4])}` +
      `<circle cx="1330" cy="200" r="58" fill="var(--pdbg-c5)" opacity=".9"/><circle cx="1330" cy="200" r="96" fill="var(--pdbg-c5)" opacity=".08"/>` +
      cloud(330, 200, 1.1, "--pdbg-c2") + cloud(1010, 140, 0.8, "--pdbg-c2") + cloud(1480, 330, 0.9, "--pdbg-c3") +
      bird(760, 250, 1) + bird(820, 220, 0.75) + bird(560, 320, 0.9) +
      hill(560, 60, 5, 1, "--pdbg-c3", 0.8) + hill(640, 70, 6, 1.2, "--pdbg-c2", 0.9) + hill(730, 55, 7, 1.5, "--pdbg-c1", 0.9) +
      `<path d="M780 1000 C 820 900, 700 860, 760 790 S 900 720, 860 690" fill="none" stroke="var(--pdbg-c4)" stroke-width="22" stroke-linecap="round" opacity=".35"/>` +
      hill(820, 45, 8, 1.9, "--pdbg-c2", 1) + hill(910, 35, 9, 2.3, "--pdbg-c3", 1) + fl
    );
  },
};

/** Chuỗi SVG hoàn chỉnh của một nền; kiểu lạ → "". */
export function bgPatternSvg(name: unknown): string {
  return isBgPattern(name) ? OPEN + ART[name]() + "</svg>" : "";
}
