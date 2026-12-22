// Helper thuần của CollectionService (tách file cho < 800 dòng): thời hạn không-tiến-triển, khoá nguồn, canonical key.
import type { DataSourceDef } from "./source-types";
import { vt } from "../i18n";

/**
 * Chạy `start(poke)` với thời hạn KHÔNG CÓ TIẾN TRIỂN: mỗi lần `poke()` (một trang về) đếm lại từ đầu; im lặng quá `ms`
 * thì ném. Kết quả về muộn bị bỏ (không ai nghe nữa). Gốc (đo 24/11): thời hạn tổng 30 s cắt mọi lần nạp đầu của
 * bảng 85,147 dòng (tải 8–170 s) dù server vẫn trả từng trang đều đặn.
 */
export function withIdleTimeout<T>(start: (poke: () => void) => Promise<T>, ms: number): Promise<T> {
  let timer: number | undefined;
  let stall: (e: Error) => void = () => undefined;
  const idle = new Promise<never>((_, reject) => (stall = reject));
  const poke = (): void => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => stall(new Error(vt("Nguồn không trả lời sau {v0} giây", { v0: Math.round(ms / 1000) }))), ms);
  };
  poke();
  return Promise.race([start(poke), idle]).finally(() => window.clearTimeout(timer));
}

/** Hostname của kết nối (giá trị URL đầu tiên trong config) để báo lỗi — không lấy đường dẫn, query hay token. */
export function connectionHost(config: Record<string, unknown> | undefined): string {
  for (const v of Object.values(config ?? {})) {
    if (typeof v !== "string" || !/^https?:\/\//i.test(v)) continue;
    try {
      return new URL(v).hostname;
    } catch {
      /* URL hỏng: thử giá trị kế */
    }
  }
  return vt("Nguồn");
}

/** #79 — nguồn như Entity lưu (bỏ khoảng ngày service gắn lúc tải): trạng thái "Cập nhật lúc" và xoá số đã lưu theo nó. */
export function storedSource(source: DataSourceDef): DataSourceDef {
  if (source.kind !== "apijson" || !source.range) return source;
  const { range: _range, ...rest } = source;
  return rest;
}
export const statusKeyOf = (source: DataSourceDef): string => stableStringify(storedSource(source));

/** Khoá đệm → khoá nguồn gốc: bỏ danh sách cột (#77, `{"fields":[…],"source":…}`) và khoảng ngày (#79). */
export function baseKeyOf(key: string): string | undefined {
  try {
    const o = JSON.parse(key) as { fields?: unknown; rollup?: unknown; source?: DataSourceDef };
    return statusKeyOf((Array.isArray(o.fields) || o.rollup) && o.source !== undefined ? o.source : (o as DataSourceDef));
  } catch {
    return undefined;
  }
}

/** Canonical key không phụ thuộc thứ tự property (AD-4) — sort key đệ quy trước khi stringify. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(obj)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k]))
      .join(",") +
    "}"
  );
}
