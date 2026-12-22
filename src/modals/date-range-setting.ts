// #54 (ADR-0012 "Phạm vi ngày") — Thiết lập, mục Phạm vi ngày: Phương diện phạm vi ngày (Field ngày mà bộ lọc
// khoảng ngày áp vào Widget này) và Bộ lọc phạm vi ngày mặc định (Tự động / Tuỳ chỉnh).
import { Setting } from "obsidian";
import type { DateRange } from "../data/source-types";
import { DATE_PRESETS, rangeLabel } from "../data/date-range";
import { readDateScope } from "../data/date-scope";
import { vt } from "../i18n";

export interface DateRangeSettingCtx {
  cfg: Record<string, unknown>;
  /** Field kiểu ngày của nguồn. */
  dateFields: string[];
  rerender(): void;
}

const AUTO = "auto";
const FIXED = "fixed";
// "Tất cả" và "Hôm nay/qua" không phải mặc định có nghĩa; Tự động đã là "mọi ngày".
const PRESETS = DATE_PRESETS.filter((p) => !("all" in p.range));

export function renderDateRangeSetting(container: HTMLElement, ctx: DateRangeSettingCtx): void {
  const scope = readDateScope(ctx.cfg);
  new Setting(container)
    .setName(vt("Phương diện phạm vi ngày"))
    .setDesc(vt("Field ngày mà bộ lọc khoảng ngày áp vào Widget này."))
    .addDropdown((d) => {
      d.addOption("", vt("Theo Field của bộ lọc"));
      const keys = scope.prop && !ctx.dateFields.includes(scope.prop) ? [scope.prop, ...ctx.dateFields] : ctx.dateFields;
      keys.forEach((k) => { d.addOption(k, k); });
      d.setValue(scope.prop ?? "").onChange((v) => {
        ctx.cfg.dateRangeProp = v;
        ctx.rerender();
      });
    });

  const cur = scope.defaultRange;
  const isFixed = !!cur && "from" in cur;
  const mode = !cur ? AUTO : isFixed ? FIXED : JSON.stringify(cur);
  new Setting(container)
    .setName(vt("Bộ lọc phạm vi ngày mặc định"))
    .setDesc(vt("Áp khi Dashboard chưa chọn bộ lọc khoảng ngày nào."))
    .addDropdown((d) => {
      d.addOption(AUTO, vt("Tự động (mọi ngày có dữ liệu)"));
      PRESETS.forEach((p) => { d.addOption(JSON.stringify(p.range), p.label); });
      d.addOption(FIXED, vt("Khoảng cố định"));
      d.setValue(mode).onChange((v) => {
        const next: DateRange | undefined = v === AUTO ? undefined : v === FIXED ? { from: cur && "from" in cur ? cur.from : "", to: cur && "to" in cur ? cur.to : "" } : (JSON.parse(v) as DateRange);
        ctx.cfg.dateRangeDefault = next;
        ctx.rerender();
      });
    });
  if (!isFixed || !cur || !("from" in cur)) return;
  const fixed = cur;
  const row = new Setting(container).setName(vt("Khoảng cố định")).setDesc(rangeLabel(fixed));
  const pick = (key: "from" | "to") =>
    row.addText((t) => {
      t.inputEl.type = "date";
      t.setValue(fixed[key]).onChange((v) => {
        ctx.cfg.dateRangeDefault = { ...fixed, [key]: v };
      });
    });
  pick("from");
  pick("to");
}
