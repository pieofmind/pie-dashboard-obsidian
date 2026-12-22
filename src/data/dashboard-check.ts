import { vt } from "../i18n";
/* Kiểm dashboard (đợt 1 của kế hoạch Gói dashboard) — phần THUẦN, không Obsidian/DOM.
   Lý do tồn tại: agent dựng dashboard bằng cách GHI FILE (ADR-0008) nhưng KHÔNG nhìn thấy dashboard.
   Những lỗi dưới đây đều "sai lặng lẽ" — nhìn file thì đúng, mở lên thì widget biến mất hoặc trống trơn.
   Kết quả được ghi ra một note trong vault để agent đọc lại mà tự sửa. */

export type CheckKind = "widget-type" | "entity" | "view" | "source" | "empty" | "property";

export interface CheckProblem {
  widgetId: string;
  widgetType: string;
  kind: CheckKind;
  text: string;
}

/** Một widget của dashboard, đã gom đủ thứ cần kiểm. */
export interface WidgetProbe {
  id: string;
  type: string;
  /** Property widget đang trỏ tới (field kiểu property-suggest trong cấu hình). */
  props?: string[];
  collectionId?: string;
  viewId?: string;
  /** Vắng mặt = widget không đọc dữ liệu (hoặc chưa gắn nguồn) → bỏ qua phần dữ liệu. */
  data?: { ok: true; count: number; propsSeen: string[] } | { ok: false; error: string };
}

export interface CheckInput {
  widgets: WidgetProbe[];
  knownTypes: string[];
  knownCollectionIds: string[];
  knownViewIds: string[];
}

/** Danh sách lỗi của MỘT dashboard, theo thứ tự widget. Rỗng = không thấy lỗi nào. */
export function checkDashboard(input: CheckInput): CheckProblem[] {
  const out: CheckProblem[] = [];
  const add = (w: WidgetProbe, kind: CheckKind, text: string) => out.push({ widgetId: w.id, widgetType: w.type, kind, text });

  for (const w of input.widgets) {
    // Nặng nhất: plugin BỎ IM widget có type lạ khi nạp file → nhìn dashboard chỉ thấy thiếu.
    if (!input.knownTypes.includes(w.type)) {
      add(w, "widget-type", vt("Kiểu widget \"{type}\" không có trong plugin — widget này bị bỏ khi nạp.", { type: w.type }));
      continue;
    }
    if (w.collectionId && !input.knownCollectionIds.includes(w.collectionId)) {
      add(w, "entity", vt("Entity \"{collectionId}\" không tồn tại — widget sẽ báo lỗi.", { collectionId: w.collectionId }));
    }
    if (w.viewId && !input.knownViewIds.includes(w.viewId)) {
      add(w, "view", vt("View \"{viewId}\" không tồn tại.", { viewId: w.viewId }));
    }
    if (!w.data) continue;
    if (!w.data.ok) {
      add(w, "source", vt("Nguồn tải lỗi: {error}", { error: w.data.error }));
      continue;
    }
    if (w.data.count === 0) {
      add(w, "empty", vt("Nguồn chưa có bản ghi nào — widget hiện trạng thái trống."));
      continue;
    }
    const seen = w.data.propsSeen;
    for (const p of dedupe(w.props ?? [])) {
      if (!seen.includes(p)) {
        add(w, "property", vt("Property \"{p}\" không có trong bản ghi nào ({count} bản ghi) — widget sẽ trống.", { p, count: w.data.count }));
      }
    }
  }
  return out;
}

export interface DashboardResult {
  name: string;
  /** false = còn widget có gắn nguồn mà chưa đọc được dữ liệu (lý do đã nằm trong `problems`). */
  dataChecked: boolean;
  problems: CheckProblem[];
}

/** Note kết quả cho agent (và người dùng) đọc. `now` dạng "YYYY-MM-DD HH:mm". */
export function renderCheckReport(results: DashboardResult[], now: string): string {
  const total = results.reduce((n, r) => n + r.problems.length, 0);
  const lines = [
    "---",
    "pie-dashboard-check: true",
    "---",
    "",
    vt("<!-- Note do plugin Pie Dashboard tự ghi sau mỗi lần nạp/đổi dashboard. Sửa tay sẽ bị ghi đè. -->"),
    "",
    vt("# Kiểm dashboard"),
    "",
    vt("Lúc {now} · {length} dashboard · {v2}", { now, length: results.length, v2: total === 0 ? vt("không thấy lỗi nào") : vt("{total} lỗi", { total }) }),
    "",
  ];
  for (const r of results) {
    const scope = r.dataChecked ? "" : vt(" _(còn widget chưa đọc được dữ liệu)_");
    lines.push(`## ${r.name}${scope}`, "");
    if (!r.problems.length) lines.push(vt("- Không thấy lỗi nào."), "");
    else {
      for (const p of r.problems) lines.push(`- \`${p.widgetType}\` (${p.widgetId}) · ${p.kind} — ${p.text}`);
      lines.push("");
    }
  }
  return lines.join("\n");
}

function dedupe(list: string[]): string[] {
  const out: string[] = [];
  for (const raw of list) {
    const v = String(raw ?? "").trim();
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}
