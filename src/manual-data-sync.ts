// #40 — chạy migration "dữ liệu nhập tay → bảng markdown" sau khi dashboard đã nạp (cần vault I/O).
// Bảng nằm ở `<thư mục dashboard>/Bảng dữ liệu/`; bản sao lưu ở thư mục plugin (không phải .md trong vault).
import { Notice, TFile, normalizePath, type Plugin } from "obsidian";
import type { DashboardStore } from "./store";
import { DEFAULT_SETTINGS } from "./types";
import { migrateManualData, planBackup, type ManualDataIO } from "./data/manual-data-migration";
import { vt } from "./i18n";

export const MANUAL_TABLE_SUBFOLDER = "Bảng dữ liệu"; // i18n-ignore: tên thư mục trong vault, đổi theo ngôn ngữ là lạc dữ liệu cũ
const BACKUP_RE = /^manual-data\.pre-40\.(\d+)\.bak\.json$/;

export async function runManualDataMigration(plugin: Plugin, store: DashboardStore): Promise<void> {
  if (store.isDegraded()) return; // phiên không lưu được → không ghi bảng mà widget không trỏ tới
  const { vault } = plugin.app;
  const base = (store.getSettings().dashboardFolder ?? DEFAULT_SETTINGS.dashboardFolder ?? "").trim();
  const folder = normalizePath(base ? `${base}/${MANUAL_TABLE_SUBFOLDER}` : MANUAL_TABLE_SUBFOLDER);
  const dir = `${vault.configDir}/plugins/${plugin.manifest.id}`;
  const io: ManualDataIO = {
    exists: (p) => vault.adapter.exists(p),
    read: (p) => vault.adapter.read(p),
    create: async (p, text) => {
      await vault.create(p, text); // vault.create ném lỗi khi file đã có — không bao giờ ghi đè
    },
    isFile: async (p) => vault.getAbstractFileByPath(p) instanceof TFile,
    ensureFolder: async (d) => {
      if (!(await vault.adapter.exists(d))) await vault.createFolder(d);
    },
    backup: async (json) => {
      try {
        // Widget lỗi mãi thì mỗi lần nạp lại chạy: bản y hệt bản mới nhất không ghi thêm, giữ tối đa 5 bản.
        const names = (await vault.adapter.list(dir)).files
          .map((f) => f.split("/").pop() ?? "")
          .filter((n) => BACKUP_RE.test(n))
          .sort((a, b) => Number(BACKUP_RE.exec(a)![1]) - Number(BACKUP_RE.exec(b)![1]));
        const existing = await Promise.all(names.map(async (n) => ({ path: `${dir}/${n}`, text: await vault.adapter.read(`${dir}/${n}`) })));
        const plan = planBackup(existing, json);
        if (plan.write) {
          const path = `${dir}/manual-data.pre-40.${Date.now()}.bak.json`;
          await vault.adapter.write(path, json);
          if ((await vault.adapter.read(path)) !== json) throw new Error(vt("bản sao lưu đọc lại không khớp"));
        }
        // Dọn bản cũ là phụ: lỗi chỉ ghi log, bản sao lưu mới đã nằm trên đĩa.
        for (const p of plan.remove) await vault.adapter.remove(p).catch((err) => console.warn(vt("[PieDashboard] #40 không xoá được bản sao lưu cũ"), p, err));
        return true;
      } catch (err) {
        console.error(vt("[PieDashboard] #40 không sao lưu được dashboard — chưa chuyển dữ liệu nhập tay"), err);
        new Notice(vt("Pie Dashboard: không sao lưu được dashboard, chưa chuyển dữ liệu nhập tay sang bảng. Xem console."), 10000);
        return false;
      }
    },
  };
  const { converted } = await migrateManualData(store, io, folder);
  if (converted) new Notice(vt("Pie Dashboard: đã chuyển dữ liệu nhập tay của {converted} widget sang bảng trong \"{folder}\".", { converted, folder }), 8000);
}
