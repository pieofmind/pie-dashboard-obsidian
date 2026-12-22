// MS — row link item dùng chung (widget link-list + sidebar nav).
import { App, setIcon } from "obsidian";
import { itemKind, type NavItemCfg, type NavRow } from "../widgets/sidebar-nav";
import { ListInputSuggest } from "../views/suggest-utils";
import { vt } from "../i18n";

/** Icon lucide hay dùng — chọn từ danh sách thay vì phải nhớ tên. */
export const LINK_ICONS = [
  "", "file-text", "pencil", "check-square", "list-checks", "calendar", "clock", "folder",
  "book-open", "star", "bookmark", "target", "zap", "home", "layout-dashboard", "database",
  "bar-chart-3", "settings", "search", "link", "globe", "inbox", "tag", "users", "wallet",
  "graduation-cap", "lightbulb", "flag", "bell",
];

export interface LinkItemRowOpts {
  host: HTMLElement;
  app: App;
  item: NavItemCfg;
  index: number;
  total: number;
  /** Có danh sách → hiện thêm lựa chọn "Mở dashboard". Rỗng/thiếu → không hiện (widget không chuyển được dashboard). */
  dashboards?: Array<{ id: string; name: string }>;
  onChange: (next: NavItemCfg, repaint: boolean) => void;
  onMove: (delta: number) => void;
  onDelete: () => void;
}

/** Danh sách lệnh Obsidian ({id,name}) cho ô gợi ý loại "Chạy lệnh". */
function obsidianCommands(app: App): Array<{ id: string; name: string }> {
  const cmds = (app as unknown as { commands?: { listCommands?(): Array<{ id: string; name: string }> } }).commands;
  return cmds?.listCommands?.() ?? [];
}

/** Vẽ 1 dòng sửa link item theo lưới 4 cột (icon · icon-name/hành động · nhãn/giá trị · thao tác). */
export function renderLinkItemRow(o: LinkItemRowOpts): void {
  const { item: it, app, dashboards = [] } = o;
  const row = o.host.createDiv({ cls: "pd-navi" });
  const kind = itemKind(it);
  const value = kind === "none" ? "" : `${((it as Record<string, unknown>)[kind] ?? "") as string}`;

  /** Ghi lại mục: THAY THẾ trọn để field của loại cũ biến mất khi đổi loại. */
  const write = (patch: { label?: string; icon?: string; kind?: NavRow["kind"]; value?: string }, repaint = true) => {
    const k = patch.kind ?? kind;
    const next: NavItemCfg = { label: patch.label ?? it.label ?? "" };
    const ic = patch.icon ?? it.icon;
    if (ic) next.icon = ic;
    const v = patch.value !== undefined ? patch.value : patch.kind ? "" : value;
    // Ghi field kể cả khi RỖNG: đó là thứ giữ "loại đang chọn" giữa các lần vẽ lại.
    if (k !== "none") (next as Record<string, unknown>)[k] = v;
    o.onChange(next, repaint);
  };

  const iconBtn = row.createDiv({ cls: "pd-navi-icon", attr: { "aria-label": "Icon", role: "img" } });
  setIcon(iconBtn, it.icon || "circle-dashed");
  const iconSel = row.createEl("select", { cls: "pd-navi-iconsel" });
  LINK_ICONS.forEach((ic) => iconSel.createEl("option", { text: ic || vt("— không icon —"), value: ic }));
  if (it.icon && !LINK_ICONS.includes(it.icon)) iconSel.createEl("option", { text: it.icon, value: it.icon });
  iconSel.value = it.icon ?? "";
  iconSel.addEventListener("change", () => write({ icon: iconSel.value }));

  const label = row.createEl("input", { cls: "pd-navi-label", attr: { type: "text", placeholder: vt("Nhãn hiển thị") } });
  label.value = it.label ?? "";
  label.addEventListener("input", () => write({ label: label.value }, false));

  const tools = row.createDiv({ cls: "pd-navi-tools" });
  const btn = (icon: string, aria: string, fn: () => void, cls = "") => {
    const b = tools.createDiv({ cls: "pd-navbtn " + cls, attr: { "aria-label": aria, role: "button" } });
    setIcon(b, icon);
    b.onclick = fn;
  };
  btn("chevron-up", vt("Lên"), () => o.onMove(-1), o.index === 0 ? "is-off" : "");
  btn("chevron-down", vt("Xuống"), () => o.onMove(1), o.index === o.total - 1 ? "is-off" : "");
  btn("x", vt("Xoá mục"), () => o.onDelete(), "is-danger");

  const kindSel = row.createEl("select", { cls: "pd-navi-kind" });
  const kinds: Array<[NavRow["kind"], string]> = [
    ...(dashboards.length ? ([["dashboard", vt("Mở dashboard")]] as Array<[NavRow["kind"], string]>) : []),
    ["note", vt("Mở note")],
    ["command", vt("Chạy lệnh")],
    ["url", vt("Mở link")],
    ["none", vt("Chỉ hiển thị")],
  ];
  kinds.forEach(([k, lbl]) => kindSel.createEl("option", { text: lbl, value: k }));
  kindSel.value = kinds.some(([k]) => k === kind) ? kind : "none";
  kindSel.addEventListener("change", () => write({ kind: kindSel.value as NavRow["kind"], value: "" }));

  const valWrap = row.createDiv({ cls: "pd-navi-val" });
  const autoLabel = (text: string) => {
    if (!(label.value || "").trim() && text) label.value = text;
  };
  if (kind === "none") {
    valWrap.createSpan({ cls: "pd-navi-novalue", text: vt("Mục chỉ để hiển thị, bấm không làm gì") });
  } else if (kind === "dashboard") {
    const sel = valWrap.createEl("select", { cls: "pd-navi-in" });
    sel.createEl("option", { text: vt("— chọn dashboard —"), value: "" });
    dashboards.forEach((d) => sel.createEl("option", { text: d.name, value: d.name }));
    sel.value = dashboards.some((d) => d.name === value) ? value : "";
    sel.addEventListener("change", () => {
      autoLabel(sel.value);
      write({ value: sel.value, label: label.value });
    });
  } else if (kind === "url") {
    const inp = valWrap.createEl("input", { cls: "pd-navi-in", attr: { type: "text", placeholder: "https://…" } });
    inp.value = value;
    inp.addEventListener("input", () => write({ value: inp.value }, false));
  } else {
    const inp = valWrap.createEl("input", {
      cls: "pd-navi-in",
      attr: { type: "text", placeholder: kind === "note" ? vt("gõ tên note…") : vt("gõ tên lệnh…") },
    });
    inp.value = value;
    inp.addEventListener("input", () => write({ value: inp.value }, false));
    if (kind === "note") {
      new ListInputSuggest(app, inp, () => app.vault.getMarkdownFiles().map((f) => f.path), (v) => {
        inp.value = v;
        autoLabel(v.split("/").pop()!.replace(/\.md$/, ""));
        write({ value: v, label: label.value });
      });
    } else {
      const cmds = obsidianCommands(app);
      const cur = cmds.find((c) => c.id === value);
      if (cur) inp.value = cur.name;
      new ListInputSuggest(app, inp, () => cmds.map((c) => c.name), (name) => {
        const hit = cmds.find((c) => c.name === name);
        inp.value = name;
        autoLabel(name);
        write({ value: hit ? hit.id : name, label: label.value });
      });
    }
  }
}
