import { vt } from "../i18n";
// Trạng thái plugin khác trong vault + nhãn tích hợp của widget. Thuần (nhận `app` dạng duck-type)
// để test trong Node; dùng chung cho widget tích hợp, khung Thêm widget và trang cài đặt.

export type PluginState = "on" | "off" | "missing";

/** Widget khai plugin nó dùng: `required` = thiếu thì widget không chạy; không thì chỉ là "dùng nếu có". */
export interface WidgetIntegration {
  id: string;
  name: string;
  required?: boolean;
}

interface AppLike {
  plugins?: { enabledPlugins?: Set<string>; manifests?: Record<string, unknown> };
  internalPlugins?: { getEnabledPluginById?(id: string): unknown; getPluginById?(id: string): unknown };
}

/** on = đang bật · off = đã cài nhưng tắt · missing = chưa cài. Plugin lõi Obsidian cũng tính. */
export function pluginState(app: unknown, id: string): PluginState {
  const a = (app ?? {}) as AppLike;
  if (a.plugins?.enabledPlugins?.has(id) || a.internalPlugins?.getEnabledPluginById?.(id)) return "on";
  if (a.plugins?.manifests?.[id] || a.internalPlugins?.getPluginById?.(id)) return "off";
  return "missing";
}

/** Nhãn trên thẻ widget trong khung Thêm widget. Bắt buộc mà chưa bật → cảnh báo; tuỳ chọn đang bật → báo "dùng". */
export function integrationBadges(
  list: WidgetIntegration[] | undefined,
  state: (id: string) => PluginState
): { text: string; warn: boolean }[] {
  return (list ?? []).flatMap<{ text: string; warn: boolean }>((it) => {
    const s = state(it.id);
    if (it.required && s !== "on") return [{ text: s === "off" ? vt("Cần bật {name}", { name: it.name }) : vt("Cần cài {name}", { name: it.name }), warn: true }];
    if (!it.required && s === "on") return [{ text: vt("Dùng {name}", { name: it.name }), warn: false }];
    return [];
  });
}

export const STATE_LABEL: Record<PluginState, string> = { on: vt("Đang bật"), off: vt("Đã cài, đang tắt"), missing: vt("Chưa cài") };
