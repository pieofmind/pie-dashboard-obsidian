// Ràng buộc nguồn của một widget: widget chỉ trỏ Entity (`collectionId`). THUẦN, ở tầng data.
// #48 — đường đọc nguồn khai phẳng đã gỡ; dữ liệu phẳng cũ chỉ còn được đọc một lần ở flat-source-migration.ts.
import { MissingCollectionError } from "./errors";
import type { CollectionDef } from "../types";
import type { DataSourceDef } from "./source-types";
import { vt } from "../i18n";

/** Đổi Entity thì View cũ (thuộc Entity cũ), dấu vân nguồn cũ và key nguồn khai phẳng sót lại (dữ liệu cũ) không còn đúng. */
const STALE_ON_REBIND = [
  "collectionId", "viewId", "sourceFingerprint",
  "sourceKind", "folder", "recursive", "tag", "includeChildren", "property", "equals", "taskPath", "taskStatus", "basesFile", "dataviewQuery",
  "connectionId", "tableId", "projectId", "tableName", "resourceType",
];

/**
 * S16.3 (AC6, S15.5/AD-3) — cfg khai `collectionId` nhưng Entity không tìm thấy trong store (đã
 * xoá, data.json hỏng...) → NỔ lỗi rõ. CẤM bắt lỗi này rồi âm thầm rơi về đọc nguồn phẳng — người
 * dùng sẽ tưởng đang đọc đúng Entity trong khi thật ra đang đọc field cũ (có thể sai/lỗi thời).
 * Không có `collectionId` (widget cũ chưa di trú, AC5) → không phải ca này, không ném gì.
 */
export function assertCollectionResolvable(cfg: Record<string, unknown>, hasSavedCollection: boolean): void {
  if (typeof cfg.collectionId === "string" && cfg.collectionId && !hasSavedCollection) {
    throw new MissingCollectionError(cfg.collectionId);
  }
}

/**
 * #48 — gắn widget vào Entity vừa chọn/tạo. Trả config MỚI: `collectionId` mới, bỏ View cũ (thuộc Entity cũ)
 * và dấu vân nguồn cũ. Không còn ghi nguồn khai phẳng — widget chỉ đọc nguồn qua Entity (AD-12 R8).
 */
export function bindEntityToConfig(cfg: Record<string, unknown>, collectionId: string): Record<string, unknown> {
  const out = Object.fromEntries(Object.entries(cfg).filter(([k]) => !STALE_ON_REBIND.includes(k)));
  return { ...out, collectionId };
}

/** Kết quả chọn nguồn nạp kiểu cột cho panel Sửa widget: có `source` hoặc có `error`, không bao giờ cả hai cùng trống. */
export type FieldTypesSource =
  | { source: DataSourceDef; collectionId: string; error?: undefined }
  | { source?: undefined; collectionId?: undefined; error: string };

/** Phần store cần để chọn nguồn — dạng cấu trúc để test bằng fake trong Node. */
export interface CollectionLookup {
  getCollection(id: string | undefined): CollectionDef | undefined;
}

/**
 * Chọn nguồn để panel Sửa widget nạp kiểu cột. Cùng luật với runtime (`resolveCollectionSpec()`):
 * chỉ đọc qua Entity, Entity mất thì báo lỗi rõ. Thứ tự: Entity của widget → Entity mượn từ widget
 * khác (bộ lọc chưa nối nguồn) → lỗi có lý do. Không trả undefined: một nhánh thoát im lặng từng
 * làm panel kẹt "Đang nạp danh sách cột của nguồn…" vĩnh viễn.
 */
export function resolveFieldTypesSource(
  cfg: Record<string, unknown>,
  store: CollectionLookup | undefined,
  fallbackCfg?: Record<string, unknown>
): FieldTypesSource {
  const own = typeof cfg.collectionId === "string" && cfg.collectionId ? cfg : undefined;
  const borrowed = typeof fallbackCfg?.collectionId === "string" && fallbackCfg.collectionId ? fallbackCfg : undefined;
  const picked = own ?? borrowed;
  if (!picked) return { error: vt("widget chưa nối Entity") };
  const collectionId = picked.collectionId as string;
  if (!store) return { error: vt("không có kho dữ liệu để tìm Entity") };
  const entity = store.getCollection(collectionId);
  if (!entity) return { error: new MissingCollectionError(collectionId).message };
  return { source: entity.source, collectionId };
}
