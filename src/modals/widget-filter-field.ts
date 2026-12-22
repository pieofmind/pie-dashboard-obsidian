// WCS #2b — cụm filters (renderFiltersField + 3 hàm nội bộ renderFilterRow/Value/Chips) tách khỏi
// modal cấu hình widget — khép kín (đo tham chiếu instance: chỉ cfg/app + 1 callback suggestFieldKeys()). Interface
// ra ngoài DUY NHẤT là renderFiltersField(); renderFilterRow/Value/Chips là chi tiết nội bộ, KHÔNG
// export (chỉ renderFiltersField gọi). FILTER_OPS/parseFilterClauses/safeJsonParseArray dời theo
// từ widget-config-modal.ts vì chỉ cụm filters này dùng (1 caller). Xem scripts/verify-widget-config-split.mjs.
import { setIcon } from "obsidian";
import type { WidgetField } from "../registry";
import type { FilterClause } from "../data/source-types";
import { collectPropertyValues, ListInputSuggest } from "../views/suggest-utils";
import type { ItemFieldCtx } from "./widget-item-fields";
import { vt } from "../i18n";

/** Ngữ cảnh cụm filters — kế thừa ItemFieldCtx (cfg/app), thêm gợi ý CỘT CỦA NGUỒN cho ô property/giá trị. */
export interface FilterFieldCtx extends ItemFieldCtx {
  suggestFieldKeys: () => Set<string>;
}

/** Nhãn tiếng Việt cho từng toán tử FilterClause (E5c filter builder). */
/** Record theo union FilterClause["op"]: thêm toán tử mà quên nhãn → tsc báo đỏ (trình sửa không âm thầm đổi op lạ thành eq). */
const FILTER_OP_LABELS: Record<FilterClause["op"], string> = {
  eq: vt("bằng"),
  neq: vt("khác"),
  contains: vt("chứa"),
  exists: vt("tồn tại"),
  gt: vt("lớn hơn"),
  lt: vt("nhỏ hơn"),
  gte: vt("từ (≥)"),
  lte: vt("đến (≤)"),
  before: vt("trước"),
  after: vt("sau"),
  in: vt("trong danh sách"),
  nin: vt("ngoài danh sách"),
};
const FILTER_OPS = Object.entries(FILTER_OP_LABELS) as Array<[FilterClause["op"], string]>;

const FILTER_OP_KEYS = new Set(FILTER_OPS.map(([op]) => op));

/** Parse config[key] (JSON string hoặc mảng sẵn có) → FilterClause[], không crash khi input hỏng. */
function parseFilterClauses(raw: unknown): FilterClause[] {
  const arr = Array.isArray(raw) ? raw : typeof raw === "string" && raw.trim() ? safeJsonParseArray(raw) : [];
  return arr
    .filter((f): f is Record<string, unknown> => !!f && typeof f === "object")
    .map((f) => ({
      property: `${(f.property ?? "") as string}`,
      op: (FILTER_OP_KEYS.has(f.op as FilterClause["op"]) ? f.op : "eq") as FilterClause["op"],
      value: f.value,
    }));
}

function safeJsonParseArray(raw: string): unknown[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Một điều kiện thành chữ ngắn cho chip: "lane trong danh sách A, B", "due nhỏ hơn {{today}}". */
function clauseText(c: FilterClause): string {
  const v = Array.isArray(c.value) ? c.value.join(", ") : c.op === "exists" ? "" : `${(c.value ?? "") as string}`;
  return [c.property || vt("(chưa chọn cột)"), FILTER_OP_LABELS[c.op], v].filter(Boolean).join(" ");
}

/** type="filters" — hàng "nhãn · chip điều kiện · + Thêm"; bấm chip mở ô sửa [property][toán tử][giá trị] bên dưới. Đọc/ghi JSON FilterClause[]. */
export function renderFiltersField(container: HTMLElement, f: WidgetField, ctx: FilterFieldCtx): void {
  const { cfg } = ctx;
  const wrap = container.createDiv({ cls: "pd-filters" });
  const head = wrap.createDiv({ cls: "pd-filters-head" });
  head.createDiv({ cls: "pd-filters-label", text: f.label });
  const chipsEl = head.createDiv({ cls: "pd-filters-chips" });
  const rowsEl = wrap.createDiv({ cls: "pd-filters-rows" });
  const clauses = parseFilterClauses(cfg[f.key]);
  let open: FilterClause | null = null;
  const persist = () => {
    cfg[f.key] = JSON.stringify(clauses);
    paintChips();
  };

  const paintChips = () => {
    chipsEl.empty();
    for (const c of clauses) {
      const chip = chipsEl.createDiv({ cls: "pd-filters-chip" + (c === open ? " is-open" : ""), attr: { role: "button" } });
      chip.createSpan({ text: clauseText(c) });
      const x = chip.createSpan({ cls: "pd-filters-chip-x", attr: { "aria-label": vt("Xoá điều kiện") } });
      setIcon(x, "x");
      x.onclick = (e) => {
        e.stopPropagation();
        clauses.splice(clauses.indexOf(c), 1);
        if (open === c) open = null;
        persist();
        redrawRows();
      };
      chip.onclick = () => { open = open === c ? null : c; paintChips(); redrawRows(); };
    }
    const add = chipsEl.createEl("button", { cls: "pd-filters-add", text: vt("+ Thêm") });
    add.onclick = () => {
      open = { property: "", op: "eq", value: "" };
      clauses.push(open);
      persist();
      redrawRows();
    };
  };

  const redrawRows = () => {
    rowsEl.empty();
    if (!clauses.length) rowsEl.createDiv({ cls: "pd-filters-empty", text: vt("Chưa có điều kiện lọc.") });
    if (open && clauses.includes(open)) renderFilterRow(rowsEl, open, clauses, persist, () => { open = null; paintChips(); redrawRows(); }, ctx);
  };
  paintChips();
  redrawRows();
}

function renderFilterRow(
  container: HTMLElement,
  clause: FilterClause,
  clauses: FilterClause[],
  persist: () => void,
  redrawRows: () => void,
  ctx: FilterFieldCtx
): void {
  const { app, suggestFieldKeys } = ctx;
  const row = container.createDiv({ cls: "pd-filters-row" });

  const propInput = row.createEl("input", { cls: "pd-filters-prop", attr: { type: "text", placeholder: "property" } });
  propInput.value = clause.property;
  propInput.addEventListener("input", () => {
    clause.property = propInput.value;
    persist();
  });
  // Lọc trên nguồn remote cũng phải gợi ý CỘT CỦA NGUỒN, không phải property vault.
  new ListInputSuggest(app, propInput, () => suggestFieldKeys(), (v) => {
    clause.property = v;
    propInput.value = v;
    persist();
  });

  const opSelect = row.createEl("select", { cls: "pd-filters-op" });
  FILTER_OPS.forEach(([op, label]) => opSelect.createEl("option", { attr: { value: op }, text: label }));
  opSelect.value = clause.op;

  const valueWrap = row.createDiv({ cls: "pd-filters-value" });
  opSelect.addEventListener("change", () => {
    clause.op = opSelect.value as FilterClause["op"];
    clause.value = clause.op === "in" || clause.op === "nin" ? (Array.isArray(clause.value) ? clause.value : []) : "";
    persist();
    renderFilterValue(valueWrap, clause, persist, ctx);
  });
  renderFilterValue(valueWrap, clause, persist, ctx);

  const delBtn = row.createEl("button", { cls: "pd-filters-del", attr: { type: "button", "aria-label": vt("Xoá điều kiện") } });
  setIcon(delBtn, "x");
  delBtn.onclick = () => {
    const i = clauses.indexOf(clause);
    if (i >= 0) clauses.splice(i, 1);
    persist();
    redrawRows();
  };
}

/** Ô giá trị — text+suggest bình thường, ẩn khi op="exists", chips+suggest khi op="in"/"nin". */
function renderFilterValue(valueWrap: HTMLElement, clause: FilterClause, persist: () => void, ctx: FilterFieldCtx): void {
  const { app } = ctx;
  valueWrap.empty();
  if (clause.op === "exists") return;
  if (clause.op === "in" || clause.op === "nin") {
    renderFilterChips(valueWrap, clause, persist);
    return;
  }
  const input = valueWrap.createEl("input", { cls: "pd-filters-val-input", attr: { type: "text", placeholder: vt("giá trị · ngày: {{today}}, {{today+7}}") } });
  input.value = clause.value != null ? `${clause.value as string}` : "";
  input.addEventListener("input", () => {
    clause.value = input.value;
    persist();
  });
  new ListInputSuggest(app, input, () => collectPropertyValues(app, clause.property, 50), (v) => {
    clause.value = v;
    input.value = v;
    persist();
  });

  // Nội bộ renderFilterValue — chỉ 1 caller (nhánh op="in"/"nin" ở trên), đóng qua `app` từ closure
  // thay vì nhận thêm tham số ctx: cuộc gọi giữ NGUYÊN 3 tham số như bản gốc (byte-check mục H).
  function renderFilterChips(valueWrap: HTMLElement, clause: FilterClause, persist: () => void): void {
    const arr: string[] = Array.isArray(clause.value) ? clause.value.map(String) : [];
    clause.value = arr;
    const chipsWrap = valueWrap.createDiv({ cls: "pd-filters-chips" });
    const drawChips = () => {
      chipsWrap.empty();
      arr.forEach((v, i) => {
        const chip = chipsWrap.createSpan({ cls: "pd-filters-chip" });
        chip.createSpan({ text: v });
        const x = chip.createSpan({ cls: "pd-filters-chip-x", text: "×" });
        x.onclick = () => {
          arr.splice(i, 1);
          clause.value = [...arr];
          persist();
          drawChips();
        };
      });
    };
    drawChips();
    const addInput = valueWrap.createEl("input", { cls: "pd-filters-chip-input", attr: { type: "text", placeholder: vt("+ giá trị") } });
    const addChip = (raw: string) => {
      const value = raw.trim();
      if (!value || arr.includes(value)) {
        addInput.value = "";
        return;
      }
      arr.push(value);
      clause.value = [...arr];
      persist();
      addInput.value = "";
      drawChips();
    };
    addInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addChip(addInput.value);
      }
    });
    new ListInputSuggest(
      app,
      addInput,
      () => collectPropertyValues(app, clause.property, 50).filter((v) => !arr.includes(v)),
      (v) => addChip(v)
    );
  }
}
