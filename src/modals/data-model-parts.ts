// #63 màn 10 — mảnh dựng DOM dùng chung của Mô hình dữ liệu (chip trạng thái, chữ đậm an toàn, khối thông số).
import { setIcon } from "obsidian";
import type { RichText } from "../data/relation-model";
import type { MatchStats, RelationDef } from "../data/relations";
import type { RelationHealth, RelationSuggestion } from "../data/relation-model";
import { vt } from "../i18n";

export type RelState = "ok" | "drift" | "suggest" | "multi";

/** Một dòng trên khung vẽ / danh sách: Quan hệ đã lưu, hoặc Gợi ý chưa lưu. */
export interface RelItem {
  id: string;
  rel: RelationDef;
  stored: boolean;
  state: RelState;
  health?: RelationHealth;
  stats?: MatchStats;
  suggestion?: RelationSuggestion;
}

/** Nhãn + lớp màu của 4 trạng thái (prototype DMST). */
export const REL_STATE: Record<RelState, [string, string]> = {
  ok: [vt("Hoạt động"), "ok"],
  drift: [vt("Lệch"), "warn"],
  suggest: [vt("Gợi ý"), "accent"],
  multi: [vt("Không dùng được"), "bad"],
};

export function chip(parent: HTMLElement, st: RelState): HTMLElement {
  return parent.createSpan({ cls: `pd-mdl-chip is-${REL_STATE[st][1]}`, text: REL_STATE[st][0] });
}

/** Chữ có đoạn đậm — dựng bằng createEl, không innerHTML. */
export function rich(parent: HTMLElement, parts: RichText): void {
  for (const p of parts) {
    if (Array.isArray(p)) parent.createEl("b", { text: p[0] });
    else parent.appendText(p);
  }
}

export function icon(parent: HTMLElement, name: string, cls?: string): HTMLElement {
  // <i> chứ không <span>: rule "span co giãn" của nhãn (vd tên Entity trên thẻ) không được ăn vào icon.
  const el = parent.createEl("i", { cls: cls ? `pd-mdl-ic ${cls}` : "pd-mdl-ic" });
  setIcon(el, name);
  return el;
}

/** Nhãn Field: "title" = tên note. */
export const fieldLabel = (f: string): string => (f === "title" ? vt("Tên note") : f);

/** Bảng nhãn–giá trị `<dl>` của panel Thuộc tính. */
export function kv(parent: HTMLElement, rows: Array<[string, string] | false>): void {
  const dl = parent.createEl("dl", { cls: "pd-mdp-kv" });
  for (const r of rows) {
    if (!r) continue;
    dl.createEl("dt", { text: r[0] });
    dl.createEl("dd", { text: r[1] });
  }
}

/** Mục có đầu đề trong panel Thuộc tính; trả thân mục. */
export function section(parent: HTMLElement, title: string, aside?: (h: HTMLElement) => void): HTMLElement {
  const sec = parent.createEl("section", { cls: "pd-mdp-sec" });
  const h = sec.createEl("header");
  h.createSpan({ text: title });
  aside?.(h);
  return sec;
}

export function button(parent: HTMLElement, text: string, onClick: () => void, cls = "pd-cfgx-btn", iconName?: string): HTMLButtonElement {
  const b = parent.createEl("button", { cls });
  if (iconName) icon(b, iconName);
  b.appendText(text);
  b.onclick = (e) => {
    e.stopPropagation();
    onClick();
  };
  return b;
}
