// #60 (ADR-0012) — Thiết lập, dưới mỗi Chỉ số: ô "Phép tính" chạy sau khi gộp (Lũy kế, Chênh lệch / % chênh lệch với dòng trước).
// Cùng khuôn ô chọn của compare-setting.ts (Setting + dropdown `pd-cfg-select`), lưu `Measure.calc`, "Không" = bỏ khoá.
import { Setting } from "obsidian";
import type { DataSpec, RunningCalc } from "../data/source-types";
import { RUNNING_CALCS, RUNNING_CALC_LABEL } from "../data/running-calc";
import { vt } from "../i18n";

export interface RunningCalcCtx {
  spec: () => DataSpec;
  apply: (next: DataSpec) => void;
}

/** Ô "Phép tính" của Chỉ số thứ `i`. */
export function renderRunningCalc(container: HTMLElement, i: number, ctx: RunningCalcCtx): void {
  const m = ctx.spec().measures[i];
  if (!m) return;
  new Setting(container)
    .setName(vt("Phép tính"))
    .setDesc(vt("Tính sau khi gộp, theo thứ tự hàng đang sắp xếp và riêng từng nhóm Breakdown. Dòng \"Khác\" không tham gia. % trên tổng chọn ở phép gộp."))
    .addDropdown((d) => {
      d.selectEl.addClass("pd-cfg-select");
      d.addOption("", vt("Không"));
      RUNNING_CALCS.forEach((c) => { d.addOption(c, RUNNING_CALC_LABEL[c]); });
      d.setValue(m.calc ?? "").onChange((v) => {
        const spec = ctx.spec();
        ctx.apply({ ...spec, measures: spec.measures.map((x, j) => {
          if (j !== i) return x;
          const { calc: _c, ...rest } = x;
          return v ? { ...rest, calc: v as RunningCalc } : rest;
        }) });
      });
    });
}
