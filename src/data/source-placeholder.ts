// #32 — Source còn placeholder `{{…}}` chưa thay (Gói cài dở dang) là Entity hỏng: phát hiện bằng hàm thuần,
// dùng chung cho đường đọc (CollectionService) và Quản lý dữ liệu, để hai nơi không thể lệch nhau.
import type { DataSourceDef } from "./source-types";

const PLACEHOLDER = /\{\{[^{}]*\}\}/g;

/** Mọi placeholder `{{…}}` còn trong các giá trị chuỗi của Source, kể cả lồng trong mảng/object (không trùng lặp, theo thứ tự gặp). */
export function sourcePlaceholders(source: DataSourceDef): string[] {
  const found: string[] = [];
  const seen = new WeakSet<object>();
  const walk = (v: unknown): void => {
    if (typeof v === "string") found.push(...(v.match(PLACEHOLDER) ?? []));
    else if (v && typeof v === "object" && !seen.has(v)) {
      seen.add(v);
      Object.values(v).forEach(walk);
    }
  };
  walk(source);
  return [...new Set(found)];
}
