// #58 — Dòng dưới tiêu đề Widget cho biết Cross-filter có tác động lên nó không (màn 12 prototype).
import { setIcon } from "obsidian";
import type { CrossImpact } from "../data/cross-filter-scope";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/**
 * MỌI kiểu khung tiêu đề Widget (gate verify:cross-row-heads giữ đủ danh sách):
 * lifeCard `.pdw-lp-h` · collChrome `.pdw-coll-head` · Tiêu đề mục `.pdw-sec-h` · thẻ KPI `.pdw-kpi-label` · vỏ thẻ `.pd-shell-title`.
 */
export const CROSS_ROW_HEADS = [".pdw-lp-h", ".pdw-coll-head", ".pdw-sec-h", ".pdw-kpi-label", ".pd-shell-title:not(.is-float)"];
/** Dòng mô tả ngay dưới tiêu đề — dòng lọc nằm sau nó, đầu phần thân (như `.x-cfrow` trong `.pdw-lp-body` của prototype). */
export const CROSS_ROW_SUBS = [".pdw-lp-sub", ".pdw-coll-sub"];
const HEADS = CROSS_ROW_HEADS.map((s) => `:scope > ${s}`).join(", ");

/** Phần tử mà dòng lọc đứng ngay sau: tiêu đề (kèm dòng mô tả nếu có); null = đầu thân. */
function anchorOf(body: HTMLElement, row: HTMLElement): Element | null {
  const head = body.querySelector(HEADS);
  if (!head) return null;
  const next = head.nextElementSibling === row ? row.nextElementSibling : head.nextElementSibling;
  return next && CROSS_ROW_SUBS.some((s) => next.matches(s)) ? next : head;
}

/** Vẽ dòng và giữ nó sau mỗi lần Widget tự vẽ lại thân (nạp dữ liệu xong thường `el.empty()`). Trả hàm gỡ. */
export function paintCrossRow(body: HTMLElement, impact: CrossImpact, label: (key: string) => string): () => void {
  const row = createDiv({ cls: "pd-cf-row" });
  const tag = row.createSpan({ cls: "pd-cf" + (impact.on ? " is-on" : "") });
  setIcon(tag.createSpan({ cls: "pd-cf-ic" }), impact.on ? "filter" : "filter-x");
  tag.createSpan({
    text: impact.on
      ? vt("Bị lọc: {v0} · {why}", { v0: impact.clauses.map((c) => `${label(c.property)} = ${(Array.isArray(c.value) ? c.value.join(",") : toText(c.value))}`).join(", "), why: impact.why })
      : vt("Không bị lọc · {why}", { why: impact.why }),
  });
  // Thân vẽ tiêu đề SAU khi dòng đã chèn (nạp dữ liệu xong) → kiểm cả vị trí, không chỉ còn trong body.
  const place = () => {
    const anchor = anchorOf(body, row);
    if (anchor ? anchor.nextElementSibling === row : row.parentElement === body) return;
    if (anchor) anchor.after(row);
    else if (row.parentElement !== body) body.prepend(row);
  };
  place();
  const mo = new MutationObserver(place);
  mo.observe(body, { childList: true });
  return () => mo.disconnect();
}
