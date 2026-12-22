// #59 (ADR-0012) — Thiết lập, mục So sánh: "Theo dashboard" (mặc định) hoặc widget ghi đè Tắt / Kỳ trước /
// Cùng kỳ năm trước; ghi đè (khác Tắt) mới hiện ô Kỳ. Entity không có Field ngày → ô mờ kèm lý do.
import { Setting } from "obsidian";
import type { DataSpec } from "../data/source-types";
import {
  COMPARE_MODE_LABEL, COMPARE_PERIOD_LABEL, COMPARE_PERIODS, compareQuery, effectiveCompare,
  type CompareMode, type ComparePeriod, type CompareSetting,
} from "../data/compare-period";
import { vt } from "../i18n";

export interface CompareSettingCtx {
  spec: () => DataSpec;
  applySpec(next: DataSpec): void;
  /** So sánh mặc định của dashboard đang mở. */
  dashboard?: CompareSetting;
  /** Có Field ngày để so không (undefined = chưa nạp xong, coi như có). */
  hasDateField: boolean;
  rerender(): void;
}

const FOLLOW = "";

export function renderCompareSetting(container: HTMLElement, ctx: CompareSettingCtx): void {
  const spec = ctx.spec();
  const own = spec.compare;
  const dash = ctx.dashboard ?? { mode: "off", period: "month" };
  const row = new Setting(container).setName(vt("So sánh"));
  if (!ctx.hasDateField) row.setDesc(vt("So sánh không dùng được · Entity không có Field ngày"));
  else if (own) row.setDesc(vt("Widget này đang ghi đè cài đặt của dashboard."));
  else {
    const f = createFragment();
    f.appendText(vt("Dashboard đang so: "));
    f.createEl("b", { text: COMPARE_MODE_LABEL[dash.mode] + (dash.mode === "off" ? "" : ` · ${COMPARE_PERIOD_LABEL[dash.period]}`) });
    f.appendText(vt(". Đổi ở Cài đặt dashboard để áp cho mọi widget."));
    row.setDesc(f);
  }
  row.addDropdown((d) => {
    d.selectEl.addClass("pd-cfg-select");
    d.addOption(FOLLOW, vt("Theo dashboard"));
    (["off", "previous", "yoy"] as CompareMode[]).forEach((m) => { d.addOption(m, COMPARE_MODE_LABEL[m]); });
    d.setValue(own ?? FOLLOW).setDisabled(!ctx.hasDateField).onChange((v) => {
      const { compare: _c, comparePeriod: _p, ...rest } = ctx.spec();
      ctx.applySpec(v === FOLLOW ? rest : { ...rest, compare: v as CompareMode, ...(v === "off" ? {} : { comparePeriod: _p ?? dash.period }) });
      ctx.rerender();
    });
  });
  if (!ctx.hasDateField || !own || own === "off") return;

  const eff = effectiveCompare(spec, dash);
  const now = new Date();
  const q = compareQuery([], eff, now, "date");
  new Setting(container)
    .setName(vt("Kỳ"))
    .setDesc(vt("Tính từ hôm nay ({v0}/{v1}); kỳ đang dở so cùng số ngày: {currentText} {priorText}.", { v0: now.getDate(), v1: now.getMonth() + 1, currentText: q.currentText, priorText: q.priorText }))
    .addDropdown((d) => {
      COMPARE_PERIODS.forEach((p) => { d.addOption(p, COMPARE_PERIOD_LABEL[p]); });
      d.setValue(eff.period).onChange((v) => {
        ctx.applySpec({ ...ctx.spec(), comparePeriod: v as ComparePeriod });
        ctx.rerender();
      });
    });
}
