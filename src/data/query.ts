import { readProp } from "./derived-props";
import { CollectionItem, CollectionQuery, DataSpec, DateGranularity, Dimension, FilterClause, LimitSpec } from "./source-types";
import { aggregateItems, groupLabel } from "./aggregate";
import { resolveDateRange, dayStamp } from "./date-range";
import type { DateRange } from "./source-types";
import type { CalculatedField } from "../types";
import { evaluateExpr, evaluateExprValue, parseExpr } from "./expr";
import { todayLocalYmd } from "./local-date";
import { sortRows } from "./sort-rows";
import { vt } from "../i18n";

/** `String(v)` y hệt (giá trị đã thu hẹp về `{}` vẫn ra "[object Object]") — khoá nhóm/so sánh/lọc phụ thuộc đúng chuỗi này. */
const toStr = (v: unknown): string => String(v);

/**
 * S11.1 (AD-6) — phạm vi ngày → FilterClause, để control ngày phát đi như mọi lọc chéo khác:
 * KHÔNG cần state toàn cục mới, mọi widget hưởng ngay qua `mergeGlobalFilters`.
 * "Tất cả"/chưa chọn → [] (không lọc). Hai biên đều BAO GỒM (gte/lte).
 */
export function dateRangeToClauses(
  range: DateRange | undefined,
  now: Date,
  property = "date"
): FilterClause[] {
  const { from, to } = resolveDateRange(range, now);
  if (!from) return [];
  return [
    { property, op: "gte", value: dayStamp(from), range: true },
    { property, op: "lte", value: dayStamp(to), range: true },
  ];
}

/** Chuẩn hoá `DataSpec.limit` (số cũ hoặc LimitSpec) → LimitSpec đầy đủ. `n<=0`/thiếu → undefined. */
export function normalizeLimit(limit: DataSpec["limit"]): LimitSpec | undefined {
  if (limit === undefined) return undefined;
  const n = typeof limit === "number" ? limit : limit.n;
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return { n, from: typeof limit === "number" ? "top" : (limit.from ?? "top"), ...(typeof limit === "object" && limit.others ? { others: true } : {}), ...(typeof limit === "object" && limit.minRest ? { minRest: limit.minRest } : {}) };
}

function valOf(it: CollectionItem, prop: string): unknown {
  if (prop === "title") return it.title;
  if (prop === "path") return it.path;
  // `date` là field ĐÃ CHUẨN HOÁ (normalize map từ view.dateProp), KHÔNG nằm trong properties.
  // keyOf() ở tầng tổng hợp cũng coi "date" là field này — hai chỗ phải hiểu giống nhau,
  // nếu không mọi clause lọc ngày sẽ trả về rỗng sạch mà không báo lỗi.
  if (prop === "date") return it.date ?? it.properties.date;
  return readProp(it.properties, prop);
}

/** Chuỗi dạng YYYY-MM-DD (mốc người dùng chọn ở control ngày). */
function isDayStamp(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

/**
 * So sánh cho các op có thứ tự (gt/lt/gte/lte/before/after). Trả <0, 0, >0.
 *
 * Hai luật quan trọng:
 * - Cả hai vế là số → so theo SỐ (so chuỗi thì "9" > "100", sai cho thanh trượt).
 * - Mốc là NGÀY (YYYY-MM-DD) còn dữ liệu là TIMESTAMP ("2026-07-22T15:00:00Z") → so theo
 *   phần NGÀY. So chuỗi thô sẽ loại mọi bản ghi trong đúng ngày biên cuối — im lặng và rất khó thấy.
 */
function compareOrdered(v: unknown, target: unknown): number {
  const nv = Number(v);
  const nt = Number(target);
  if (v !== "" && v !== null && target !== "" && target !== null && Number.isFinite(nv) && Number.isFinite(nt)) {
    return nv - nt;
  }
  let a = toStr(v ?? "");
  const b = toStr(target ?? "");
  if (isDayStamp(b) && a.length > 10) a = a.slice(0, 10);
  return a < b ? -1 : a > b ? 1 : 0;
}

const RELATIVE_DATE = /^\{\{\s*today\s*(?:([+-])\s*(\d+))?\s*\}\}$/;

/** `{{today}}` / `{{today+N}}` / `{{today-N}}` → YYYY-MM-DD theo giờ máy; giá trị khác giữ nguyên. */
export function resolveRelativeDate(value: unknown, today: string): unknown {
  const m = typeof value === "string" ? RELATIVE_DATE.exec(value.trim()) : null;
  if (!m) return value;
  const [y, mo, d] = today.split("-").map(Number);
  const dt = new Date(y, mo - 1, d + (m[2] ? (m[1] === "-" ? -1 : 1) * Number(m[2]) : 0));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function matchClause(it: CollectionItem, raw: FilterClause, today: string): boolean {
  const value = resolveRelativeDate(raw.value, today);
  const c = value === raw.value ? raw : { ...raw, value };
  const v = valOf(it, c.property);
  // Lọc theo ngày tương đối: bản ghi không có ngày thì không thuộc "quá hạn"/"tới hạn" nào.
  if (c !== raw && (v === undefined || v === null || v === "")) return false;
  switch (c.op) {
    case "exists":
      return v !== undefined && v !== null;
    case "eq":
      return String(v) === String(c.value);
    case "neq":
      return String(v) !== String(c.value);
    case "contains":
      return toStr(v ?? "").toLowerCase().includes(toStr(c.value ?? "").toLowerCase());
    case "gt":
      return compareOrdered(v, c.value) > 0;
    case "lt":
      return compareOrdered(v, c.value) < 0;
    case "gte":
      // Thiếu giá trị thì LOẠI — item không có ngày không được lọt vào kết quả đã lọc thời gian.
      return v !== undefined && v !== null && v !== "" && compareOrdered(v, c.value) >= 0;
    case "lte":
      return v !== undefined && v !== null && v !== "" && compareOrdered(v, c.value) <= 0;
    case "before":
      return compareOrdered(v, c.value) < 0;
    case "after":
      return compareOrdered(v, c.value) > 0;
    case "in":
      return inList(v, c.value);
    case "nin":
      return !inList(v, c.value);
    default:
      return true;
  }
}

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return 1;
  if (b === undefined || b === null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return toStr(a).localeCompare(toStr(b));
}

/* ============================================================
   S18.2 (AD-12 R7/R12) — hai giai đoạn tính của CalculatedField. Khe CỐ ĐỊNH trong pipeline:
   normalize → row-calc (applyRowCalculated) → filter/cross-filter (applyQuery/mergeGlobalFilters)
   → aggregate() → aggregate-calc (applyAggregateCalculated). Đặt applyRowCalculated NGAY TRƯỚC
   filter ở đây (thứ tự trong file phản ánh thứ tự pipeline thật) vì lý do chốt ở AD-12 R12: field
   `row` phải THẤY ĐƯỢC bởi filter cục bộ của widget sở hữu — muộn hơn (đặt trong aggregate()) thì
   filter sẽ không đọc được cột vừa sinh.
   ============================================================ */

/**
 * AD-12 R7/R12 (AC1) — giai đoạn `row`: tính TRÊN TỪNG DÒNG, sau normalize, TRƯỚC aggregate().
 * Ghi kết quả vào `item.properties[field.key]` — biến trường tính toán thành một cột số BÌNH
 * THƯỜNG mà dimension/measure/filter cục bộ (`applyQuery`, `aggregate()`) đọc được y hệt field
 * thô, không cần biết gì về `CalculatedField`.
 *
 * Chỉ xử lý field có `stage: "row"` (bỏ qua `stage: "aggregate"` — đó là việc của
 * `applyAggregateCalculated`). Xử lý THEO THỨ TỰ mảng, MỘT LƯỢT (không fixpoint): field đứng SAU
 * được phép tham chiếu field đứng TRƯỚC nó trong CÙNG mảng calculated (chuỗi tính toán, vd
 * `net = profit - tax` với `profit` cũng là một field row đứng trước) — an toàn vì chu trình đã
 * bị chặn LÚC LƯU (`detectCalculatedFieldCycles`, xem `store.ts`), tại đây không cần lo chu trình.
 *
 * Bảng field tra cứu của evaluator = `item.properties` (không gồm `date`/`status`/`title` — trường
 * tính toán quảng cáo chỉ tham chiếu measure số nằm trong `properties`). Field lỗi cú pháp/tham
 * chiếu field thiếu/chia 0 → `null` (evaluateExpr/parseExpr đã tự đảm bảo, xem expr.ts) — hàm này
 * không cần xử lý gì thêm để giữ AC5.
 *
 * Không có field `row` nào (calculated rỗng/undefined) → trả NGUYÊN tham chiếu `items` (tránh một
 * lượt map + spread vô ích trên đường hot-path render mọi widget). Không mutate `items` đầu vào.
 */
export function applyRowCalculated(
  items: CollectionItem[],
  calculated: CalculatedField[] | undefined
): CollectionItem[] {
  const rowFields = (calculated ?? []).filter((f) => f.stage === "row");
  if (!rowFields.length) return items;
  const parsed = rowFields.map((f) => ({ key: f.key, ast: parseExpr(f.expr) }));
  return items.map((it) => {
    const fields: Record<string, unknown> = { ...it.properties };
    for (const { key, ast } of parsed) {
      // #61 — giá trị có kiểu: trường "Trên từng dòng" ra chữ/ngày làm Phương diện được.
      fields[key] = ast.ok ? evaluateExprValue(ast.ast, fields) : null;
    }
    return { ...it, properties: fields };
  });
}

/**
 * Helper DUY NHẤT merge global filter vào query cục bộ (AD-6). Widget KHÔNG BAO GIỜ tự viết logic merge.
 * Ngữ nghĩa: AND giữa global và local — global nối THÊM vào cuối `filter.and`, KHÔNG ghi đè local.
 * Item thiếu property đang lọc bị loại (do `matchClause` trong applyQuery xử lý clause).
 * Mảng global rỗng → trả nguyên query gốc (cùng tham chiếu). Không mutate input (immutable).
 */
export function mergeGlobalFilters(
  query: CollectionQuery | undefined,
  global: FilterClause[]
): CollectionQuery | undefined {
  if (!global.length) return query;
  const localAnd = query?.filter?.and ?? [];
  return {
    ...(query ?? {}),
    filter: {
      ...(query?.filter ?? {}),
      and: [...localAnd, ...global],
    },
  };
}

/**
 * AD-12 R12 (AC4, điểm dễ trượt #1) — cổng DUY NHẤT được phép dựng `FilterClause` để phát lên
 * Dashboard Context (cross-filter global, bấm vào chart). Trường tính toán (`row` LẪN `aggregate`
 * — không phân biệt stage, cả hai đều bị cấm như nhau) trả `null`, KHÔNG được phát: cross-filter
 * là broadcast TOÀN CỤC (AD-1), còn `matchClause` coi item THIẾU property đang lọc là bị LOẠI
 * (AD-6) — trường tính toán không tồn tại ở Entity khác nên một clause như vậy sẽ quét sạch mọi
 * widget đọc Entity khác. Đây đúng là hậu quả bản nháp R12 bỏ sót, reviewer bắt được.
 *
 * Trường `row` vẫn dùng được làm dimension/measure/filter CỤC BỘ trong CHÍNH widget sở hữu nó
 * (xem `applyRowCalculated` + `applyQuery`/`mergeGlobalFilters` phía trên) — hàm này CHỈ chặn
 * đường PHÁT ra ngoài, không chặn dùng nội bộ.
 *
 * `calculated` rỗng/undefined → không có gì để chặn, phát clause bình thường (`op: "eq"`, đúng
 * ngữ nghĩa `dispatchGroup` hiện có). Không mutate `calculated`.
 */
export function buildCrossFilterClause(
  property: string,
  value: unknown,
  calculated: CalculatedField[] | undefined
): FilterClause | null {
  if ((calculated ?? []).some((f) => f.key === property)) return null;
  return { property, op: "eq", value };
}

/** Hàm thuần: filter → sort → limit. (group để view tự xử lý.) */
export function applyQuery(items: CollectionItem[], q?: CollectionQuery, today: string = todayLocalYmd()): CollectionItem[] {
  if (!q) return items;
  let out = items;
  if (q.filter?.and?.length) out = out.filter((it) => q.filter!.and!.every((c) => matchClause(it, c, today)));
  if (q.filter?.or?.length) out = out.filter((it) => q.filter!.or!.some((c) => matchClause(it, c, today)));
  if (q.sort?.length) {
    out = [...out].sort((a, b) => {
      for (const s of q.sort!) {
        const cmp = compare(valOf(a, s.property), valOf(b, s.property));
        if (cmp) return s.direction === "desc" ? -cmp : cmp;
      }
      return 0;
    });
  }
  if (q.limit && q.limit > 0) out = out.slice(0, q.limit);
  return out;
}

/* ============================================================
   AD-10 / S9.1 — Engine tổng hợp CHUNG cho mọi chart.
   Hàm thuần (không Obsidian, không DOM) → test được bằng Node.
   ============================================================ */

/**
 * Một dòng kết quả tổng hợp. `values[i]` ứng với `spec.measures[i]`.
 *
 * S18.3 (AD-12 R14) — `null` = "không xác định" (mẫu số = 0, vd `percent-of-total` khi TỔNG toàn
 * cục bằng 0). CHỈ measure `percent-of-total` có thể sinh `null` (mọi phép còn lại — sum/count/
 * avg/min/max/median/count-distinct — không chia cho một mẫu số có thể bằng 0, xem `aggregate.ts`)
 * — không suy diễn "null nghĩa là 0" hay ngược lại ở BẤT KỲ đâu đọc mảng này (kể cả arithmetic
 * TRẦN `c.values[i] + …` từng đúng khi kiểu còn là `number[]`, xem `applyAggregateCalculated` bên
 * dưới và `chart-models.ts`/`chart-pack.ts` — mọi nơi đọc `values[i]` PHẢI kiểm `=== null` trước
 * khi tính/hiển thị, KHÔNG được `?? 0` một cách vô điều kiện (đó chính là cách "0 giả" rò ra UI).
 */
export interface AggRow {
  /** Khoá nhóm — Cross-filter lọc theo giá trị này. */
  dimension: string;
  /** Nhãn hiển thị khi khác khoá (nhóm theo "title": property title của note, khoá vẫn là tên note). */
  label?: string;
  breakdown?: string;
  /** Khoá Cột (ma trận) khi spec có `column`. */
  column?: string;
  values: Array<number | null>;
}

/** Không có dimension → gộp toàn bộ vào 1 dòng mang khoá này. */
const ALL = "__all__";

function startOfWeekMonday(d: Date): Date {
  const day = d.getDay();
  const monday = new Date(d);
  monday.setDate(d.getDate() + ((day === 0 ? -6 : 1) - day));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Khoá bucket của 1 mốc thời gian đã parse (sort được theo thứ tự chuỗi). */
function keyOfDate(d: Date, granularity: DateGranularity): string {
  if (granularity === "year") return String(d.getFullYear());
  if (granularity === "quarter") return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
  if (granularity === "month") return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  const base = granularity === "week" ? startOfWeekMonday(d) : d;
  return `${base.getFullYear()}-${pad2(base.getMonth() + 1)}-${pad2(base.getDate())}`;
}

/** Khoá bucket ngày (sort được theo thứ tự chuỗi). Ngày không parse được → null (item bị bỏ). */
function dateKey(raw: unknown, granularity: DateGranularity): string | null {
  if (raw === undefined || raw === null || toStr(raw).trim() === "") return null;
  const d = new Date(toStr(raw));
  if (Number.isNaN(d.getTime())) return null;
  return keyOfDate(d, granularity);
}

/**
 * Khoá của `n` bucket gần nhất tính đến `today` (cũ → mới), CÙNG định dạng với khoá `dimension`
 * mà `aggregate()` sinh ra khi dimension có granularity. Chart trục thời gian (spark/line) cần
 * cửa sổ CỐ ĐỊNH n mốc — kể cả mốc không có item — nên map row theo khoá này.
 */
export function dateBucketKeys(n: number, granularity: DateGranularity, today: Date = new Date()): string[] {
  const count = Math.max(1, n);
  const keys: string[] = [];
  for (let back = count - 1; back >= 0; back--) {
    const d = new Date(today);
    d.setHours(0, 0, 0, 0);
    if (granularity === "year") {
      d.setMonth(0, 1);
      d.setFullYear(d.getFullYear() - back);
    } else if (granularity === "quarter") {
      d.setDate(1);
      d.setMonth(d.getMonth() - back * 3);
    } else if (granularity === "month") {
      d.setDate(1);
      d.setMonth(d.getMonth() - back);
    } else if (granularity === "week") {
      const monday = startOfWeekMonday(d);
      monday.setDate(monday.getDate() - back * 7);
      d.setTime(monday.getTime());
    } else {
      d.setDate(d.getDate() - back);
    }
    keys.push(keyOfDate(d, granularity));
  }
  return keys;
}

/** Khoá nhóm của 1 item theo dimension. `null` = loại item khỏi kết quả (ngày hỏng/thiếu). */
function keyOf(it: CollectionItem, dim: Dimension): string | null {
  if (!dim.granularity) return groupLabel(it, dim.prop);
  // "date" hiểu CÙNG cách lọc (valOf): ngày đã chuẩn hoá, thiếu thì property `date` (#38 — note chưa qua view.dateProp).
  const raw = !dim.prop || dim.prop === "date" ? it.date ?? readProp(it.properties, "date") : readProp(it.properties, dim.prop) ?? it.date;
  return dateKey(raw, dim.granularity);
}

/**
 * S15.2 — phép tính "cộng dồn được": gộp "Khác" bằng cách CỘNG các giá trị ĐÃ tổng hợp của
 * từng nhóm vẫn ra đúng kết quả. `sum`/`count` hiển nhiên đúng; `percent-of-total` cũng đúng vì
 * percent của mỗi nhóm là tỉ trọng của MỘT sum chung — cộng các tỉ trọng lại = tỉ trọng gộp.
 * Các phép còn lại (avg/min/max/count-distinct/median) KHÔNG cộng dồn được — phải tính lại từ
 * dữ liệu thô (xem chỗ gọi `cellOf(restItems, m)` trong `aggregate()`).
 */
function isAdditiveAgg(agg: DataSpec["measures"][number]["agg"]): boolean {
  return agg === "sum" || agg === "count" || agg === "percent-of-total";
}

/** Khoá nhóm CỦA 1 AggRow — phải khớp CHÍNH XÁC cách `aggregate()` build khoá của `groups` (Map). */
function mapKeyOfRow(r: AggRow): string {
  return groupKey(r.dimension, r.breakdown, r.column);
}

function groupKey(dim: string, bd: string | undefined, col: string | undefined): string {
  return [dim, bd ?? "", col ?? ""].join("\x00");
}

/**
 * Tổng hợp items theo DataSpec — nguồn DUY NHẤT cho mọi chart (AD-10).
 * Nhóm theo `dimension` (+ `breakdown` → 2 tầng), tính từng measure bằng `aggregateItems`.
 * Không có dimension → 1 dòng `__all__`. Sort mặc định: dimension ngày → theo dimension tăng dần;
 * còn lại → theo measure[0] giảm dần. `limit` cắt sau khi sort. Không mutate input.
 */
export function aggregate(items: CollectionItem[], spec: DataSpec, opts?: { dateProp?: string }): AggRow[] {
  const measures = spec.measures.length ? spec.measures : [{ agg: "count" as const }];
  /**
   * Giá trị + cờ `has` = "nhóm CÓ ít nhất 1 giá trị số". Phân biệt được với "tổng = 0 thật":
   * aggregateItems chỉ set key cho nhóm thực sự có giá trị, nên `map.has(ALL)` là nguồn sự thật —
   * KHÔNG được suy từ `value === 0` (sum của toàn số 0 vẫn là dữ liệu thật).
   * `percent-of-total` phụ thuộc toàn cục: ở đây chỉ lấy giá trị THÔ (không prop → đếm item;
   * có prop → tổng), phần chia cho tổng làm sau khi đã có mọi nhóm.
   */
  const cellOf = (group: CollectionItem[], m: { agg: DataSpec["measures"][number]["agg"]; prop?: string }) => {
    const map =
      m.agg === "percent-of-total"
        ? m.prop
          ? aggregateItems(group, "", "sum", m.prop)
          : aggregateItems(group, "", "count")
        : aggregateItems(group, "", m.agg, m.prop, opts?.dateProp);
    return { value: map.get(ALL) ?? 0, has: map.has(ALL) };
  };

  // Gom item theo (dimension, breakdown) — Map giữ thứ tự xuất hiện → deterministic.
  const groups = new Map<string, { dimension: string; breakdown?: string; column?: string; items: CollectionItem[] }>();
  for (const it of items) {
    let dimKey = ALL;
    if (spec.dimension) {
      const k = keyOf(it, spec.dimension);
      if (k === null) continue;
      dimKey = k;
    }
    let bdKey: string | undefined;
    if (spec.breakdown) {
      const k = keyOf(it, spec.breakdown);
      if (k === null) continue;
      bdKey = k;
    }
    let colKey: string | undefined;
    if (spec.column) {
      const k = keyOf(it, spec.column);
      if (k === null) continue;
      colKey = k;
    }
    const mapKey = groupKey(dimKey, bdKey, colKey);
    const bucket = groups.get(mapKey);
    if (bucket) bucket.items.push(it);
    else groups.set(mapKey, { dimension: dimKey, breakdown: bdKey, column: colKey, items: [it] });
  }

  const byTitle = spec.dimension?.prop === "title" && !spec.dimension.granularity;
  let cells = [...groups.values()].map((g) => {
    const per = measures.map((m) => cellOf(g.items, m));
    // `cellOf` không bao giờ trả null (luôn có fallback `?? 0`) — khai kiểu `Array<number|null>`
    // NGAY TỪ ĐÂY vì bước chuẩn hoá percent-of-total ngay dưới sẽ ghi `null` vào đúng slot của nó.
    const values: Array<number | null> = per.map((c) => c.value);
    const title = byTitle ? g.items.map((it) => it.properties.title).find((t) => t != null && toStr(t).trim() !== "") : undefined;
    return {
      dimension: g.dimension,
      label: title === undefined ? undefined : toStr(title),
      breakdown: g.breakdown,
      column: g.column,
      values,
      has: per.map((c) => c.has),
    };
  });

  // S18.3 (AD-12 R14) — percent-of-total: chuẩn hoá theo TỔNG các nhóm. TỔNG = 0 (mẫu số) →
  // `null` ("không xác định" — không có gì để chia tỉ trọng), KHÔNG phải 0/NaN/Infinity. Đây là
  // MẪU SỐ, phân biệt với tử số: một nhóm có `c.values[i]` (tử số) = 0 trong khi `total` ≠ 0 vẫn
  // ra `0` THẬT ở dòng dưới (phép chia bình thường) — không bị nhầm sang null (điểm dễ trượt #1).
  measures.forEach((m, i) => {
    if (m.agg !== "percent-of-total") return;
    const total = cells.reduce((s, c) => s + (c.values[i] as number), 0);
    for (const c of cells) {
      // Tại đây `c.values[i]` LUÔN còn là số thật (chưa ai ghi null vào slot này trước) — cast an
      // toàn để đọc tử số TRƯỚC khi ghi đè slot này ở dòng kế.
      const numerator = c.values[i] as number;
      c.values[i] = total === 0 ? null : (numerator / total) * 100;
    }
  });

  // Ẩn nhóm không có giá trị số cho MỌI measure khác `count` (mặc định), trừ khi showEmpty.
  if (!spec.showEmpty) {
    const idx = measures.map((m, i) => (m.agg === "count" ? -1 : i)).filter((i) => i >= 0);
    if (idx.length) cells = cells.filter((c) => idx.some((i) => c.has[i]));
  }

  let rows: AggRow[] = cells.map((c) => ({
    dimension: c.dimension,
    ...(c.label === undefined ? {} : { label: c.label }),
    ...(c.breakdown === undefined ? {} : { breakdown: c.breakdown }),
    ...(c.column === undefined ? {} : { column: c.column }),
    values: c.values,
  }));

  const isDateDim = !!spec.dimension?.granularity;
  const sort = spec.sort ?? {
    by: isDateDim ? ("dimension" as const) : ("measure" as const),
    dir: isDateDim ? ("asc" as const) : ("desc" as const),
  };
  rows = sortRows(rows, sort);

  const lim = normalizeLimit(spec.limit);
  if (lim) {
    // minRest: phần cắt quá ít nhóm thì giữ nguyên tên từng nhóm thay vì gộp "Khác".
    const keepAll = lim.others && lim.minRest !== undefined && rows.length - lim.n < lim.minRest;
    const cut = keepAll ? [...rows] : lim.from === "bottom" ? rows.slice(-lim.n) : rows.slice(0, lim.n);
    if (lim.others) {
      const cutSet = new Set(cut);
      const rest = rows.filter((r) => !cutSet.has(r));
      if (rest.length) {
        // S15.2 — gộp "Khác" phải tôn trọng ĐÚNG phép tổng hợp của từng measure. Cộng dồn vô
        // điều kiện các giá trị ĐÃ tổng hợp (rest.reduce) chỉ đúng với sum/count/percent-of-total
        // ("cộng dồn được" — percent-of-total là tỉ trọng của một sum nên cộng percent các nhóm lại
        // vẫn ra đúng tỉ trọng gộp). SAI với avg (ra tổng các avg, không phải avg thật), min/max
        // (ra tổng các min/max, vô nghĩa), count-distinct (đếm trùng giá trị chung giữa các nhóm),
        // median (không cộng dồn được). Các phép đó phải tính LẠI trên DỮ LIỆU THÔ của các nhóm bị
        // gộp — `groups` (Map dimension→items) vẫn còn trong closure, không cần tải lại gì.
        const restItems = rest.flatMap((r) => groups.get(mapKeyOfRow(r))?.items ?? []);
        // S18.3 (AD-12 R14) — nếu measure additive (percent-of-total) đang null ở CÁC dòng bị cắt
        // (nghĩa là TỔNG TOÀN CỤC = 0 — percent-of-total null nguyên cả cột, xem chuẩn hoá phía
        // trên), Khác PHẢI null theo, KHÔNG được cộng dồn coi null như 0 (sẽ ra "Khác = 0%" giả,
        // trong khi thật ra "không có gì để tính tỉ trọng" — đúng bug reviewer chỉ ra ở mức khác).
        const values: Array<number | null> = measures.map((m, i) => {
          if (!isAdditiveAgg(m.agg)) return cellOf(restItems, m).value;
          if (rest.some((r) => r.values[i] === null)) return null;
          return rest.reduce((s, r) => s + (r.values[i] as number), 0);
        });
        cut.push({ dimension: vt("Khác"), values });
      }
    }
    rows = cut;
  }
  return rows;
}

/**
 * S18.2 (AD-12 R7/R12) — kết quả `aggregate()` cộng thêm giá trị các trường `stage:"aggregate"`.
 * Tách riêng `calculated` khỏi `values` thay vì nối thẳng vào cuối `values` — vẫn đúng SAU S18.3:
 * `calculated` là kênh của TRƯỜNG TÍNH TOÁN (chưa widget nào đọc `aggregate-calc`, xem spine AD-12
 * "Deferred: trường tính toán và cross-filter"), còn `values` là kênh của MEASURE gốc (`spec.
 * measures`) — hai nguồn null khác nhau, không nên trộn vào một mảng để người gọi còn phân biệt
 * được "measure percent-of-total mẫu-0" với "trường tính toán chia 0/thiếu toán hạng".
 *
 * (Lịch sử: bản S18.2 giữ `AggRow.values` là `number[]` THUẦN vì lúc đó CHƯA measure nào trong
 * `values` có thể null — nới kiểu sẽ vỡ giả định "luôn là số" ở hàng chục chỗ đọc arithmetic trần
 * trong widget mà không có lý do. S18.3 (AD-12 R14) đã nới `AggRow.values` thành
 * `Array<number|null>` THẬT vì `percent-of-total` giờ CÓ THỂ null khi mẫu số toàn cục = 0 — xem
 * `AggRow` ở đầu file. Đoạn nới kiểu bắt buộc đó khác PHẠM VI với quyết định giữ `calculated` tách
 * riêng ở ĐÂY, ranh giới `calculated` vẫn giữ nguyên.)
 */
export interface AggRowWithCalculated extends AggRow {
  /** `calculated[i]` ứng với `aggFields[i]` (thứ tự các field `stage:"aggregate"` trong tham số
   * `calculated` truyền vào, ĐÃ lọc bỏ field `stage:"row"`). `null` = chia 0/thiếu toán hạng (AC5). */
  calculated: Array<number | null>;
}

/**
 * AD-12 R7/R12 (AC2) — giai đoạn `aggregate`: tính SAU khi `aggregate()` đã gộp xong. Biểu thức
 * CHỈ tham chiếu measure ĐÃ GỘP — đây chính là cách chữa gốc bẫy Looker (Story S18.2): vì hàm này
 * chạy SAU `aggregate()`, bảng field truyền cho `evaluateExpr` chỉ chứa giá trị ĐÃ GỘP của từng
 * measure (`row.values[i]`), không có đường nào để lỡ tính trên từng dòng rồi cộng tỉ lệ lại.
 *
 * `measureKeys[i]` là field key ứng với `row.values[i]` (tức `spec.measures[i]` đã dùng để tạo
 * `rows` qua `aggregate()`) — hợp đồng nối `DataSpec.measures` với tham chiếu field trong biểu
 * thức `stage:"aggregate"`; người gọi (nơi biết cả `spec.measures` lẫn field key tương ứng) chịu
 * trách nhiệm truyền đúng, hàm này không tự suy. `measureKeys[i] === undefined` (measure không có
 * field key tương ứng) → không đưa vào bảng field, biểu thức tham chiếu nó nhận `null` (đúng ngữ
 * nghĩa "field thiếu" của `evaluateExpr`, không ném).
 *
 * S15.2 (AC6) — hàng "Khác" đã được `aggregate()` TÍNH LẠI đúng phép gộp TRƯỚC KHI hàm này chạy
 * (thứ tự lời gọi: `aggregate()` rồi mới `applyAggregateCalculated()`), nên ROAS của "Khác" tự
 * động là tỉ lệ của TỔNG phần dư — không cần xử lý gì thêm ở đây để giữ đúng AC6.
 *
 * Không có field `stage:"aggregate"` nào → vẫn trả mảng MỚI với `calculated: []` mỗi dòng (khác
 * `applyRowCalculated`: ở đây luôn trả shape `AggRowWithCalculated`, không trả nguyên tham chiếu
 * `AggRow[]` cũ, để người gọi không phải phân biệt hai kiểu trả về). Không mutate `rows` đầu vào.
 */
export function applyAggregateCalculated(
  rows: AggRow[],
  calculated: CalculatedField[] | undefined,
  measureKeys: Array<string | undefined>
): AggRowWithCalculated[] {
  const aggFields = (calculated ?? []).filter((f) => f.stage === "aggregate");
  const parsed = aggFields.map((f) => parseExpr(f.expr));
  return rows.map((row) => {
    const fields: Record<string, unknown> = {};
    measureKeys.forEach((key, i) => {
      if (key !== undefined) fields[key] = row.values[i];
    });
    const calcValues = parsed.map((p) => (p.ok ? evaluateExpr(p.ast, fields) : null));
    return { ...row, calculated: calcValues };
  });
}

/** Property đa giá trị (mảng) khớp khi có ít nhất 1 phần tử nằm trong danh sách. */
function inList(v: unknown, list: unknown): boolean {
  const set = (Array.isArray(list) ? list : [list]).map(String);
  return (Array.isArray(v) ? v : [v]).some((x) => set.includes(String(x)));
}
