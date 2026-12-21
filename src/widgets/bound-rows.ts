// Một đường đọc hàng cho widget có Bind (ngoài biểu đồ đi qua chart-contract.ts — ADR-0012).
// Widget đưa config + hàm vẽ; ở đây lo: phân giải Entity/View, ghép bộ lọc dashboard, nạp, nghe dữ liệu đổi
// để xin vẽ lại, bỏ kết quả về trễ sau khi widget đã gỡ, và hiện khung lỗi. Pack không tự gọi ctx.data.load
// hay resolveCollectionSpec (gate verify:bound-rows).
import type { WidgetCtx } from "../registry";
import { resolveCollectionSpec } from "../registry";
import type { CollectionItem, CollectionQuery, CollectionViewConfig, CollectionViewType } from "../data/source-types";
import { mergeGlobalFilters } from "../data/query";
import { renderWidgetError } from "./widget-error";

export type BoundSpec = ReturnType<typeof resolveCollectionSpec>;

export interface BoundOpts {
  /** View dùng khi widget không khai View (mặc định "list"). */
  fallbackView?: CollectionViewType;
  /** `false` = KHÔNG ghép bộ lọc dashboard — chỉ cho ô lọc (phải liệt kê mọi giá trị để chọn). Mặc định ghép. */
  filters?: boolean;
  /** Sửa truy vấn của Entity/View trước khi nạp (vd bỏ `limit`); bộ lọc dashboard ghép SAU bước này. */
  query?: (q: CollectionQuery | undefined) => CollectionQuery | undefined;
  /** Sửa View trước khi nạp (vd `dateProp` do widget khai). */
  view?: (v: CollectionViewConfig) => CollectionViewConfig;
  /** Đọc được từ bảng tổng hợp (#80) — chỉ khi widget không cần từng dòng thô. */
  rollup?: boolean;
  /** Gọi đồng bộ ngay khi phân giải xong Entity, trước khi nạp (dựng khung UI). Trả phần tử thì lỗi TẢI vẽ vào đó thay cho `el`. */
  onBound?: (spec: BoundSpec) => HTMLElement | void;
}

/**
 * Nạp hàng của Entity đã Bind rồi gọi `paint(items, spec)`. Mặc định theo bộ lọc dashboard (`ctx.globalFilters`,
 * view đã lọc sẵn theo Entity của widget). Dữ liệu đổi → `ctx.requestRerender()`. Lỗi tải / Entity không còn →
 * `.pd-widget-error` trong `el`. Trả hàm dọn; `undefined` khi không có dịch vụ dữ liệu hoặc Entity không phân giải được.
 */
export function loadBound(
  el: HTMLElement,
  context: string,
  c: Record<string, unknown>,
  ctx: WidgetCtx,
  paint: (items: CollectionItem[], spec: BoundSpec) => void,
  opts: BoundOpts = {}
): (() => void) | undefined {
  const data = ctx.data;
  if (!data) return undefined;
  let spec: BoundSpec;
  try {
    spec = resolveCollectionSpec(c, ctx, opts.fallbackView ?? "list");
  } catch (err) {
    renderWidgetError(el, err, context); // Entity đã xoá: nổ đồng bộ, ngoài chuỗi .then/.catch bên dưới
    return undefined;
  }
  const errorEl = opts.onBound?.(spec) || el;
  const own = opts.query ? opts.query(spec.query) : spec.query;
  const query = opts.filters === false ? own : mergeGlobalFilters(own, ctx.globalFilters || []);
  const view = opts.view ? opts.view(spec.view) : spec.view;
  let cancelled = false;
  const unsub = data.subscribe(() => ctx.requestRerender?.());
  data
    .load(spec.source, query, view, opts.rollup ? { rollup: true } : undefined)
    .then((items) => !cancelled && paint(items, spec))
    .catch((err) => !cancelled && renderWidgetError(errorEl, err, context));
  return () => {
    cancelled = true;
    unsub();
  };
}
