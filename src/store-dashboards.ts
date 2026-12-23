import { DashboardDef, DashboardCoverConfig, DashboardThemeConfig, WidgetInstance } from "./types";
import { emptyHistory, recordStep, redoStep, undoStep, type EditHistory } from "./edit-history";
import { StoreCore } from "./store-core";
import { StoreTemplates } from "./store-templates";

export class StoreDashboards extends StoreTemplates {
  async addDashboard(name: string, widgets: WidgetInstance[] = []): Promise<DashboardDef> {
    const theme = this.getSettings().defaultTheme;
    const d: DashboardDef = { ...StoreCore.newDashboard(name), widgets, ...(theme ? { theme: structuredClone(theme) } : {}) };
    this.data = {
      ...this.data,
      dashboards: [...this.data.dashboards, d],
      activeDashboardId: d.id,
    };
    await this.persist();
    return d;
  }


  async removeDashboard(dashboardId: string): Promise<boolean> {
    if (this.data.dashboards.length <= 1) return false;
    const dashboards = this.data.dashboards.filter((d) => d.id !== dashboardId);
    if (dashboards.length === this.data.dashboards.length) return false;
    this.editHistory.delete(dashboardId);
    const activeDashboardId =
      this.data.activeDashboardId === dashboardId
        ? dashboards[0]?.id || null
        : this.data.activeDashboardId;
    this.data = {
      ...this.data,
      dashboards,
      activeDashboardId,
    };
    await this.persist();
    return true;
  }

  async renameDashboard(dashboardId: string, name: string): Promise<boolean> {
    const trimmed = name.trim();
    if (!trimmed) return false;
    const exists = this.data.dashboards.some((d) => d.id === dashboardId);
    if (!exists) return false;
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? { ...d, name: trimmed } : d)),
    };
    await this.persist();
    return true;
  }

  async duplicateDashboard(dashboardId: string, name?: string): Promise<DashboardDef | null> {
    const source = this.data.dashboards.find((d) => d.id === dashboardId);
    if (!source) return null;
    const duplicate: DashboardDef = {
      ...(JSON.parse(JSON.stringify(source)) as DashboardDef),
      ...StoreCore.newDashboard(name?.trim() || `${source.name} Copy`),
      widgets: (source.widgets || []).map((widget) => ({
        ...widget,
        id: StoreCore.newId(),
        config: { ...(widget.config || {}) },
      })),
      locked: false,
    };
    this.data = {
      ...this.data,
      dashboards: [...this.data.dashboards, duplicate],
      activeDashboardId: duplicate.id,
    };
    await this.persist();
    return duplicate;
  }


  async updateDashboardMeta(
    dashboardId: string,
    patch: { name?: string; theme?: DashboardThemeConfig; cover?: DashboardCoverConfig; locked?: boolean; role?: "editor" | "viewer"; hideSidebar?: boolean; layout?: "data" | "search"; sidebarNav?: import("./widgets/sidebar-nav").NavGroupCfg[]; compare?: DashboardDef["compare"] }
  ): Promise<void> {
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) =>
        d.id === dashboardId
          ? {
              ...d,
              name: patch.name ?? d.name,
              theme: patch.theme ?? d.theme,
              cover: patch.cover ?? d.cover,
              locked: patch.locked ?? d.locked,
              role: patch.role ?? d.role,
              hideSidebar: patch.hideSidebar ?? d.hideSidebar,
              layout: patch.layout ?? d.layout,
              sidebarNav: patch.sidebarNav ?? d.sidebarNav,
              compare: patch.compare ?? d.compare,
            }
          : d
      ),
    };
    await this.persist();
  }

  async setDashboardRole(dashboardId: string, role: "editor" | "viewer"): Promise<void> {
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? { ...d, role } : d)),
    };
    await this.persist();
  }

  async setDashboardLocked(dashboardId: string, locked: boolean): Promise<void> {
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? { ...d, locked } : d)),
    };
    await this.persist();
  }

  /** Ghim/bỏ ghim dashboard trong switcher (S1.2) — field optional, không cần migration. */
  async setDashboardPinned(dashboardId: string, pinned: boolean): Promise<void> {
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? { ...d, pinned } : d)),
    };
    await this.persist();
  }


  /** Ghi đè toàn bộ widget của dashboard đang active (gọi sau khi kéo-thả). */
  async saveWidgets(dashboardId: string, widgets: WidgetInstance[]): Promise<void> {
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) =>
        d.id === dashboardId ? { ...d, widgets } : d
      ),
    };
    await this.persist();
  }

  async addWidget(dashboardId: string, widget: WidgetInstance): Promise<void> {
    this.checkpointWidgets(dashboardId);
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) =>
        d.id === dashboardId ? { ...d, widgets: [...d.widgets, widget] } : d
      ),
    };
    await this.persist();
  }

  /** `type` tuỳ chọn — S10.4: đổi loại biểu đồ tại chỗ, GIỮ NGUYÊN `config` (kể cả dataSpec). */
  async updateWidgetConfig(
    dashboardId: string,
    widgetId: string,
    config: Record<string, unknown>,
    type?: string
  ): Promise<void> {
    this.checkpointWidgets(dashboardId);
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) =>
        d.id === dashboardId
          ? {
              ...d,
              widgets: d.widgets.map((w) => (w.id === widgetId ? { ...w, config, ...(type ? { type } : {}) } : w)),
            }
          : d
      ),
    };
    await this.persist();
  }

  async removeWidget(dashboardId: string, widgetId: string): Promise<void> {
    this.checkpointWidgets(dashboardId);
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) =>
        d.id === dashboardId
          ? { ...d, widgets: d.widgets.filter((w) => w.id !== widgetId) }
          : d
      ),
    };
    await this.persist();
  }

  /**
   * #67 — bật/tắt phiên Undo/redo của dashboard theo Edit mode. Bật lại phiên đang có thì giữ lịch sử
   * (renderAll gọi nhiều lần trong Edit); tắt = xoá ngăn xếp.
   */
  setEditHistory(dashboardId: string, on: boolean): void {
    if (!on) this.editHistory.delete(dashboardId);
    else if (!this.editHistory.has(dashboardId)) this.editHistory.set(dashboardId, emptyHistory());
  }

  /**
   * #67 — chụp danh sách widget hiện tại thành một bước (chỉ khi dashboard đang có phiên sửa).
   * add/remove/updateWidgetConfig tự gọi; kéo/đổi cỡ thì view gọi lúc BẮT ĐẦU kéo, nên lưu bố cục
   * (saveWidgets) không thành bước riêng — xoá widget rồi lưới tự dồn vẫn chỉ là một bước Undo.
   */
  checkpointWidgets(dashboardId: string): void {
    const h = this.editHistory.get(dashboardId);
    const dash = this.data.dashboards.find((d) => d.id === dashboardId);
    if (h && dash) this.editHistory.set(dashboardId, recordStep(h, dash.widgets));
  }

  /** Dấu của bước sửa gần nhất: lịch sử bất biến nên có bước mới (hoặc hết phiên Edit) là dấu khác. */
  editHistoryMark(dashboardId: string): object | undefined {
    return this.editHistory.get(dashboardId);
  }

  /** #67 — Undo một bước sửa; false = không còn bước (hoặc không ở Edit). Chỉ đổi widget, không đụng Entity/Quan hệ. */
  async undoWidgets(dashboardId: string): Promise<boolean> {
    return this.moveHistory(dashboardId, undoStep);
  }

  /** #67 — Redo một bước vừa Undo. */
  async redoWidgets(dashboardId: string): Promise<boolean> {
    return this.moveHistory(dashboardId, redoStep);
  }

  protected async moveHistory(
    dashboardId: string,
    step: (h: EditHistory<WidgetInstance[]>, cur: WidgetInstance[]) => { history: EditHistory<WidgetInstance[]>; state: WidgetInstance[] } | null
  ): Promise<boolean> {
    const h = this.editHistory.get(dashboardId);
    const dash = this.data.dashboards.find((d) => d.id === dashboardId);
    const move = h && dash ? step(h, dash.widgets) : null;
    if (!move) return false;
    this.editHistory.set(dashboardId, move.history);
    // Ghi qua đúng đường saveWidgets (không chụp bước) → persist/file sync như mọi thao tác sửa.
    await this.saveWidgets(dashboardId, move.state);
    return true;
  }
}
