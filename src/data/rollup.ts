// #80 — Bảng tổng hợp plugin tự dựng cho Entity lớn (Q10). THUẦN (không DOM, không vault).
// Mỗi dòng gộp = một tổ hợp giá trị của các cột phân nhóm + số dòng thô + phần gộp của từng cột số
// (tổng, số giá trị, nhỏ nhất, lớn nhất). Widget đọc dòng gộp như bản ghi; aggregate.ts nhận ra dòng gộp qua
// ROLLUP_ROWS và cộng phần gộp, nên tổng/đếm/trung bình/min/max ra đúng như trên dữ liệu thô.
import { readProp } from "./derived-props";
import type { CollectionItem, RawRecord } from "./source-types";

/** Số dòng thô của một dòng gộp. Bản ghi có khoá này là dòng của bảng tổng hợp. */
export const ROLLUP_ROWS = "__pd_rows";
/** "title" trong kế hoạch = tên dòng thô (record.title), không phải một cột. */
export const TITLE_KEY = "title";

export type RollupPart = "sum" | "n" | "min" | "max";

/** Khoá phần gộp của cột số `field` trên dòng gộp. */
export function partKey(field: string, part: RollupPart): string {
  return `${field}::pd_${part}`;
}

/** Kế hoạch gộp của một nguồn: suy từ cấu hình widget (rollup-plan.ts). */
export interface RollupPlan {
  /** Cột phân nhóm (Phương diện, Breakdown, bộ lọc, lọc chéo, khoá Quan hệ, Field ngày…). */
  keys: string[];
  /** Cột số cần phần gộp (Chỉ số tổng/đếm/trung bình/min/max). */
  measures: string[];
  /** Cột ngày có giờ cắt về ngày (giờ máy) — mức mịn nhất widget dùng là ngày. */
  dayKeys: string[];
  /** Cột ngày để lần sau chỉ tải phần mới (từ ngày lớn nhất đã có). */
  since?: string;
}

/** Số dòng thô nếu `props` là dòng gộp; undefined = dòng thô thường. */
export function rollupWeight(props: Record<string, unknown>): number | undefined {
  const n = props[ROLLUP_ROWS];
  return typeof n === "number" ? n : undefined;
}

/** Mảng bản ghi đến từ bảng tổng hợp? */
export function isRollupItems(items: readonly CollectionItem[]): boolean {
  return items.some((it) => rollupWeight(it.properties) !== undefined);
}

/** Số dòng thô đứng sau các bản ghi (dòng gộp đếm theo số dòng thô của nó). */
export function rawCount(items: readonly CollectionItem[]): number {
  return items.reduce((s, it) => s + (rollupWeight(it.properties) ?? 1), 0);
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** Ngày có giờ → đầu ngày theo giờ máy ("YYYY-MM-DDT00:00:00", không "Z": đọc lại vẫn là giờ máy). Giá trị khác giữ nguyên. */
export function dayOf(v: unknown): unknown {
  if (typeof v !== "string" || v.length <= 10) return v;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T00:00:00`;
}

/** "YYYY-MM-DD" theo giờ máy của một giá trị ngày; "" khi không phải ngày. */
export function dayStr(v: unknown): string {
  const s = `${(dayOf(v) ?? "") as string}`;
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : "";
}

/** Ngày lớn nhất của cột `field` trên các dòng gộp; "" khi không có. */
export function maxDay(rows: readonly RawRecord[], field: string): string {
  let max = "";
  for (const r of rows) {
    const d = dayStr(r.frontmatter?.[field]);
    if (d > max) max = d;
  }
  return max;
}

/**
 * Làm mới ngầm tải lại trọn chừng này ngày gần nhất (thay cả ngày: dòng sửa hoặc xoá trong cửa sổ đều đúng). Nguồn như
 * Meta ads đồng bộ lại số 7–28 ngày trước, nên cửa sổ phải dài hơn thế. Sửa cũ hơn → lần dựng toàn bộ hằng ngày bắt.
 */
export const ROLLUP_REFRESH_DAYS = 30;
/** Tự dựng lại toàn bộ tối đa mỗi chừng này (sửa ngoài cửa sổ, dòng không có ngày). */
export const ROLLUP_FULL_EVERY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD" lùi `n` ngày (giờ máy). */
export function daysBefore(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(y, m - 1, d - n);
  return `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
}

/** "YYYY-MM-DD" lùi một ngày (biên giờ máy ↔ giờ máy chủ). */
export function dayBefore(day: string): string {
  return daysBefore(day, 1);
}

/**
 * Cộng dồn từng trang dòng thô vào bảng tổng hợp. Chỉ chép giá trị ra dòng gộp, không giữ tham chiếu tới dòng
 * thô nào → bộ nhớ theo số dòng gộp, không theo số dòng thô. `seed` = dòng gộp cũ (cập nhật phần mới).
 */
export class RollupBuilder {
  private groups = new Map<string, RawRecord>();
  private dayKeys: Set<string>;
  /** Tổng số dòng thô đã gộp (kể cả của `seed`). */
  rawRows = 0;

  constructor(private plan: RollupPlan, seed: readonly RawRecord[] = []) {
    this.dayKeys = new Set(plan.dayKeys);
    for (const r of seed) {
      const fm = r.frontmatter ?? {};
      this.groups.set(this.keyOf(plan.keys.map((k) => (k === TITLE_KEY ? r.title ?? "" : fm[k]))), r);
      this.rawRows += rollupWeight(fm) ?? 0;
    }
  }

  private keyOf(values: unknown[]): string {
    return JSON.stringify(values);
  }

  private newRow(title: string, values: unknown[]): RawRecord {
    const fm: Record<string, unknown> = {};
    this.plan.keys.forEach((k, i) => {
      if (k !== TITLE_KEY && values[i] !== undefined) fm[k] = values[i];
    });
    fm[ROLLUP_ROWS] = 0;
    for (const f of this.plan.measures) {
      fm[partKey(f, "sum")] = 0;
      fm[partKey(f, "n")] = 0;
      fm[partKey(f, "min")] = null;
      fm[partKey(f, "max")] = null;
    }
    return { title, frontmatter: fm, extra: { remote: true, rollup: true } };
  }

  /** Gộp một trang. Trang có thể bị bỏ ngay sau lời gọi. */
  add(records: readonly RawRecord[]): void {
    for (const r of records) {
      const src = r.frontmatter ?? {};
      const values = this.plan.keys.map((k) => (k === TITLE_KEY ? r.title ?? "" : this.dayKeys.has(k) ? dayOf(src[k]) : src[k]));
      const key = this.keyOf(values);
      let row = this.groups.get(key);
      if (!row) {
        row = this.newRow(String(r.title ?? ""), values);
        this.groups.set(key, row);
      }
      const fm = row.frontmatter!;
      fm[ROLLUP_ROWS] = (fm[ROLLUP_ROWS] as number) + 1;
      this.rawRows++;
      for (const f of this.plan.measures) {
        // Cùng luật số với aggregateItems: thiếu / rỗng / không phải số → bỏ, không phải 0.
        const raw = readProp(src, f);
        const num = Number(raw);
        if (raw === undefined || raw === null || raw === "" || !Number.isFinite(num)) continue;
        fm[partKey(f, "sum")] = (fm[partKey(f, "sum")] as number) + num;
        fm[partKey(f, "n")] = (fm[partKey(f, "n")] as number) + 1;
        const lo = fm[partKey(f, "min")] as number | null;
        const hi = fm[partKey(f, "max")] as number | null;
        fm[partKey(f, "min")] = lo === null ? num : Math.min(lo, num);
        fm[partKey(f, "max")] = hi === null ? num : Math.max(hi, num);
      }
    }
  }

  /** Dòng gộp hiện có. */
  rows(): RawRecord[] {
    return [...this.groups.values()];
  }
}
