// #34 (ADR-0012) — ô "Loại biểu đồ" đầu tab Thiết lập (chỉ ở chế độ sửa): bấm mở lưới icon ba nhóm.
// #44: thêm nhóm "Hợp với <Entity>" thẻ lớn đầu lưới, ô tìm, hình thu nhỏ riêng. Loại không hợp vẫn hiện (mờ, rê chuột ra lý do); rê chuột loại hợp thì khung Xem trước vẽ thử loại đó.
import { setIcon } from "obsidian";
import type { WidgetDef } from "../registry";
import { filterTypeGrid, typeGridModel, type FitCtx, type TypeGridEntry, type TypeGridGroup } from "../widgets/chart-switch";
import { thumbSvg } from "../widgets/chart-thumbs";
import { vt } from "../i18n";

export interface ChartTypeFieldOpts {
  defs: WidgetDef[];
  current: WidgetDef;
  cfg: Record<string, unknown>;
  /** #44 — ngữ cảnh ngữ nghĩa Field để đánh dấu "Hợp". */
  fit?: FitCtx;
  /** Người dùng bấm chọn một loại hợp. */
  onPick: (entry: TypeGridEntry) => void;
  /** Rê chuột vào loại hợp (null = rời lưới) — để vẽ Xem trước. */
  onHover: (entry: TypeGridEntry | null) => void;
}

function thumb(host: HTMLElement, e: TypeGridEntry): void {
  const span = host.createSpan({ cls: "pd-ctype-th" });
  const svg = new DOMParser().parseFromString(thumbSvg(e.view ? `collection:${e.view}` : e.type), "image/svg+xml").documentElement;
  span.appendChild(span.doc.importNode(svg, true));
}

function tile(host: HTMLElement, e: TypeGridEntry, o: ChartTypeFieldOpts, big = false): void {
  const btn = host.createEl("button", {
    cls: `pd-ctype-tile${e.current ? " is-on" : ""}${e.reason ? " is-off" : ""}${big ? " is-big" : ""}`,
    attr: { type: "button", title: e.reason ? `${e.title} — ${e.reason}` : e.fit ? vt("{title} — Hợp: {fit}", { title: e.title, fit: e.fit }) : e.title, "aria-disabled": e.reason ? "true" : "false" },
  });
  thumb(btn, e);
  btn.createSpan({ cls: "pd-ctype-nm", text: e.title });
  if (e.fit && !big) btn.createSpan({ cls: "pd-ctype-fit", text: vt("Hợp") });
  if (e.reason) return;
  btn.addEventListener("mouseenter", () => o.onHover(e));
  btn.onclick = () => o.onPick(e);
}

function group(host: HTMLElement, g: TypeGridGroup, o: ChartTypeFieldOpts, searching: boolean, sub = false): void {
  const all = [...g.entries, ...(g.subgroups ?? []).flatMap((s) => s.entries)];
  if (!all.length) return;
  const fitGroup = g.id === "fit";
  const title = fitGroup ? vt("Hợp với {v0}", { v0: o.fit?.entityName ?? vt("dữ liệu này") }) : g.title;
  const head = host.createDiv({ cls: `pd-ctype-gh${sub ? " is-sub" : ""}`, text: `${title} · ${all.length}` });
  const tiles = host.createDiv({ cls: `pd-ctype-tiles${fitGroup ? " is-fit" : ""}` });
  // Nhóm không có loại nào hợp (thường là Chuyên dụng) thu gọn thành một dòng, bấm Mở mới hiện.
  if (!sub && !searching && !fitGroup && all.every((e) => e.reason)) {
    tiles.hide();
    const open = head.createEl("button", { cls: "pd-ctype-open", text: vt("Chưa loại nào hợp · Mở"), attr: { type: "button" } });
    open.onclick = () => { tiles.show(); open.remove(); };
  }
  g.entries.forEach((e) => tile(tiles, e, o, fitGroup));
  (g.subgroups ?? []).forEach((s) => group(host, s, o, searching, true));
}

/** Vẽ ô "Loại biểu đồ" + lưới (đóng sẵn). */
export function renderChartTypeField(container: HTMLElement, o: ChartTypeFieldOpts): void {
  const groups = typeGridModel(o.defs, o.current, o.cfg, o.fit);
  const cur = groups.flatMap((g) => [...g.entries, ...(g.subgroups ?? []).flatMap((s) => s.entries)]).find((e) => e.current);
  if (!cur) return; // Kiểu không có Bind (đồng hồ, ghi chú…) đứng ngoài bộ đổi.
  const field = container.createDiv({ cls: "pd-ctype-field" });
  field.createDiv({ cls: "pd-config-section-label", text: vt("Loại biểu đồ") });
  const btn = field.createEl("button", { cls: "pd-ctype-cur", attr: { type: "button", "aria-expanded": "false" } });
  setIcon(btn.createSpan({ cls: "pd-ctype-ic" }), cur.icon);
  btn.createSpan({ text: cur.title });
  field.createDiv({ cls: "pd-config-hint", text: vt("Đổi loại giữ Nguồn, Phương diện, Chỉ số.") });
  const grid = field.createDiv({ cls: "pd-ctype-grid" });
  grid.hide();
  grid.addEventListener("mouseleave", () => o.onHover(null));
  const search = grid.createEl("input", { cls: "pd-ctype-search", attr: { type: "search", placeholder: vt("Tìm loại… (vd: cột, tròn)") } });
  const body = grid.createDiv({ cls: "pd-ctype-body" });
  const paint = () => {
    body.empty();
    const q = search.value;
    const shown = filterTypeGrid(groups, q);
    if (!shown.length) body.createDiv({ cls: "pd-config-hint", text: vt("Không có loại nào khớp") });
    shown.forEach((g) => group(body, g, o, !!q.trim()));
  };
  search.addEventListener("input", paint);
  paint();
  btn.onclick = () => {
    const open = !grid.isShown();
    grid.toggle(open);
    btn.setAttribute("aria-expanded", String(open));
  };
}
