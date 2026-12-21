// Ngữ cảnh chung cho các màn trong Cài đặt kiểu B.
import { TFile, type App } from "obsidian";
import type PieDashboardPlugin from "../main";
import type { DashboardStore } from "../store";
import { getThemePreset } from "../themes";
import type { DashboardThemeConfig, PluginSettings } from "../types";
import type { PreviewFacts } from "./settings-preview";

export interface SettingsCtx {
  app: App;
  plugin: PieDashboardPlugin;
  store: DashboardStore;
  settings: () => PluginSettings;
  update: (patch: Partial<PluginSettings>) => Promise<void>;
  /** Vẽ lại cả trang (sau khi lưu xong). */
  rerender: () => void;
  /** Chỉ vẽ lại khung xem trước, dùng khi đang kéo thanh trượt. */
  repaintPreview: (theme: DashboardThemeConfig) => void;
}

/** Giao diện cho dashboard mới: theo cài đặt, chưa đặt thì là theme Obsidian. */
export function baseTheme(s: PluginSettings): DashboardThemeConfig {
  return structuredClone(s.defaultTheme ?? getThemePreset("obsidian"));
}

export async function saveTheme(ctx: SettingsCtx, patch: Partial<DashboardThemeConfig>): Promise<void> {
  await ctx.update({ defaultTheme: { ...baseTheme(ctx.settings()), ...patch } });
  ctx.rerender();
}

export function resolveImage(app: App, src: string): string {
  if (/^https?:\/\//.test(src)) return src;
  const clean = src.replace(/^\[\[|\]\]$/g, "").trim();
  const f = app.metadataCache.getFirstLinkpathDest(clean, "") ?? app.vault.getAbstractFileByPath(clean);
  return f instanceof TFile ? app.vault.getResourcePath(f) : src;
}

export function previewFacts(store: DashboardStore): PreviewFacts {
  const all = store.getAll();
  return {
    stats: [
      ["Dashboard", all.length],
      ["Widget", all.reduce((n, d) => n + d.widgets.length, 0)],
      ["Entity", store.getCollections().length],
      ["View", store.getViews().length],
    ],
    names: all.map((d) => d.name),
  };
}
