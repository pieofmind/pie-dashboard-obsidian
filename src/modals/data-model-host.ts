// #63 — main.ts nối app + store + CollectionService cho Mô hình dữ liệu và hộp xác nhận xoá Entity.
// Theo khuôn setPlaceholderFix: caller cũ (view.ts, widget-config-modal.ts) không phải đổi chữ ký.
import type { App } from "obsidian";
import type { DashboardStore } from "../store";
import type { CollectionService } from "../data/collection-service";

export interface DataModelHost {
  app: App;
  store: DashboardStore;
  data: CollectionService;
}

let host: DataModelHost | null = null;

export function setDataModelHost(h: DataModelHost | null): void {
  host = h;
}

export function getDataModelHost(): DataModelHost | null {
  return host;
}
