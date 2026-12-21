import { CollectionViewConfig } from "../data/source-types";
import { chip, h, mono } from "../widgets/life-kit";
import { fmtGrouped } from "../widgets/dc-pure";
import { formatNumber } from "../data/number-format";
import { STATUS_LABEL, statusLevel, type StatusLevel } from "../data/status-scale";

/** Trạng thái = chấm + chữ (không pill nền màu). Dùng chung cho ô bảng/thẻ và KPI. */
export function statusTag(el: HTMLElement, level: StatusLevel): HTMLElement {
  const tag = el.createSpan({ cls: "pd-status", attr: { "data-level": level } });
  tag.createSpan({ cls: "pd-status-dot" });
  tag.createSpan({ cls: "pd-status-txt", text: STATUS_LABEL[level] });
  return tag;
}

type PropType = NonNullable<CollectionViewConfig["propTypes"]>[string];

/** Tông chip màu cho property quen thuộc (khớp mockup Task-Manager). */
function chipTone(key: string, value: string): string {
  const v = value.toLowerCase().trim();
  if (/priorit|severity/i.test(key) || /^(high|medium|low)$/.test(v)) {
    if (/high|urgent|cao/.test(v)) return "p1";
    if (/medium|trung/.test(v)) return "p3";
    if (/low|thấp/.test(v)) return "p5";
  }
  if (/course|subject|môn/i.test(key)) return "blue";
  if (/complet|done|won|approved|active|xong|hoàn thành/.test(v)) return "green";
  if (/in progress|đang/.test(v)) return "accent";
  if (/review|trial|pending|chờ/.test(v)) return "amber";
  if (/not started|backlog|draft|todo|chưa/.test(v)) return "ghost";
  return "blue";
}

/** Tông chip → màu token (TONE của thiết kế Workspace; ghost = xám). */
const TONE_VAR: Record<string, string> = { p1: "var(--pd-t1)", p3: "var(--pd-t3)", p5: "var(--pd-t5)", accent: "var(--pd-accent)", amber: "var(--pd-warn)", green: "var(--pd-ok)", blue: "var(--pd-accent)", ghost: "var(--pd-muted)" };
/** Màu trạng thái dùng chung cho chip/chấm/viền của các view Collection. */
export function statusTone(key: string, value: string): string {
  return TONE_VAR[chipTone(key, value)] ?? "var(--pd-accent)";
}

export function inferredType(key: string, value: unknown, view: CollectionViewConfig): PropType {
  const explicit = view.propTypes?.[key];
  if (explicit) return explicit;
  if (key === view.statusProp || /status|stage|priority|severity/i.test(key)) return "status";
  if (key === view.dateProp || /date|due|deadline|created/i.test(key)) return "date";
  if (/progress|percent|completion/i.test(key)) return "progress";
  if (typeof value === "boolean") return "checkbox";
  if (typeof value === "number") return "number";
  if (typeof value === "string" && /^https?:\/\//.test(value)) return "url";
  return "text";
}

function pct(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, n));
}

/** Ngày gọn kiểu thiết kế: "26/11" (năm nay) · "26/11/2027" (năm khác). */
export function shortDate(value: unknown): string {
  const date = new Date(String(value));
  if (isNaN(date.getTime())) return `${(value ?? "") as string}`;
  const dm = `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`;
  return date.getFullYear() === new Date().getFullYear() ? dm : `${dm}/${date.getFullYear()}`;
}

export function valueText(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(valueText).filter(Boolean).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return `${value as string}`;
}

export function renderPropertyValue(
  el: HTMLElement,
  key: string,
  value: unknown,
  view: CollectionViewConfig
): void {
  const type = inferredType(key, value, view);
  if (value === undefined || value === null || value === "") {
    el.createSpan({ cls: "pd-prop-empty", text: "—" });
    return;
  }
  // #21 — Measure có ngưỡng Trạng thái: số + chấm/chữ mức, cùng một nguồn ngưỡng với mọi widget.
  // #35 — Field khai định dạng số: cùng kiểu với KPI; chưa khai thì giữ cách in cũ.
  const fmtKind = typeof value === "number" ? view.propFormat?.[key] : undefined;
  const fmtText = fmtKind ? formatNumber(value as number, fmtKind, view.propUnit?.[key]) : undefined;
  const level = statusLevel(value, view.propStatus?.[key]);
  if (level) {
    el.createSpan({ cls: "pd-status-val", text: fmtText ?? (typeof value === "number" ? fmtGrouped(value) : `${value as string}`) });
    statusTag(el, level);
    return;
  }

  if (fmtText !== undefined && type !== "progress") {
    el.createSpan({ cls: "pd-prop-number", text: fmtText });
    return;
  }

  if (type === "checkbox") {
    const box = el.createSpan({ cls: "pd-prop-check" + (value ? " on" : "") });
    if (value) box.setText("✓");
    return;
  }

  if (type === "progress") {
    const n = pct(value);
    if (n === null) {
      el.setText(valueText(value));
      return;
    }
    // Thanh 54×5 + % mono như wCollTable.
    const wrap = h(el, "span", "display:inline-flex;align-items:center;gap:6px;min-width:0", undefined, "pd-prop-progress");
    const bar = h(wrap, "span", "width:54px;height:5px;border-radius:99px;background:var(--pd-hair);overflow:hidden;display:inline-block", undefined, "pd-prop-bar");
    h(bar, "i", `display:block;height:100%;width:${n}%;background:${n >= 100 ? "var(--pd-ok)" : "var(--pd-accent)"};border-radius:0`);
    mono(h(wrap, "span", "font-size:10.5px;color:var(--pd-muted)", `${Math.round(n)}%`));
    return;
  }

  if (type === "status") {
    const text = valueText(value);
    chip(el, text, statusTone(key, text), "white-space:nowrap;min-height:0;max-width:100%").addClass("pd-prop-chip", `pd-chip-${chipTone(key, text)}`);
    return;
  }

  if (type === "date") {
    el.createSpan({ cls: "pd-prop-date", text: shortDate(value) });
    return;
  }

  if (type === "url") {
    const a = el.createEl("a", { cls: "pd-prop-link", text: "Open", attr: { href: valueText(value) } });
    a.setAttribute("target", "_blank");
    return;
  }

  if (Array.isArray(value)) {
    const chips = el.createSpan({ cls: "pd-prop-tags" });
    value.slice(0, 4).forEach((item) => chips.createSpan({ cls: "pd-prop-tag", text: valueText(item) }));
    if (value.length > 4) chips.createSpan({ cls: "pd-prop-tag", text: `+${value.length - 4}` });
    return;
  }

  // Số nguyên ≥ 5 chữ số (tiền, lượt xem) tách nghìn: 25000000 → "25 000 000". Năm/mã 4 chữ số giữ nguyên.
  const text = typeof value === "number" && Number.isInteger(value) && Math.abs(value) >= 10000 ? fmtGrouped(value) : valueText(value);
  el.createSpan({ cls: type === "number" ? "pd-prop-number" : "pd-prop-text", text });
}
