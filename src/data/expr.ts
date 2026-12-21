// S18.1 (AD-12 R16) — Parser + evaluator cho biểu thức trường tính toán (`CalculatedField.expr`).
// Biểu thức là DỮ LIỆU, không phải mã: CẤM eval/new Function. Ba tầng tách bạch — tokenizer →
// parser (AST) → evaluator — vì biểu thức đến từ template người dùng dán vào (AD-5: template là
// untrusted input). Vòng đầu (S18.1) mở 4 phép số học, ngoặc, tham chiếu field, hằng số; #61 thêm
// chữ "…", so sánh = <> < <= > >=, AND OR NOT, IF, CASE WHEN, hàm ngày (YEAR MONTH WEEK DAY
// DATE_DIFF TODAY) và hàm chữ (CONCAT LOWER UPPER CONTAINS) — vẫn whitelist, vẫn không eval.
// #62 thêm `[@tên]` — Parameter của Dashboard, thay bằng hằng qua `bindParams` trước khi tính.
// Hai giai đoạn tính (row/aggregate, S18.2) KHÔNG thuộc file này — file này không biết gì về
// `CalculatedField.stage`, chỉ biết cách biến một chuỗi `expr` + một bảng field→giá trị thành
// một giá trị (hoặc null).
//
// Cú pháp tham chiếu field: [Tên field bất kỳ] — bọc ngoặc vuông vì `FieldSpec.key`/
// `CalculatedField.key` là chuỗi TỰ DO (dấu cách, tiếng Việt có dấu, ký tự bất kỳ trừ "]"), không
// thể dùng định danh trần kiểu Excel/JS vì nó không chấp nhận Unicode/khoảng trắng an toàn.
import { CalculatedField } from "../types";
import { toLocalYmd } from "./local-date";

/**
 * Trần độ dài chuỗi biểu thức. Công thức số học thật sự (ROAS, CPL, CTR…) không bao giờ cần dài
 * hơn vài trăm ký tự; 2000 dư dả. KHÔNG có trần thì một chuỗi hàng trăm nghìn ký tự vẫn được nhận
 * vào tokenizer/parser (không tràn stack vì các vòng lặp cùng cấp không đệ quy theo độ dài chuỗi
 * phẳng — xem `parseExpression`/`parseTerm`) nhưng tốn thời gian/bộ nhớ vô ích. Cắt sớm bằng lỗi
 * phân tích đọc được, không âm thầm chịu tải một chuỗi rác dán nhầm/cố ý.
 */
const MAX_EXPR_LENGTH = 2000;

/**
 * Trần độ sâu LỒNG NHAU thật sự (ngoặc `(...)` hoặc dấu unary `-`/`+` liên tiếp) — cùng tinh thần
 * với `MAX_DEPTH` của `import-sanitize.ts` (S15.4): công thức thật sâu nhất (vài lớp ngoặc cho
 * một chỉ số phái sinh) không quá 5-10 tầng; 64 dư thoải mái. KHÔNG có trần thì
 * `((((((...))))))` lồng hàng chục nghìn tầng làm đệ quy của parser tràn stack (`RangeError`) —
 * đúng lỗi S15.4 đã dính, chỉ khác chỗ tràn. Kiểm TRƯỚC khi đệ quy tiếp, cắt bằng lỗi phân tích
 * đọc được thay vì để ngôn ngữ ném `RangeError` thô ra UI.
 */
const MAX_DEPTH = 64;

/* ==================================================================================
 * AST — biểu diễn dữ liệu THUẦN, không phải mã thực thi.
 * ================================================================================== */

type ArithOp = "+" | "-" | "*" | "/";
type CmpOp = "=" | "<>" | "<" | "<=" | ">" | ">=";

export type ExprNode =
  | { kind: "num"; value: number }
  | { kind: "str"; value: string }
  | { kind: "bool"; value: boolean }
  | { kind: "field"; key: string }
  /** #62 — `[@tên]`: Parameter của Dashboard; `bindParams` thay bằng hằng trước khi tính. */
  | { kind: "param"; name: string }
  | { kind: "unary"; op: "+" | "-" | "NOT"; arg: ExprNode }
  | { kind: "binary"; op: ArithOp | CmpOp | "AND" | "OR"; left: ExprNode; right: ExprNode }
  | { kind: "call"; fn: string; args: ExprNode[] }
  | { kind: "case"; whens: Array<{ when: ExprNode; then: ExprNode }>; else?: ExprNode };

export type ParseResult = { ok: true; ast: ExprNode } | { ok: false; error: string };

/** #61 — giá trị một biểu thức: số / chữ / logic; ngày là chữ `YYYY-MM-DD` (cùng dạng dữ liệu vault). */
export type ExprValue = number | string | boolean | null;

/** #61 — kiểu kết quả: panel dùng để biết Field mới là Chỉ số (số/logic) hay Phương diện (chữ/ngày). */
export type ExprType = "number" | "text" | "date" | "boolean";

/** Whitelist hàm + số tham số [ít nhất, nhiều nhất]. Tên ngoài bảng này là lỗi phân tích (AC7). */
const FUNCS = new Map<string, [number, number]>([
  ["IF", [3, 3]],
  ["YEAR", [1, 1]],
  ["MONTH", [1, 1]],
  ["WEEK", [1, 1]],
  ["DAY", [1, 1]],
  ["DATE_DIFF", [3, 3]],
  ["TODAY", [0, 0]],
  ["CONCAT", [1, Infinity]],
  ["LOWER", [1, 1]],
  ["UPPER", [1, 1]],
  ["CONTAINS", [2, 2]],
]);
const KEYWORDS = new Set(["AND", "OR", "NOT", "TRUE", "FALSE", "CASE", "WHEN", "THEN", "ELSE", "END"]);
/** Đơn vị DATE_DIFF — nhận cả tiếng Anh lẫn tiếng Việt. */
const DATE_UNITS = new Map<string, "day" | "week" | "month" | "year">([
  ["day", "day"], ["days", "day"], ["ngày", "day"],
  ["week", "week"], ["weeks", "week"], ["tuần", "week"],
  ["month", "month"], ["months", "month"], ["tháng", "month"],
  ["year", "year"], ["years", "year"], ["năm", "year"],
]);

/* ==================================================================================
 * Tokenizer — chuỗi → danh sách token. Whitelist: số, chuỗi trong nháy "…"/'…', toán tử số học
 * và so sánh, ngoặc tròn, dấu phẩy, `[...]` cho tham chiếu field, tên hàm/từ khoá TRONG BẢNG
 * (`FUNCS`/`KEYWORDS`, không phân biệt hoa thường), khoảng trắng. Định danh trần ngoài bảng
 * ("constructor", "process", "require", "__proto__"…) là lỗi phân tích ngay — lớp phòng thủ đầu
 * tiên chống chuỗi độc hại (AC7).
 * ================================================================================== */

type TokenType = "num" | "str" | "field" | "param" | "ident" | ArithOp | CmpOp | "(" | ")" | "," | "eof";

interface Token {
  type: TokenType;
  /** "num": chuỗi số gốc. "str": nội dung chuỗi. "field": tên field. "ident": tên VIẾT HOA. */
  value: string;
  /** Vị trí ký tự bắt đầu token trong chuỗi gốc — dùng dựng thông điệp lỗi đọc được, chỉ vào đúng chỗ. */
  pos: number;
}

/** Lỗi cú pháp NỘI BỘ — bắt lại ở `parseExpr`, không bao giờ lọt ra ngoài module này. */
class ExprSyntaxError extends Error {}

function isDigit(c: string | undefined): boolean {
  return c !== undefined && c >= "0" && c <= "9";
}
const isIdentStart = (c: string | undefined) => c !== undefined && /[A-Za-z_]/.test(c);
const isIdentChar = (c: string | undefined) => c !== undefined && /[A-Za-z0-9_]/.test(c);

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  const n = source.length;
  let i = 0;
  while (i < n) {
    const c = source[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i++;
      continue;
    }
    const two = source.slice(i, i + 2);
    if (two === "<>" || two === "<=" || two === ">=") {
      tokens.push({ type: two, value: two, pos: i });
      i += 2;
      continue;
    }
    if ("+-*/(),=<>".includes(c)) {
      tokens.push({ type: c as TokenType, value: c, pos: i });
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      const end = source.indexOf(c, i + 1);
      if (end < 0) throw new ExprSyntaxError(`Thiếu dấu nháy ${c} đóng chuỗi bắt đầu tại vị trí ${i + 1}.`);
      tokens.push({ type: "str", value: source.slice(i + 1, end), pos: i });
      i = end + 1;
      continue;
    }
    if (c === "[") {
      const start = i;
      let j = i + 1;
      while (j < n && source[j] !== "[" && source[j] !== "]") j++;
      if (j >= n || source[j] !== "]") {
        throw new ExprSyntaxError(`Thiếu dấu "]" đóng tham chiếu trường bắt đầu tại vị trí ${start + 1}.`);
      }
      const key = source.slice(start + 1, j);
      if (key.startsWith("@")) {
        if (key.trim().length === 1) throw new ExprSyntaxError(`Tham chiếu Parameter rỗng "[@]" tại vị trí ${start + 1} — cần ghi tên Parameter sau @.`);
        tokens.push({ type: "param", value: key.slice(1).trim(), pos: start });
        i = j + 1;
        continue;
      }
      if (key.length === 0) {
        throw new ExprSyntaxError(`Tham chiếu trường rỗng "[]" tại vị trí ${start + 1} — cần ghi tên field bên trong.`);
      }
      tokens.push({ type: "field", value: key, pos: start });
      i = j + 1;
      continue;
    }
    if (isDigit(c)) {
      const start = i;
      let j = i;
      while (isDigit(source[j])) j++;
      if (source[j] === "." && isDigit(source[j + 1])) {
        j++;
        while (isDigit(source[j])) j++;
      }
      const text = source.slice(start, j);
      const value = Number(text);
      if (!Number.isFinite(value)) {
        throw new ExprSyntaxError(`Hằng số "${text}" vượt phạm vi số hợp lệ (tại vị trí ${start + 1}).`);
      }
      tokens.push({ type: "num", value: text, pos: start });
      i = j;
      continue;
    }
    if (isIdentStart(c)) {
      let j = i + 1;
      while (isIdentChar(source[j])) j++;
      const word = source.slice(i, j);
      const name = word.toUpperCase();
      if (!FUNCS.has(name) && !KEYWORDS.has(name)) {
        throw new ExprSyntaxError(`"${word}" tại vị trí ${i + 1} không hợp lệ — không phải hàm hay từ khoá đã biết. Tham chiếu field cần bọc ngoặc vuông: [${word}].`);
      }
      tokens.push({ type: "ident", value: name, pos: i });
      i = j;
      continue;
    }
    throw new ExprSyntaxError(`Ký tự không hợp lệ "${c}" tại vị trí ${i + 1}. Chỉ chấp nhận số, "chữ", + - * /, so sánh = <> < <= > >=, ngoặc (), dấu phẩy, hàm và tham chiếu field [Tên field].`);
  }
  tokens.push({ type: "eof", value: "", pos: n });
  return tokens;
}

/* ==================================================================================
 * Parser — recursive descent chuẩn, ưu tiên: OR < AND < NOT < so sánh < (+ -) < (* /) < unary <
 * primary (số, chữ, field, ngoặc, hàm, CASE). Trần độ sâu (`MAX_DEPTH`) chỉ tăng khi thật sự LỒNG
 * XUỐNG một tầng cú pháp (ngoặc, unary, NOT, tham số hàm, nhánh CASE), không tăng khi lặp phẳng
 * nhiều số hạng cùng cấp (vd "1+1+1+...+1" hàng nghìn số hạng vẫn ở depth không đổi).
 * So sánh KHÔNG nối chuỗi: "1 < 2 < 3" là lỗi, không đoán nghĩa.
 * ================================================================================== */

const CMP_OPS = new Set<TokenType>(["=", "<>", "<", "<=", ">", ">="]);

class Parser {
  private readonly tokens: Token[];
  private pos = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.pos];
  }

  /** Token hiện tại sau khi parse xong — dùng kiểm "còn dư ký tự không" ở `parseExpr`. */
  current(): Token {
    return this.peek();
  }

  private advance(): Token {
    return this.tokens[this.pos++];
  }

  private isWord(word: string): boolean {
    const t = this.peek();
    return t.type === "ident" && t.value === word;
  }

  private checkDepth(depth: number): void {
    if (depth > MAX_DEPTH) {
      throw new ExprSyntaxError(`Biểu thức lồng nhau quá sâu (vượt trần ${MAX_DEPTH} tầng ngoặc/dấu/hàm).`);
    }
  }

  /** expression := and ('OR' and)* */
  parseExpression(depth: number): ExprNode {
    this.checkDepth(depth);
    let node = this.parseAnd(depth);
    while (this.isWord("OR")) {
      this.advance();
      node = { kind: "binary", op: "OR", left: node, right: this.parseAnd(depth) };
    }
    return node;
  }

  /** and := not ('AND' not)* */
  private parseAnd(depth: number): ExprNode {
    let node = this.parseNot(depth);
    while (this.isWord("AND")) {
      this.advance();
      node = { kind: "binary", op: "AND", left: node, right: this.parseNot(depth) };
    }
    return node;
  }

  /** not := 'NOT' not | comparison — mỗi NOT lồng thêm 1 tầng thật sự. */
  private parseNot(depth: number): ExprNode {
    this.checkDepth(depth);
    if (this.isWord("NOT")) {
      this.advance();
      return { kind: "unary", op: "NOT", arg: this.parseNot(depth + 1) };
    }
    return this.parseComparison(depth);
  }

  /** comparison := additive (CMP additive)? */
  private parseComparison(depth: number): ExprNode {
    const left = this.parseAdditive(depth);
    const t = this.peek();
    if (!CMP_OPS.has(t.type)) return left;
    this.advance();
    return { kind: "binary", op: t.type as CmpOp, left, right: this.parseAdditive(depth) };
  }

  /** additive := term (('+' | '-') term)* */
  private parseAdditive(depth: number): ExprNode {
    let node = this.parseTerm(depth);
    for (;;) {
      const t = this.peek();
      if (t.type !== "+" && t.type !== "-") return node;
      this.advance();
      node = { kind: "binary", op: t.type, left: node, right: this.parseTerm(depth) };
    }
  }

  /** term := factor (('*' | '/') factor)* */
  private parseTerm(depth: number): ExprNode {
    let node = this.parseFactor(depth);
    for (;;) {
      const t = this.peek();
      if (t.type !== "*" && t.type !== "/") return node;
      this.advance();
      node = { kind: "binary", op: t.type, left: node, right: this.parseFactor(depth) };
    }
  }

  /** factor := ('+' | '-') factor | primary — mỗi dấu unary lồng thêm 1 tầng thật sự. */
  private parseFactor(depth: number): ExprNode {
    this.checkDepth(depth);
    const t = this.peek();
    if (t.type === "+" || t.type === "-") {
      this.advance();
      return { kind: "unary", op: t.type, arg: this.parseFactor(depth + 1) };
    }
    return this.parsePrimary(depth);
  }

  /** primary := NUMBER | STRING | TRUE | FALSE | FIELD | '(' expression ')' | FUNC '(' args ')' | CASE … END */
  private parsePrimary(depth: number): ExprNode {
    this.checkDepth(depth);
    const t = this.peek();
    if (t.type === "num") {
      this.advance();
      return { kind: "num", value: Number(t.value) };
    }
    if (t.type === "str") {
      this.advance();
      return { kind: "str", value: t.value };
    }
    if (t.type === "field") {
      this.advance();
      return { kind: "field", key: t.value };
    }
    if (t.type === "param") {
      this.advance();
      return { kind: "param", name: t.value };
    }
    if (t.type === "(") {
      this.advance();
      const inner = this.parseExpression(depth + 1);
      if (this.peek().type !== ")") {
        throw new ExprSyntaxError(`Thiếu dấu ")" đóng ngoặc (mở tại vị trí ${t.pos + 1}).`);
      }
      this.advance();
      return inner;
    }
    if (t.type === "ident") {
      if (t.value === "TRUE" || t.value === "FALSE") {
        this.advance();
        return { kind: "bool", value: t.value === "TRUE" };
      }
      if (t.value === "CASE") return this.parseCase(depth + 1);
      if (FUNCS.has(t.value)) return this.parseCall(depth + 1);
      throw new ExprSyntaxError(`Từ khoá ${t.value} không đúng chỗ tại vị trí ${t.pos + 1}.`);
    }
    throw new ExprSyntaxError(`Cú pháp không hợp lệ tại vị trí ${t.pos + 1} — cần số, "chữ", tham chiếu field [Tên field], hàm, hoặc dấu "(".`);
  }

  /** FUNC '(' (expression (',' expression)*)? ')' — kiểm số tham số ngay lúc phân tích. */
  private parseCall(depth: number): ExprNode {
    this.checkDepth(depth);
    const name = this.advance();
    if (this.peek().type !== "(") {
      throw new ExprSyntaxError(`Hàm ${name.value} cần dấu "(" ngay sau tên (vị trí ${name.pos + 1}).`);
    }
    this.advance();
    const args: ExprNode[] = [];
    if (this.peek().type !== ")") {
      args.push(this.parseExpression(depth));
      while (this.peek().type === ",") {
        this.advance();
        args.push(this.parseExpression(depth));
      }
    }
    if (this.peek().type !== ")") {
      throw new ExprSyntaxError(`Thiếu dấu ")" đóng hàm ${name.value} (mở tại vị trí ${name.pos + 1}).`);
    }
    this.advance();
    const [min, max] = FUNCS.get(name.value)!;
    if (args.length < min || args.length > max) {
      const need = max === Infinity ? `ít nhất ${min}` : `${min}`;
      throw new ExprSyntaxError(`Hàm ${name.value} cần ${need} tham số, đang có ${args.length}.`);
    }
    if (name.value === "DATE_DIFF") {
      const unit = args[2];
      if (unit.kind !== "str" || !DATE_UNITS.has(unit.value.trim().toLowerCase())) {
        const got = unit.kind === "str" ? `"${unit.value}"` : "không phải chữ cố định";
        throw new ExprSyntaxError(`Đơn vị của DATE_DIFF ${got} không hợp lệ — dùng "day", "week", "month" hoặc "year".`);
      }
    }
    return { kind: "call", fn: name.value, args };
  }

  /** 'CASE' ('WHEN' expression 'THEN' expression)+ ('ELSE' expression)? 'END' */
  private parseCase(depth: number): ExprNode {
    this.checkDepth(depth);
    const start = this.advance();
    if (!this.isWord("WHEN")) throw new ExprSyntaxError(`CASE (vị trí ${start.pos + 1}) cần ít nhất một WHEN … THEN ….`);
    const whens: Array<{ when: ExprNode; then: ExprNode }> = [];
    while (this.isWord("WHEN")) {
      this.advance();
      const when = this.parseExpression(depth);
      if (!this.isWord("THEN")) throw new ExprSyntaxError(`Thiếu THEN sau WHEN tại vị trí ${this.peek().pos + 1}.`);
      this.advance();
      whens.push({ when, then: this.parseExpression(depth) });
    }
    let otherwise: ExprNode | undefined;
    if (this.isWord("ELSE")) {
      this.advance();
      otherwise = this.parseExpression(depth);
    }
    if (!this.isWord("END")) throw new ExprSyntaxError(`Thiếu END đóng CASE (mở tại vị trí ${start.pos + 1}).`);
    this.advance();
    return otherwise ? { kind: "case", whens, else: otherwise } : { kind: "case", whens };
  }
}

/**
 * S18.1 AC1/AC2/AC6 — parser CÔNG KHAI duy nhất của module. Nhận `unknown` vì biểu thức đến từ
 * template/config người dùng nhập (AD-5: untrusted input), không được giả định đã là `string`.
 * KHÔNG BAO GIỜ ném — mọi lỗi (cú pháp rác, input sai kiểu, quá dài, lồng quá sâu, sai số tham số)
 * trả về qua `{ ok: false, error }` với thông điệp tiếng Việt đọc được.
 */
export function parseExpr(source: unknown): ParseResult {
  if (typeof source !== "string") {
    return { ok: false, error: "Biểu thức phải là chuỗi ký tự." };
  }
  if (source.trim().length === 0) {
    return { ok: false, error: "Biểu thức rỗng — chưa nhập công thức." };
  }
  if (source.length > MAX_EXPR_LENGTH) {
    return { ok: false, error: `Biểu thức quá dài (${source.length} ký tự, tối đa ${MAX_EXPR_LENGTH}).` };
  }
  try {
    const tokens = tokenize(source);
    const parser = new Parser(tokens);
    const ast = parser.parseExpression(0);
    const trailing = parser.current();
    if (trailing.type !== "eof") {
      throw new ExprSyntaxError(`Dư thừa nội dung tại vị trí ${trailing.pos + 1} sau khi biểu thức đã kết thúc.`);
    }
    return { ok: true, ast };
  } catch (e) {
    if (e instanceof ExprSyntaxError) return { ok: false, error: e.message };
    // Phòng thủ: lỗi lạ không lường trước cũng không được ném thô ra UI (AC6).
    return { ok: false, error: "Không phân tích được biểu thức." };
  }
}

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
  if (missing !== undefined) return { ok: false, error: `Parameter [@${missing}] không tồn tại trên Dashboard — thêm Bộ lọc cách Parameter tên "${missing}" hoặc sửa biểu thức.` };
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
