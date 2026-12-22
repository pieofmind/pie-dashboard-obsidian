// #52 (ADR-0012) — Thiết lập, mục Phương diện: công tắc Xem chi tiết, danh sách Phương diện xếp thứ tự
// (Phương diện không phải ngày), và Cấp độ chi tiết mặc định (= Phương diện lưu trong Widget).
import { Setting } from "obsidian";
import type { DataSpec, DateGranularity } from "../data/source-types";
import { drillDimsOf, drillOn, drillState } from "../data/drill";
import { setDimension } from "../data/data-panel";
import { optionLabel } from "../option-labels";
import { vt } from "../i18n";

export interface DrillSettingCtx {
  cfg: Record<string, unknown>;
  spec(): DataSpec;
  applySpec(next: DataSpec): void;
  rerender(): void;
  /** Ô nhập Field có gợi ý của modal. */
  addPropertyInput(setting: Setting, onPick: (v: string) => void): void;
}

export function renderDrillSetting(container: HTMLElement, ctx: DrillSettingCtx): void {
  const spec = ctx.spec();
  const dim = spec.dimension;
  if (!dim?.prop) return;
  const on = drillOn(ctx.cfg);
  new Setting(container)
    .setName(vt("Xem chi tiết"))
    .setDesc(dim.granularity ? vt("Người xem đi lên/xuống Năm → Quý → Tháng → Ngày.") : vt("Người xem đi lên/xuống theo thứ tự Phương diện dưới đây."))
    .addToggle((t) =>
      t.setValue(on).onChange((v) => {
        ctx.cfg.drill = v ? "true" : "false";
        ctx.rerender();
      })
    );
  if (!on) return;

  if (!dim.granularity) {
    const dims = drillDimsOf(ctx.cfg);
    const list = dims.includes(dim.prop) ? dims : [dim.prop, ...dims];
    const save = (next: string[]) => {
      ctx.cfg.drillDims = next;
      ctx.rerender();
    };
    const move = (i: number, d: number) => {
      const next = [...list];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      save(next);
    };
    list.forEach((p, i) => {
      const row = new Setting(container).setName(`${i + 1}. ${p}`);
      // shortcut: xếp thứ tự bằng nút ↑ ↓ (chưa kéo-thả); đủ cho danh sách ngắn.
      row.addExtraButton((b) => b.setIcon("arrow-up").setTooltip(vt("Lên")).setDisabled(i === 0).onClick(() => move(i, -1)));
      row.addExtraButton((b) => b.setIcon("arrow-down").setTooltip(vt("Xuống")).setDisabled(i === list.length - 1).onClick(() => move(i, 1)));
      if (p !== dim.prop) row.addExtraButton((b) => b.setIcon("trash").setTooltip(vt("Bỏ")).onClick(() => save(list.filter((x) => x !== p))));
    });
    const add = new Setting(container).setName(vt("+ Thêm Phương diện"));
    ctx.addPropertyInput(add, (v) => {
      const key = v.trim();
      if (key && !list.includes(key)) ctx.cfg.drillDims = [...list, key];
    });
    add.addButton((b) => b.setButtonText(vt("Thêm")).onClick(() => ctx.rerender()));
  }

  const st = drillState(spec, ctx.cfg);
  if (!st) return;
  new Setting(container).setName(vt("Cấp độ chi tiết mặc định")).addDropdown((d) => {
    st.levels.forEach((l) => { d.addOption(l, st.isDate ? optionLabel(l) : l); });
    d.setValue(st.def).onChange((v) => {
      if (!st.isDate) ctx.cfg.drillDims = st.levels; // giữ đủ đường đi khi đổi Phương diện chính
      ctx.applySpec(st.isDate ? setDimension(spec, dim.prop, v as DateGranularity) : setDimension(spec, v));
      ctx.rerender();
    });
  });
}
