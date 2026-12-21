import { App } from "obsidian";
import { DataSourceAdapter, DataSourceKind } from "./source-types";

/** Đăng ký adapter theo kind. Slice sau thêm bases/dataview (gated). */
export class AdapterRegistry {
  private map = new Map<DataSourceKind, DataSourceAdapter>();

  register(a: DataSourceAdapter): void {
    this.map.set(a.kind, a);
  }
  get(kind: DataSourceKind): DataSourceAdapter | undefined {
    return this.map.get(kind);
  }
  /** Adapter khả dụng cho kind (đã cài / hỗ trợ). */
  resolve(app: App, kind: DataSourceKind): DataSourceAdapter | undefined {
    const a = this.map.get(kind);
    return a && a.isAvailable(app) ? a : undefined;
  }
}
