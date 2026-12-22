// Evaluator + phân tích AST (field/param refs, bindParams, chu trình) của biểu thức trường tính toán.
// Tokenizer + parser nằm ở `./expr-parse` (tách file cho < 800 dòng); file này giữ đường import cũ.
import { CalculatedField } from "../types";
import { toLocalYmd } from "./local-date";
import { CmpOp, DATE_UNITS, ExprNode, ExprValue, ExprType, ParseResult, parseExpr } from "./expr-parse";
import { vt } from "../i18n";

export type { ExprNode, ParseResult, ExprValue, ExprType } from "./expr-parse";
export { parseExpr } from "./expr-parse";

/* ==================================================================================
 * Evaluator — THUẦN, bất biến, tất định (AC8): không đọc/ghi gì ngoài `ast`, `fields`, `now`
 * truyền vào, không mutate `fields`. AC3/AC4: field thiếu/sai kiểu/chia-cho-0 → lan truyền `null`,
 * KHÔNG BAO GIỜ trả Infinity/NaN — mọi phép tính số đều gác lại bằng `Number.isFinite()`.
 * Logic ba giá trị kiểu SQL: so sánh với null → null; FALSE AND null → FALSE; TRUE OR null → TRUE;
 * điều kiện IF/CASE là null → coi như sai.
 * ================================================================================== */

const finite = (n: number): number | null => (Number.isFinite(n) ? n : null);

/** Giá trị → logic: boolean giữ nguyên, số ≠ 0 là đúng; còn lại (chữ, null) là "không xác định". */
function truth(v: ExprValue): boolean | null {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  return null;
}

/** Ngày `YYYY-MM-DD` (có thể kèm giờ phía sau) → năm/tháng/ngày + số ngày tuyệt đối (UTC, không lệch múi giờ). */
function readDate(v: ExprValue): { y: number; m: number; d: number; dn: number } | null {
  if (typeof v !== "string") return null;
  const hit = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.trim());
  if (!hit) return null;
  const [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  const ms = Date.UTC(y, m - 1, d);
  const back = new Date(ms);
  if (back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return { y, m, d, dn: Math.round(ms / 86400000) };
}

/** Tuần ISO 8601 (thứ Hai đầu tuần, tuần 1 chứa thứ Năm đầu năm). */
function isoWeek(y: number, m: number, d: number): number {
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(d + 4 - (t.getUTCDay() || 7));
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - yearStart) / 86400000 + 1) / 7);
}

function compare(op: CmpOp, l: ExprValue, r: ExprValue): boolean | null {
  if (l === null || r === null) return null;
  if (typeof l !== typeof r) return op === "=" ? false : op === "<>" ? true : null;
  switch (op) {
    case "=": return l === r;
    case "<>": return l !== r;
    // typeof hai vế bằng nhau (kiểm ở trên) — so số với số, chữ với chữ (ngày ISO so được như chữ).
    case "<": return (l as number) < (r as number);
    case "<=": return (l as number) <= (r as number);
    case ">": return (l as number) > (r as number);
    case ">=": return (l as number) >= (r as number);
  }
}

function callFn(fn: string, args: ExprNode[], fields: Record<string, unknown>, now: Date): ExprValue {
  const arg = (i: number) => evaluateExprValue(args[i], fields, now);
  switch (fn) {
    case "IF":
      return truth(arg(0)) === true ? arg(1) : arg(2);
    case "YEAR":
    case "MONTH":
    case "DAY":
    case "WEEK": {
      const dt = readDate(arg(0));
      if (!dt) return null;
      return fn === "YEAR" ? dt.y : fn === "MONTH" ? dt.m : fn === "DAY" ? dt.d : isoWeek(dt.y, dt.m, dt.d);
    }
    case "DATE_DIFF": {
      const a = readDate(arg(0));
      const b = readDate(arg(1));
      const unit = DATE_UNITS.get(String(arg(2)).trim().toLowerCase());
      if (!a || !b || !unit) return null;
      if (unit === "day") return a.dn - b.dn;
      if (unit === "week") return Math.trunc((a.dn - b.dn) / 7);
      if (unit === "month") return (a.y - b.y) * 12 + (a.m - b.m);
      return a.y - b.y;
    }
    case "TODAY":
      return toLocalYmd(now);
    case "CONCAT":
      return args.map((_, i) => arg(i)).filter((v) => v !== null).map(String).join("");
    case "LOWER":
    case "UPPER": {
      const v = arg(0);
      if (v === null) return null;
      return fn === "LOWER" ? String(v).toLowerCase() : String(v).toUpperCase();
    }
    case "CONTAINS": {
      const hay = arg(0);
      const needle = arg(1);
      if (hay === null || needle === null) return null;
      return String(hay).toLowerCase().includes(String(needle).toLowerCase());
    }
  }
  return null;
}

/**
 * #61 — giá trị CÓ KIỂU của biểu thức (số/chữ/logic; ngày là chữ `YYYY-MM-DD`). Dùng cho trường
 * tính toán "Trên từng dòng" ra chữ/ngày (làm Phương diện được). `fields`: bảng tra field→giá trị
 * hàng/đã gộp — `unknown` vì dữ liệu vault/kho thô; chỉ số hữu hạn, chữ, logic được đọc, còn lại
 * (null, mảng, object, prototype qua `[__proto__]`) coi như thiếu (null). `now` cho TODAY().
 */
export function evaluateExprValue(ast: ExprNode, fields: Record<string, unknown>, now: Date = new Date()): ExprValue {
  switch (ast.kind) {
    case "num":
      return finite(ast.value);
    case "str":
    case "bool":
      return ast.value;
    case "field": {
      const raw = Object.prototype.hasOwnProperty.call(fields, ast.key) ? fields[ast.key] : undefined;
      if (typeof raw === "number") return finite(raw);
      return typeof raw === "string" || typeof raw === "boolean" ? raw : null;
    }
    case "param":
      return null; // chưa qua bindParams — không đoán giá trị
    case "unary": {
      const v = evaluateExprValue(ast.arg, fields, now);
      if (ast.op === "NOT") {
        const b = truth(v);
        return b === null ? null : !b;
      }
      if (typeof v !== "number") return null;
      return finite(ast.op === "-" ? -v : v);
    }
    case "binary": {
      if (ast.op === "AND" || ast.op === "OR") {
        const stop = ast.op === "OR"; // OR dừng ở TRUE, AND dừng ở FALSE
        const l = truth(evaluateExprValue(ast.left, fields, now));
        if (l === stop) return stop;
        const r = truth(evaluateExprValue(ast.right, fields, now));
        if (r === stop) return stop;
        return l === null || r === null ? null : !stop;
      }
      const l = evaluateExprValue(ast.left, fields, now);
      const r = evaluateExprValue(ast.right, fields, now);
      if (ast.op !== "+" && ast.op !== "-" && ast.op !== "*" && ast.op !== "/") return compare(ast.op, l, r);
      if (typeof l !== "number" || typeof r !== "number") return null;
      switch (ast.op) {
        case "+":
          return finite(l + r);
        case "-":
          return finite(l - r);
        case "*":
          return finite(l * r);
        case "/":
          // AD-12 R14/R16 — chia cho 0 → null (hiện "—"), KHÔNG phải 0 (0 là giá trị đo được
          // thật, null là "không xác định").
          return r === 0 ? null : finite(l / r);
      }
      return null;
    }
    case "call":
      return callFn(ast.fn, ast.args, fields, now);
    case "case": {
      for (const w of ast.whens) {
        if (truth(evaluateExprValue(w.when, fields, now)) === true) return evaluateExprValue(w.then, fields, now);
      }
      return ast.else ? evaluateExprValue(ast.else, fields, now) : null;
    }
  }
}

/**
 * Giá trị SỐ của biểu thức — cho Chỉ số (gộp được). Logic đổi thành 1/0 (đếm có điều kiện:
 * SUM của `[a] > 0`); chữ/ngày → null (không có gì để cộng).
 */
export function evaluateExpr(ast: ExprNode, fields: Record<string, unknown>, now: Date = new Date()): number | null {
  const v = evaluateExprValue(ast, fields, now);
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  return null;
}

/** Kiểu của nhánh IF/CASE: nhánh đầu tiên không phải tham chiếu field quyết định. */
function branchType(nodes: ExprNode[]): ExprType {
  const known = nodes.find((n) => n.kind !== "field");
  return known ? exprType(known) : "number";
}

/**
 * #61 — kiểu kết quả TĨNH (không cần dữ liệu): panel biết Field mới là Chỉ số (number/boolean)
 * hay Phương diện (text/date).
 * shortcut: tham chiếu field trần coi là số (chưa tra kiểu Field trong schema) — nâng cấp khi panel cần IF ra Field ngày/chữ trần.
 */
export function exprType(ast: ExprNode): ExprType {
  switch (ast.kind) {
    case "num":
    case "field":
    case "param":
      return "number";
    case "str":
      return "text";
    case "bool":
      return "boolean";
    case "unary":
      return ast.op === "NOT" ? "boolean" : "number";
    case "binary":
      return ast.op === "+" || ast.op === "-" || ast.op === "*" || ast.op === "/" ? "number" : "boolean";
    case "case":
      return branchType([...ast.whens.map((w) => w.then), ...(ast.else ? [ast.else] : [])]);
    case "call":
      switch (ast.fn) {
        case "IF":
          return branchType(ast.args.slice(1));
        case "TODAY":
          return "date";
        case "CONCAT":
        case "LOWER":
        case "UPPER":
          return "text";
        case "CONTAINS":
          return "boolean";
        default:
          return "number";
      }
  }
}

/* ==================================================================================
 * Phát hiện chu trình giữa các trường tính toán (AC5) — hàm THUẦN, gọi lúc LƯU (store), không
 * phải lúc render. Render đã muộn: một chu trình lọt tới render sẽ đệ quy vô hạn giữa các
 * `CalculatedField` và treo UI thay vì báo lỗi ngay khi người dùng bấm lưu. Đây là điểm dễ trượt
 * #3 của story.
 * ================================================================================== */

function collectFieldRefs(ast: ExprNode, out: Set<string>): void {
  switch (ast.kind) {
    case "field":
      out.add(ast.key);
      return;
    case "unary":
      collectFieldRefs(ast.arg, out);
      return;
    case "binary":
      collectFieldRefs(ast.left, out);
      collectFieldRefs(ast.right, out);
      return;
    case "call":
      ast.args.forEach((a) => collectFieldRefs(a, out));
      return;
    case "case":
      for (const w of ast.whens) {
        collectFieldRefs(w.when, out);
        collectFieldRefs(w.then, out);
      }
      if (ast.else) collectFieldRefs(ast.else, out);
      return;
    case "num":
    case "str":
    case "bool":
    case "param":
      return;
  }
}

/** Mọi khoá field biểu thức tham chiếu (không trùng) — một chỗ duyệt AST cho mọi người gọi. */
export function exprFieldRefs(ast: ExprNode): string[] {
  const out = new Set<string>();
  collectFieldRefs(ast, out);
  return [...out];
}

/** #62 — Giá trị Parameter đưa vào biểu thức (đã kiểm kiểu/khoảng ở data/parameters.ts). */
export type ParamValues = Record<string, number | string>;

/** Mọi tên Parameter `[@tên]` biểu thức dùng (không trùng). */
export function exprParamRefs(ast: ExprNode): string[] {
  const out = new Set<string>();
  const walk = (n: ExprNode): void => {
    if (n.kind === "param") out.add(n.name);
    else if (n.kind === "unary") walk(n.arg);
    else if (n.kind === "binary") { walk(n.left); walk(n.right); }
    else if (n.kind === "call") n.args.forEach(walk);
    else if (n.kind === "case") {
      n.whens.forEach((w) => (walk(w.when), walk(w.then)));
      if (n.else) walk(n.else);
    }
  };
  walk(ast);
  return [...out];
}

/**
 * #62 — Thay `[@tên]` bằng hằng (số/chữ) — giá trị là DỮ LIỆU trong AST, không bao giờ phân tích lại thành
 * biểu thức. Parameter không có (hoặc số không hữu hạn) → lỗi rõ có tên, không tính ra số sai.
 */
export function bindParams(ast: ExprNode, values: ParamValues): ParseResult {
  const missing = exprParamRefs(ast).find((n) => {
    const v = Object.prototype.hasOwnProperty.call(values, n) ? values[n] : undefined;
    return !(typeof v === "string" || (typeof v === "number" && Number.isFinite(v)));
  });
  if (missing !== undefined) return { ok: false, error: vt("Parameter [@{missing}] không tồn tại trên Dashboard — thêm Bộ lọc cách Parameter tên \"{v1}\" hoặc sửa biểu thức.", { missing, v1: missing }) };
  const sub = (n: ExprNode): ExprNode => {
    switch (n.kind) {
      case "param": {
        const v = values[n.name];
        return typeof v === "number" ? { kind: "num", value: v } : { kind: "str", value: v };
      }
      case "unary": return { ...n, arg: sub(n.arg) };
      case "binary": return { ...n, left: sub(n.left), right: sub(n.right) };
      case "call": return { ...n, args: n.args.map(sub) };
      case "case": return { kind: "case", whens: n.whens.map((w) => ({ when: sub(w.when), then: sub(w.then) })), ...(n.else ? { else: sub(n.else) } : {}) };
      default: return n;
    }
  };
  return { ok: true, ast: sub(ast) };
}

export interface CalcCycleResult {
  ok: boolean;
  /** Danh sách key trường tính toán nằm trong chu trình đầu tiên phát hiện được (rỗng nếu ok:true). */
  cycle: string[];
}

/**
 * Duyệt đồ thị phụ thuộc giữa các `CalculatedField` (cạnh A→B nghĩa là biểu thức của A tham
 * chiếu field B, và B CŨNG là một trường tính toán khác trong cùng danh sách — tham chiếu tới
 * field dữ liệu thô không tạo cạnh, vì field thô không có `expr` nên không thể là một mắt xích
 * trong chu trình). DFS LẶP (không đệ quy) — cùng lý do parser dùng trần độ sâu thay vì đệ quy
 * không kiểm soát: danh sách trường tính toán có thể dài (template nhập vào, AD-5), không có gì
 * đảm bảo độ dài của nó, nên không đặt cược vào JS call stack.
 *
 * Trường có `expr` lỗi cú pháp được coi là KHÔNG tham chiếu field nào (0 cạnh ra) — lỗi cú pháp
 * của nó là việc của `parseExpr`/AC6, hàm này chỉ lo cấu trúc chu trình, không tự bịa ra chu
 * trình giả từ một biểu thức không phân tích được.
 */
export function detectCalculatedFieldCycles(fields: CalculatedField[]): CalcCycleResult {
  const byKey = new Set(fields.map((f) => f.key));

  const refsOf = new Map<string, string[]>();
  for (const f of fields) {
    const parsed = parseExpr(f.expr);
    const refs: string[] = [];
    if (parsed.ok) {
      const seen = new Set<string>();
      collectFieldRefs(parsed.ast, seen);
      for (const key of seen) {
        if (byKey.has(key)) refs.push(key);
      }
    }
    refsOf.set(f.key, refs);
  }

  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const state = new Map<string, number>(fields.map((f) => [f.key, WHITE]));

  for (const start of fields) {
    if (state.get(start.key) !== WHITE) continue;

    // DFS lặp bằng stack tường minh: `path` = đường đi hiện tại (đỉnh xám), `cursor` = chỉ số
    // cạnh kế tiếp cần xét của mỗi đỉnh trong `path` (song song vị trí với `path`).
    const path: string[] = [start.key];
    const cursor: number[] = [0];
    state.set(start.key, GRAY);
    let found: string[] | null = null;

    while (path.length > 0 && !found) {
      const top = path[path.length - 1];
      const idx = cursor[cursor.length - 1];
      const refs = refsOf.get(top) ?? [];
      if (idx < refs.length) {
        cursor[cursor.length - 1] = idx + 1;
        const next = refs[idx];
        const s = state.get(next);
        if (s === GRAY) {
          const cycleStart = path.indexOf(next);
          found = path.slice(cycleStart);
        } else if (s === WHITE) {
          state.set(next, GRAY);
          path.push(next);
          cursor.push(0);
        }
        // s === BLACK: nhánh đó đã duyệt xong, không phải chu trình — bỏ qua.
      } else {
        state.set(top, BLACK);
        path.pop();
        cursor.pop();
      }
    }
    if (found) return { ok: false, cycle: found };
  }
  return { ok: true, cycle: [] };
}
