// #63 AC1 / màn 11 — Chỉ số là trường tính toán của widget (vd ROAS = [Doanh thu theo kênh › doanh_thu] / [chi_phi]).
// Hiện theo tên Entity, LƯU theo id (đổi tên Entity không hỏng biểu thức). Hai giai đoạn: Trên từng dòng / Sau khi gộp.
import { Setting } from "obsidian";
import type { DashboardStore } from "../store";
import type { DataSpec, Measure } from "../data/source-types";
import { exprType, parseExpr } from "../data/expr";
import { exprToIds, exprToNames } from "../data/relations";
import { vt } from "../i18n";

export interface ExprMeasureCtx {
  store?: DashboardStore;
  spec: () => DataSpec;
  apply: (next: DataSpec, rerender: boolean) => void;
}

const setAt = (spec: DataSpec, i: number, patch: Partial<Measure>): DataSpec => ({ ...spec, measures: spec.measures.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
const entities = (store?: DashboardStore) => (store?.getCollections() ?? []).map((c) => ({ id: c.id, name: c.name }));

/** Ô của một Chỉ số biểu thức; trả false khi Chỉ số `i` không phải biểu thức (panel vẽ ô Field như thường). */
export function renderExprMeasure(container: HTMLElement, i: number, ctx: ExprMeasureCtx): boolean {
  const m = ctx.spec().measures[i];
  if (!m || m.expr === undefined) return false;
  const s = new Setting(container).setName(m.label || vt("Trường tính toán")).setDesc(vt("Trường tính toán. Gõ [ để chèn Field. Field qua Quan hệ hiện dạng Entity › field, lưu theo id. Hai Entity gộp riêng theo Kênh rồi mới chia. Có so sánh, AND OR NOT, IF, CASE WHEN, YEAR MONTH WEEK DAY DATE_DIFF TODAY, CONCAT LOWER UPPER CONTAINS."));
  s.settingEl.addClass("pd-expr-measure");
  s.addText((t) => t.setPlaceholder(vt("Tên, vd ROAS")).setValue(m.label ?? "").onChange((v) => ctx.apply(setAt(ctx.spec(), i, { label: v }), false)));
  const box = s.controlEl.createDiv({ cls: "pd-expr" });
  const ta = box.createEl("textarea", { cls: "pd-expr-in", attr: { rows: "2", spellcheck: "false", "aria-label": vt("Biểu thức"), placeholder: vt("[Doanh thu theo kênh › doanh_thu] / [chi_phi]") } });
  ta.value = exprToNames(m.expr, entities(ctx.store));
  const err = box.createDiv({ cls: "pd-config-hint is-err" });
  const check = () => {
    if (!ta.value.trim()) return err.setText("");
    const p = parseExpr(ta.value);
    if (!p.ok) return err.setText(p.error);
    // #61 — Chỉ số phải ra số (logic tính 1/0); ra chữ/ngày thì là Phương diện, gộp không được.
    const t = exprType(p.ast);
    err.setText(t === "text" || t === "date" ? vt("Biểu thức ra {v0} — Chỉ số cần ra số. Dùng IF(…, 1, 0) để đếm, hoặc YEAR/DATE_DIFF để ra số.", { v0: t === "text" ? vt("chữ") : vt("ngày") }) : "");
  };
  check();
  ta.oninput = () => {
    check();
    ctx.apply(setAt(ctx.spec(), i, { expr: exprToIds(ta.value, entities(ctx.store)) }), false);
  };
  const seg = box.createDiv({ cls: "pd-cfgx-seg" });
  for (const [stage, text] of [["row", vt("Trên từng dòng")], ["aggregate", vt("Sau khi gộp")]] as const) {
    const b = seg.createEl("button", { cls: "pd-cfgx-segb" + ((m.stage ?? "aggregate") === stage ? " is-on" : ""), text });
    b.onclick = () => ctx.apply(setAt(ctx.spec(), i, { stage }), true);
  }
  s.addExtraButton((b) => b.setIcon("trash").setTooltip(vt("Xoá trường tính toán")).onClick(() => ctx.apply({ ...ctx.spec(), measures: ctx.spec().measures.filter((_, j) => j !== i) }, true)));
  return true;
}

/** Nút "+ Thêm trường tính toán" cạnh "+ Thêm chỉ số". */
export function renderAddExprMeasure(container: HTMLElement, ctx: ExprMeasureCtx): void {
  new Setting(container).addButton((b) =>
    b.setButtonText(vt("+ Thêm trường tính toán")).onClick(() => ctx.apply({ ...ctx.spec(), measures: [...ctx.spec().measures, { agg: "sum", label: vt("Trường tính toán"), expr: "", stage: "aggregate" }] }, true))
  );
}
