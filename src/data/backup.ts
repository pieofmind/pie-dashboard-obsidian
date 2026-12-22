// Sao lưu toàn bộ dashboard ra một file JSON trong vault và nhập lại kiểu chỉ-thêm (không ghi đè cái đang có).
import type { PluginData } from "../types";
import { vt } from "../i18n";

export const BACKUP_FORMAT = "pie-dashboard-backup";

export interface DashboardBackup {
  format: typeof BACKUP_FORMAT;
  exportedAt: string;
  data: Omit<PluginData, "settings"> & { settings: Omit<NonNullable<PluginData["settings"]>, "secrets"> };
}

/** Bỏ token/khoá (settings.secrets) để file sao lưu đưa người khác hay đồng bộ đi đâu cũng không lộ. */
export function buildBackup(data: PluginData, now = new Date()): DashboardBackup {
  const { secrets: _secrets, ...settings } = data.settings ?? {};
  return { format: BACKUP_FORMAT, exportedAt: now.toISOString(), data: { ...data, settings } };
}

export function parseBackup(raw: unknown): DashboardBackup {
  const b = raw as Partial<DashboardBackup> | null;
  if (!b || b.format !== BACKUP_FORMAT || !Array.isArray(b.data?.dashboards)) throw new Error(vt("Không phải file sao lưu Pie Dashboard"));
  return b as DashboardBackup;
}

/** Dashboard trong bản sao lưu mà vault chưa có (khớp theo id hoặc tên) → kèm Entity/View để nhập. */
export function missingBundles(backup: DashboardBackup, existing: Array<{ id: string; name: string }>) {
  const ids = new Set(existing.map((d) => d.id));
  const names = new Set(existing.map((d) => d.name));
  return backup.data.dashboards
    .filter((d) => !ids.has(d.id) && !names.has(d.name))
    .map((dashboard) => ({ dashboard, collections: backup.data.collections ?? [], views: backup.data.views ?? [], relations: backup.data.relations ?? [] }));
}
