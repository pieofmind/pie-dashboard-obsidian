import { App, normalizePath } from "obsidian";
import type { PackInstallPlan } from "./data/pack-install";
import { ensureFolder } from "./new-record-note";

/* Bộ cài Gói trong plugin — phía GHI vault (ADR-0010). Kế hoạch do planPackInstall (thuần, có test)
   quyết. Chỉ TẠO file mới; file đã có thì bỏ qua và báo lại, không ghi đè. */

export interface PackInstallResult {
  created: string[];
  skipped: string[];
}

export async function installPackPlan(app: App, plan: Pick<PackInstallPlan, "folders" | "writes">): Promise<PackInstallResult> {
  const created: string[] = [];
  const skipped: string[] = [];
  for (const f of plan.folders) await ensureFolder(app, f);
  for (const w of plan.writes) {
    const path = normalizePath(w.path);
    if (app.vault.getAbstractFileByPath(path)) {
      skipped.push(path);
      continue;
    }
    await ensureFolder(app, path.split("/").slice(0, -1).join("/"));
    await app.vault.create(path, w.text);
    created.push(path);
  }
  return { created, skipped };
}
