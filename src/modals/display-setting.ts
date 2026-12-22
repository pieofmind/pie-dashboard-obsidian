// #53 (ADR-0012) — Thiết lập, mục Hiển thị: N hàng trên/dưới cùng + công tắc gom phần còn lại thành "Khác".
import { Setting } from "obsidian";
import type { DataSpec } from "../data/source-types";
import { readDisplay, setDisplay, type DisplayFrom } from "../data/display-limit";
import { vt } from "../i18n";

export interface DisplaySettingCtx {
  spec(): DataSpec;
  applySpec(next: DataSpec): void;
  rerender(): void;
}

export function renderDisplaySetting(container: HTMLElement, ctx: DisplaySettingCtx): void {
  const d = readDisplay(ctx.spec());
  new Setting(container).setName(vt("Hiển thị")).addDropdown((dd) => {
    dd.addOption("all", vt("Tất cả"));
    dd.addOption("top", vt("N hàng trên cùng"));
    dd.addOption("bottom", vt("N hàng dưới cùng"));
    dd.setValue(d.from).onChange((v) => {
      ctx.applySpec(setDisplay(ctx.spec(), { from: v as DisplayFrom }));
      ctx.rerender();
    });
  });
  if (d.from === "all") return;
  new Setting(container).setName(vt("Số điểm")).addText((t) => {
    t.inputEl.type = "number";
    t.setValue(String(d.n)).onChange((v) => {
      const n = Number(v);
      if (v.trim() && Number.isFinite(n) && n > 0) ctx.applySpec(setDisplay(ctx.spec(), { n }));
    });
  });
  new Setting(container)
    .setName(vt("Nhóm phần còn lại thành \"Khác\""))
    .setDesc(vt("Gộp theo đúng phép gộp của Chỉ số; tỉ trọng (%) vẫn tính trên tổng đầy đủ."))
    .addToggle((t) => t.setValue(d.others).onChange((v) => ctx.applySpec(setDisplay(ctx.spec(), { others: v }))));
}
