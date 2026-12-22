// #31 — Kiểu widget gộp: một Kiểu cho mỗi nhóm trùng (data/kind-merge.ts), ô "Kiểu dáng" chọn biến thể.
// Mỗi biến thể vẫn là renderer CŨ, nhận nguyên inst/config → hiển thị y hệt trước khi gộp. Ô của biến thể chỉ
// hiện khi chọn biến thể đó. Cùng khuôn Kiểu Bộ lọc (#39, control-pack.ts `filterWidget`).
import type { WidgetDef, WidgetField } from "../registry";
import { resolveWidgetShell } from "../registry";
import { KIND_GROUPS } from "../data/kind-merge";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/** Nhãn biến thể trong ô Kiểu dáng (không dùng title cũ: hai Kiểu "Thao tác nhanh" trùng tên). */
const STYLE_LABELS: Record<string, string> = {
  quote: vt("Trích dẫn"),
  "quote-author": vt("Có tác giả + ảnh"),
  "quote-gradient": vt("Nền gradient"),
  affirmation: vt("Lời khẳng định"),
  verse: vt("Vần thơ"),
  "word-of-day": vt("Từ vựng hôm nay"),
  clock: vt("Đồng hồ"),
  "world-clock": vt("Giờ thế giới"),
  "period-progress": vt("Thanh Năm/Tháng/Tuần"),
  "life-progress": vt("Tiến trình thời gian"),
  "link-list": vt("Danh sách link"),
  "quick-actions": vt("Lưới thao tác"),
  "quick-action": vt("Một thao tác"),
  banner: "Banner",
  hero: "Hero",
  image: vt("Ảnh"),
  "photo-featured": vt("Ảnh nổi bật"),
  "photo-of-day": vt("Ảnh của ngày"),
  "mood-image": vt("Cảm hứng thị giác"),
  "search-bar": vt("Thanh tìm kiếm"),
  "plugin-search": vt("Kết quả Omnisearch"),
};

const variantsOf = new Map<string, Record<string, WidgetDef>>();

/** Biến thể (renderer gốc) của một Kiểu gộp, theo giá trị Kiểu dáng. */
export function kindVariants(type: string): Record<string, WidgetDef> {
  return variantsOf.get(type) ?? {};
}

/** Ô của các biến thể: ô giống hệt nhau giữa nhiều biến thể gộp thành một, hiện khi chọn bất kỳ biến thể nào trong số đó. */
function variantFields(styleKey: string, variants: Array<[string, WidgetDef]>): WidgetField[] {
  const out: WidgetField[] = [];
  const sig = new Map<string, WidgetField>();
  for (const [style, def] of variants) {
    for (const f of def.fields ?? []) {
      const key = JSON.stringify(f);
      const hit = sig.get(key);
      if (hit) hit.dependsOn!.values.push(style);
      else {
        const g: WidgetField = { ...f, dependsOn: { key: styleKey, values: [style] } };
        sig.set(key, g);
        out.push(g);
      }
    }
  }
  return out;
}

function mergeKind(styleKey: string, variants: Array<[string, WidgetDef]>): WidgetDef {
  const [first, base] = variants[0];
  const byStyle = Object.fromEntries(variants);
  const pick = (c: Record<string, unknown>): WidgetDef => byStyle[toText(c?.[styleKey] ?? first)] ?? base;
  const integrates = variants.flatMap(([, d]) => d.integrates ?? []);
  return {
    ...base,
    fields: [
      { key: styleKey, label: vt("Kiểu dáng"), type: "select", options: variants.map(([s]) => s), optionLabels: Object.fromEntries(variants.map(([s]) => [s, STYLE_LABELS[s] ?? s])) },
      ...variantFields(styleKey, variants),
    ],
    integrates: integrates.length ? integrates : undefined,
    bare: undefined,
    flush: undefined,
    shell: (c) => resolveWidgetShell(pick(c), c),
    hugContent: (c) => {
      const h = pick(c).hugContent;
      return typeof h === "function" ? h(c) : !!h;
    },
    render: (el, inst, ctx) => pick(inst.config ?? {}).render(el, inst, ctx),
  };
}

/** Thay Kiểu giữ lại bằng Kiểu gộp, bỏ các Kiểu bị gộp khỏi danh sách; Kiểu khác giữ nguyên thứ tự. */
export function mergeStaticKinds(defs: WidgetDef[]): WidgetDef[] {
  const byType = new Map(defs.map((d) => [d.type, d]));
  const absorbed = new Set<string>();
  const merged = new Map<string, WidgetDef>();
  for (const g of KIND_GROUPS) {
    const variants = g.variants.map((v) => [v, byType.get(v)] as [string, WidgetDef | undefined]).filter((x): x is [string, WidgetDef] => !!x[1]);
    if (!variants.length || variants[0][0] !== g.type) continue;
    variantsOf.set(g.type, Object.fromEntries(variants));
    merged.set(g.type, mergeKind(g.styleKey, variants));
    variants.slice(1).forEach(([v]) => absorbed.add(v));
  }
  return defs.filter((d) => !absorbed.has(d.type)).map((d) => merged.get(d.type) ?? d);
}
