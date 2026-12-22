import { WorkspaceLeaf } from "obsidian";
import type { App } from "obsidian";
import type { WidgetDef } from "../registry";
import { h, lifeCard, str } from "./life-kit";
import { empty } from "./life-tracker-pack";
import { embeddableViewTypes } from "./integration-models";
import { vt } from "../i18n";

type ViewApp = App & { viewRegistry?: { viewByType?: Record<string, unknown> } };

function viewTypes(app: App): string[] {
  return embeddableViewTypes(Object.keys((app as ViewApp).viewRegistry?.viewByType ?? {}));
}

/** Màn hình của plugin khác (Pie Tasks, Pie Study…) nhúng trong widget. */
export const pluginViewWidget: WidgetDef = {
  type: "plugin-view",
  title: vt("Màn hình plugin"),
  icon: "app-window",
  desc: vt("Nhúng màn hình của một plugin khác (Pie Tasks, Pie Study…) vào dashboard"),
  defaultSize: { w: 6, h: 8 },
  category: "personal",
  shell: "flush",
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "viewType", label: vt("Loại màn hình (để trống để xem danh sách)"), type: "text", placeholder: "pie-tasks-view" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const type = str(c.viewType, "");
    const body = lifeCard(el, { title: str(c.title, type || vt("Màn hình plugin")), icon: "app-window", type: vt("Màn hình"), sub: "", cls: "pdw-pview" });
    const types = viewTypes(ctx.app);
    if (!type || !types.includes(type)) {
      empty(body, type ? vt("Không có màn hình \"{type}\" (plugin tắt?). Có sẵn:", { type }) : vt("Chọn loại màn hình trong Sửa widget. Có sẵn:"));
      h(body, "div", "font-size:11.5px;opacity:.75;padding:0 8px 8px;word-break:break-all").setText(types.join(", ") || vt("(không có)"));
      return;
    }
    // Thân thẻ giãn hết chiều cao còn lại; màn hình nhúng phủ kín thân (Obsidian tự đo leaf theo khung chứa).
    body.addClass("pd-u-grow-auto");
    const host = h(body, "div", "position:relative;flex:1 1 auto;min-height:200px;overflow:hidden", undefined, "pdw-pview-host");
    let leaf: (WorkspaceLeaf & { containerEl: HTMLElement }) | null = null;
    // Chỉ dựng màn hình khi widget hiện trên màn — plugin nặng không chạy ngầm cho thẻ ở cuối trang.
    const io = new IntersectionObserver((es) => {
      if (leaf || !es.some((e) => e.isIntersecting)) return;
      try {
        // shortcut: hàm tạo WorkspaceLeaf là nội bộ Obsidian (Hearth dùng y vậy) — vỡ khi Obsidian đổi thì widget báo lỗi, không sập trang.
        const Ctor = WorkspaceLeaf as unknown as new (app: App) => WorkspaceLeaf & { containerEl: HTMLElement };
        leaf = new Ctor(ctx.app);
        host.appendChild(leaf.containerEl);
        leaf.containerEl.addClass("pd-u-abs-fill");
        void leaf.setViewState({ type, active: false }).catch(() => empty(host, vt("Plugin không mở được màn hình này")));
      } catch {
        empty(host, vt("Obsidian bản này không cho nhúng màn hình"));
      }
    });
    io.observe(host);
    return () => {
      io.disconnect();
      leaf?.detach();
    };
  },
};
