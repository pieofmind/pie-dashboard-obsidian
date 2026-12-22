import { StoreDashboards } from "./store-dashboards";

/**
 * Store: đọc/ghi layout (data.json) qua Plugin.loadData/saveData.
 * Cập nhật theo kiểu bất biến — luôn trả object mới, không mutate tại chỗ.
 *
 * Tách theo loại dữ liệu, mỗi tầng kế thừa tầng dưới (một chủ sở hữu cho `data`):
 *   store-core       trạng thái, nạp/ghi data.json, sao lưu/khôi phục, chế độ file, settings, getter
 *   store-entities   Entity, View, Quan hệ, bố cục Mô hình dữ liệu, gắn Entity vào Dashboard
 *   store-templates  template, xuất/nhập dashboard, sao lưu người dùng
 *   store-dashboards CRUD dashboard, widget, Undo/redo
 *   store-migrate    chuỗi migration data.json (store-migrate-legacy: các bước v1–v9)
 */
export class DashboardStore extends StoreDashboards {}

export { migratePluginData } from "./store-migrate";
export { deriveDataSpec } from "./store-migrate-legacy";
export type { DashboardFileBackend, FileDashboardInput } from "./store-core";
