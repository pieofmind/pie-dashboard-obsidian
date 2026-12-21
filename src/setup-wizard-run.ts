// Mở wizard "Dựng dashboard mới" và tạo dashboard từ kết quả. Dùng chung cho Cài đặt và nút Dashboard mới.
import type { App } from "obsidian";
import { PATTERN_DEFAULTS } from "./data/dashboard-bg";
import { isBgPattern } from "./data/bg-patterns";
import { SetupWizardModal } from "./modals/setup-wizard-modal";
import type { WidgetDef } from "./registry";
import { baseTheme } from "./settings/settings-context";
import { DashboardStore } from "./store";

export function openSetupWizard(app: App, store: DashboardStore, defs: WidgetDef[], after: () => void): void {
  new SetupWizardModal(app, defs, async (r) => {
    const widgets = r.widgets.map((p) => ({ id: DashboardStore.newId(), type: p.type, x: p.x, y: p.y, w: p.w, h: p.h, config: {} }));
    const d = await store.addDashboard(r.name, widgets);
    const theme = d.theme ?? baseTheme(store.getSettings());
    const background = isBgPattern(r.pattern) ? { ...PATTERN_DEFAULTS, src: "", pattern: r.pattern } : undefined;
    await store.updateDashboardMeta(d.id, { layout: r.layout, theme: { ...theme, background } });
    after();
  }).open();
}
