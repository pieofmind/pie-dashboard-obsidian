import { vt } from "../i18n";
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
export type CmpOp = "=" | "<>" | "<" | "<=" | ">" | ">=";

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
export const DATE_UNITS = new Map<string, "day" | "week" | "month" | "year">([
  ["day", "day"], ["days", "day"], ["ngày", "day"], // i18n-ignore: từ khoá đơn vị trong công thức
  ["week", "week"], ["weeks", "week"], ["tuần", "week"], // i18n-ignore: từ khoá đơn vị trong công thức
  ["month", "month"], ["months", "month"], ["tháng", "month"], // i18n-ignore: từ khoá đơn vị trong công thức
  ["year", "year"], ["years", "year"], ["năm", "year"], // i18n-ignore: từ khoá đơn vị trong công thức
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
      if (end < 0) throw new ExprSyntaxError(vt("Thiếu dấu nháy {c} đóng chuỗi bắt đầu tại vị trí {v1}.", { c, v1: i + 1 }));
      tokens.push({ type: "str", value: source.slice(i + 1, end), pos: i });
      i = end + 1;
      continue;
    }
    if (c === "[") {
      const start = i;
      let j = i + 1;
      while (j < n && source[j] !== "[" && source[j] !== "]") j++;
      if (j >= n || source[j] !== "]") {
        throw new ExprSyntaxError(vt("Thiếu dấu \"]\" đóng tham chiếu trường bắt đầu tại vị trí {v0}.", { v0: start + 1 }));
      }
      const key = source.slice(start + 1, j);
      if (key.startsWith("@")) {
        if (key.trim().length === 1) throw new ExprSyntaxError(vt("Tham chiếu Parameter rỗng \"[@]\" tại vị trí {v0} — cần ghi tên Parameter sau @.", { v0: start + 1 }));
        tokens.push({ type: "param", value: key.slice(1).trim(), pos: start });
        i = j + 1;
        continue;
      }
      if (key.length === 0) {
        throw new ExprSyntaxError(vt("Tham chiếu trường rỗng \"[]\" tại vị trí {v0} — cần ghi tên field bên trong.", { v0: start + 1 }));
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
        throw new ExprSyntaxError(vt("Hằng số \"{text}\" vượt phạm vi số hợp lệ (tại vị trí {v1}).", { text, v1: start + 1 }));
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
        throw new ExprSyntaxError(vt("\"{word}\" tại vị trí {v1} không hợp lệ — không phải hàm hay từ khoá đã biết. Tham chiếu field cần bọc ngoặc vuông: [{v2}].", { word, v1: i + 1, v2: word }));
      }
      tokens.push({ type: "ident", value: name, pos: i });
      i = j;
      continue;
    }
    throw new ExprSyntaxError(vt("Ký tự không hợp lệ \"{c}\" tại vị trí {v1}. Chỉ chấp nhận số, \"chữ\", + - * /, so sánh = <> < <= > >=, ngoặc (), dấu phẩy, hàm và tham chiếu field [Tên field].", { c, v1: i + 1 }));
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
      throw new ExprSyntaxError(vt("Biểu thức lồng nhau quá sâu (vượt trần {MAX_DEPTH} tầng ngoặc/dấu/hàm).", { MAX_DEPTH }));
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
        throw new ExprSyntaxError(vt("Thiếu dấu \")\" đóng ngoặc (mở tại vị trí {v0}).", { v0: t.pos + 1 }));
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
      throw new ExprSyntaxError(vt("Từ khoá {value} không đúng chỗ tại vị trí {v1}.", { value: t.value, v1: t.pos + 1 }));
    }
    throw new ExprSyntaxError(vt("Cú pháp không hợp lệ tại vị trí {v0} — cần số, \"chữ\", tham chiếu field [Tên field], hàm, hoặc dấu \"(\".", { v0: t.pos + 1 }));
  }

  /** FUNC '(' (expression (',' expression)*)? ')' — kiểm số tham số ngay lúc phân tích. */
  private parseCall(depth: number): ExprNode {
    this.checkDepth(depth);
    const name = this.advance();
    if (this.peek().type !== "(") {
      throw new ExprSyntaxError(vt("Hàm {value} cần dấu \"(\" ngay sau tên (vị trí {v1}).", { value: name.value, v1: name.pos + 1 }));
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
      throw new ExprSyntaxError(vt("Thiếu dấu \")\" đóng hàm {value} (mở tại vị trí {v1}).", { value: name.value, v1: name.pos + 1 }));
    }
    this.advance();
    const [min, max] = FUNCS.get(name.value)!;
    if (args.length < min || args.length > max) {
      const need = max === Infinity ? vt("ít nhất {min}", { min }) : `${min}`;
      throw new ExprSyntaxError(vt("Hàm {value} cần {need} tham số, đang có {length}.", { value: name.value, need, length: args.length }));
    }
    if (name.value === "DATE_DIFF") {
      const unit = args[2];
      if (unit.kind !== "str" || !DATE_UNITS.has(unit.value.trim().toLowerCase())) {
        const got = unit.kind === "str" ? `"${unit.value}"` : vt("không phải chữ cố định");
        throw new ExprSyntaxError(vt("Đơn vị của DATE_DIFF {got} không hợp lệ — dùng \"day\", \"week\", \"month\" hoặc \"year\".", { got }));
      }
    }
    return { kind: "call", fn: name.value, args };
  }

  /** 'CASE' ('WHEN' expression 'THEN' expression)+ ('ELSE' expression)? 'END' */
  private parseCase(depth: number): ExprNode {
    this.checkDepth(depth);
    const start = this.advance();
    if (!this.isWord("WHEN")) throw new ExprSyntaxError(vt("CASE (vị trí {v0}) cần ít nhất một WHEN … THEN ….", { v0: start.pos + 1 }));
    const whens: Array<{ when: ExprNode; then: ExprNode }> = [];
    while (this.isWord("WHEN")) {
      this.advance();
      const when = this.parseExpression(depth);
      if (!this.isWord("THEN")) throw new ExprSyntaxError(vt("Thiếu THEN sau WHEN tại vị trí {v0}.", { v0: this.peek().pos + 1 }));
      this.advance();
      whens.push({ when, then: this.parseExpression(depth) });
    }
    let otherwise: ExprNode | undefined;
    if (this.isWord("ELSE")) {
      this.advance();
      otherwise = this.parseExpression(depth);
    }
    if (!this.isWord("END")) throw new ExprSyntaxError(vt("Thiếu END đóng CASE (mở tại vị trí {v0}).", { v0: start.pos + 1 }));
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
    return { ok: false, error: vt("Biểu thức phải là chuỗi ký tự.") };
  }
  if (source.trim().length === 0) {
    return { ok: false, error: vt("Biểu thức rỗng — chưa nhập công thức.") };
  }
  if (source.length > MAX_EXPR_LENGTH) {
    return { ok: false, error: vt("Biểu thức quá dài ({length} ký tự, tối đa {MAX_EXPR_LENGTH}).", { length: source.length, MAX_EXPR_LENGTH }) };
  }
  try {
    const tokens = tokenize(source);
    const parser = new Parser(tokens);
    const ast = parser.parseExpression(0);
    const trailing = parser.current();
    if (trailing.type !== "eof") {
      throw new ExprSyntaxError(vt("Dư thừa nội dung tại vị trí {v0} sau khi biểu thức đã kết thúc.", { v0: trailing.pos + 1 }));
    }
    return { ok: true, ast };
  } catch (e) {
    if (e instanceof ExprSyntaxError) return { ok: false, error: e.message };
    // Phòng thủ: lỗi lạ không lường trước cũng không được ném thô ra UI (AC6).
    return { ok: false, error: vt("Không phân tích được biểu thức.") };
  }
}
