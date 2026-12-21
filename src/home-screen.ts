// Pie Dashboard làm màn hình nhà: mở dashboard "nhà" khi khởi động và/hoặc thay tab mới.
// Phần quyết định thuần (test trong Node); main.ts chỉ nối với workspace Obsidian.

export interface HomeSettings {
  homeDashboardId?: string;
  homeOnStartup?: boolean;
  homeReplaceNewTab?: boolean;
}

/** Dashboard nhà: id đã chọn nếu còn tồn tại; không thì dashboard đang mở; không thì cái đầu tiên. */
export function resolveHomeId(s: HomeSettings, dashboards: { id: string }[], activeId: string | null): string | null {
  const has = (id: string | null | undefined) => !!id && dashboards.some((d) => d.id === id);
  if (has(s.homeDashboardId)) return s.homeDashboardId!;
  if (has(activeId)) return activeId;
  return dashboards[0]?.id ?? null;
}

/** Tab mới của Obsidian = leaf có view "empty". Chỉ thay khi bật tuỳ chọn và có dashboard để mở. */
export function shouldReplaceTab(s: HomeSettings, viewType: string | undefined, homeId: string | null): boolean {
  return !!s.homeReplaceNewTab && viewType === "empty" && !!homeId;
}
