// CN1 — hạ tầng đọc file DẠNG BẢNG (CSV nay, mdtable/xlsx sau) dùng CHUNG parseCsv + tabularToRaw.
// Module THUẦN: KHÔNG import "obsidian" — csv.ts (và adapter file khác sau này) đọc file qua vault
// API rồi gọi các hàm ở đây để parse nội dung + đổ vào RawRecord.
import type { RawRecord } from "./source-types";
import { vt } from "../i18n";

/** Bảng đã parse: hàng 1 = header, các hàng sau = rows (key theo header). */
export interface Tabular {
  headers: string[];
  rows: Record<string, unknown>[];
}

/** Delimiter ứng viên — suy 1 LẦN theo hàng header, KHÔNG đoán lại từng dòng. */
const DELIMS = [",", ";", "\t"] as const;

/** Đếm số lần `ch` xuất hiện NGOÀI vùng quote trong 1 dòng (dùng để suy delimiter). */
function countOutsideQuotes(line: string, ch: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') { i++; continue; } // "" escape — vẫn trong quote
        inQuotes = false;
      }
      continue;
    }
    if (c === '"') inQuotes = true;
    else if (c === ch) count++;
  }
  return count;
}

/** Dòng vật lý ĐẦU TIÊN (header), tôn trọng quote — newline TRONG quote không tính là hết dòng. */
function firstLine(text: string): string {
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { i++; continue; }
        inQuotes = false;
      }
      continue;
    }
    if (c === '"') inQuotes = true;
    else if (c === "\n" || c === "\r") return text.slice(0, i);
  }
  return text;
}

/** Suy delimiter từ hàng header — nhiều lần xuất hiện nhất thắng, mặc định "," nếu hoà/không có. */
function inferDelimiter(header: string): string {
  let best: string = DELIMS[0];
  let bestCount = 0;
  for (const d of DELIMS) {
    const c = countOutsideQuotes(header, d);
    if (c > bestCount) {
      best = d;
      bestCount = c;
    }
  }
  return best;
}

/**
 * Parse CSV thuần theo RFC-4180: field trong `"..."` có thể chứa delimiter/newline; `""` = 1 quote
 * escape; CRLF lẫn LF đều đúng; dòng cuối không cần `\n` theo sau. File rỗng → {headers:[],rows:[]},
 * KHÔNG ném. Không dùng lib — CSV thuần không cần papaparse (rule "minimum code").
 */
export function parseCsv(text: string): Tabular {
  if (!text) return { headers: [], rows: [] };
  const delim = inferDelimiter(firstLine(text));

  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; continue; }
        inQuotes = false;
        continue;
      }
      field += c;
      continue;
    }
    if (c === '"') { inQuotes = true; continue; }
    if (c === delim) { row.push(field); field = ""; continue; }
    if (c === "\r") {
      if (text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      records.push(row);
      row = [];
      continue;
    }
    if (c === "\n") {
      row.push(field);
      field = "";
      records.push(row);
      row = [];
      continue;
    }
    field += c;
  }
  // Dòng cuối không có newline theo sau vẫn phải được ghi nhận.
  if (field !== "" || row.length > 0) {
    row.push(field);
    records.push(row);
  }

  if (records.length === 0) return { headers: [], rows: [] };
  const headers = records[0];
  const rows = records.slice(1).map((rec) => {
    const r: Record<string, unknown> = {};
    headers.forEach((h, idx) => (r[h] = rec[idx] ?? ""));
    return r;
  });
  return { headers, rows };
}

/**
 * CN2 — 1 hàng có `|` (đầu/cuối tuỳ ý) hay đủ điều kiện coi là hàng-của-bảng: có chứa `|`.
 * Áp dụng cho cả hàng header lẫn hàng dữ liệu (dừng vòng lặp data row khi gặp hàng KHÔNG khớp).
 */
function isTableRow(line: string): boolean {
  return line.includes("|");
}

/**
 * CN2 — hàng separator GFM: chỉ gồm `-`, `:`, `|`, khoảng trắng, và có ít nhất 1 dấu `-`
 * (phân biệt với hàng rỗng/hàng chỉ có khoảng trắng). Chấp nhận mọi kiểu căn lề (`---`, `:---`,
 * `---:`, `:---:`).
 */
function isSeparatorRow(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  return /^[-:|\s]+$/.test(t) && t.includes("-");
}

/**
 * CN2 — tách 1 hàng bảng Markdown thành các ô: bỏ `|` bọc đầu/cuối (nếu có, không phải escape),
 * tách theo `|` KHÔNG escape, `\|` → `|` literal (giữ nguyên trong ô, không tách), TRIM mỗi ô.
 */
function splitMdRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);

  const fields: string[] = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
      continue;
    }
    if (s[i] === "|") {
      fields.push(cur);
      cur = "";
      continue;
    }
    cur += s[i];
  }
  fields.push(cur);
  return fields.map((f) => f.trim());
}

/**
 * CN2 — parse BẢNG MARKDOWN GFM ĐẦU TIÊN trong text (prose + nhiều bảng → vẫn lấy bảng đầu).
 * Nhận diện: hàng ngay TRƯỚC 1 hàng separator (chỉ gồm `-:|` khoảng trắng) là header; data rows là
 * các hàng-của-bảng liền sau, dừng khi gặp hàng không phải hàng bảng (prose/hết bảng). Không tìm
 * thấy separator nào trong toàn văn bản → `{headers:[],rows:[]}`, KHÔNG ném.
 */
export function parseMarkdownTable(text: string): Tabular {
  if (!text) return { headers: [], rows: [] };
  const lines = text.split(/\r\n|\r|\n/);

  let sepIdx = -1;
  for (let i = 1; i < lines.length; i++) {
    if (isSeparatorRow(lines[i]) && isTableRow(lines[i - 1])) {
      sepIdx = i;
      break;
    }
  }
  if (sepIdx === -1) return { headers: [], rows: [] };

  const headers = splitMdRow(lines[sepIdx - 1]);
  const rows: Record<string, unknown>[] = [];
  for (let j = sepIdx + 1; j < lines.length; j++) {
    if (!isTableRow(lines[j])) break;
    const cells = splitMdRow(lines[j]);
    const r: Record<string, unknown> = {};
    headers.forEach((h, idx) => (r[h] = cells[idx] ?? ""));
    rows.push(r);
  }
  return { headers, rows };
}

/**
 * Tabular → RawRecord[] — MỘT nơi duy nhất row→RawRecord (mdtable/xlsx sau đổ vào đây, không tự
 * viết map riêng). `path` để undefined (mirror nocodb.ts: fact row không map note, `normalize.ts`
 * mint id=title khi path trống). `extra` mặc định `{ file: true }` đối xứng `extra.remote` của
 * nocodb — nguồn tệp trong vault (csv/mdtable) dùng mặc định; CN7.1 Google Sheets là REMOTE nên
 * truyền `{ remote: true, googlesheets: true }` (KHÔNG file). Tham số optional → 2 caller cũ
 * (csv/mdtable) KHÔNG đổi.
 */
/**
 * Chuẩn hoá MỘT ô ở cửa vào (CSV, Google Sheets, bảng Markdown): file xuất tiếng Việt/Excel viết
 * "18.500.000" và "17/11/2026". Không chuẩn hoá thì readNum đọc thành 18,5, aggregate bỏ dòng
 * (Number → NaN), biểu đồ theo ngày bỏ qua — sai lặng lẽ. Chỉ đổi khi dạng KHÔNG nhập nhằng;
 * mã/điện thoại có số 0 đầu, "1.500"/"1,500" (nghìn hay thập phân?) và chữ lẫn số giữ nguyên.
 */
export function normalizeCell(v: string): string {
  const s = v.trim();
  return normalizeDate(s) ?? normalizeNumber(s) ?? v;
}

function normalizeNumber(s: string): string | null {
  const m = /^(-?)(\d[\d., \u00a0]*\d)$/.exec(s);
  if (!m) return null;
  const [, sign, body] = m;
  let out: string | null = null;
  if (/^\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d+)?$/.test(body)) {
    // "25 000 000" (Excel/Sheets nhóm bằng khoảng trắng), có thể kèm thập phân.
    out = body.replace(/[ \u00a0]/g, "").replace(",", ".");
  } else if (body.includes(".") && body.includes(",")) {
    // Có cả hai: dấu đứng sau cùng là thập phân ("18.500.000,5" / "1,250,000.75").
    const dec = body.lastIndexOf(".") > body.lastIndexOf(",") ? "." : ",";
    const grp = dec === "." ? "," : ".";
    const [int, frac] = body.split(dec);
    if (int.includes(dec) || !new RegExp(`^\\d{1,3}(?:\\${grp}\\d{3})+$`).test(int) || !/^\d+$/.test(frac ?? "")) return null;
    out = `${int.split(grp).join("")}.${frac}`;
  } else {
    const sep = body.includes(".") ? "." : body.includes(",") ? "," : null;
    if (!sep) return null;
    const parts = body.split(sep);
    if (parts.length > 2) {
      // Lặp một dấu: chỉ hợp lệ khi là dấu nghìn chia đúng nhóm 3 ("18.500.000").
      if (!new RegExp(`^\\d{1,3}(?:\\${sep}\\d{3})+$`).test(body)) return null;
      out = parts.join("");
    } else if (sep === "," && /^\d{1,2}$/.test(parts[1])) {
      out = `${parts[0]}.${parts[1]}`; // "8,5" thập phân kiểu Việt
    } else {
      return null; // "8.42" đã chuẩn; "1.500"/"1,500" nhập nhằng → giữ nguyên
    }
  }
  if (/^0\d/.test(out)) return null; // số 0 đầu = mã, không phải số
  return sign + out;
}

function normalizeDate(s: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}:\d{2}(?::\d{2})?))?$/.exec(s);
  if (!m) return null;
  let d = Number(m[1]);
  let mo = Number(m[2]);
  if (mo > 12 && d <= 12) [d, mo] = [mo, d]; // kiểu Mỹ m/d/yyyy (ngày > 12 thì chắc chắn)
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const ymd = `${m[3]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return m[4] ? `${ymd} ${m[4].padStart(5, "0")}` : ymd;
}

/** `normalize: false` (#40) giữ ô thô — bảng của widget hiển thị cần trông y như dữ liệu gõ tay cũ. */
export function tabularToRaw(t: Tabular, extra: Record<string, unknown> = { file: true }, normalize = true): RawRecord[] {
  if (t.headers.length === 0) return [];
  const titleKey = t.headers[0];
  return t.rows.map((input): RawRecord => {
    const row: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input)) row[k] = typeof v === "string" && normalize ? normalizeCell(v) : v;
    const v = row[titleKey];
    const title =
      typeof v === "string" && v.trim() ? v : v !== undefined && v !== null && v !== "" ? `${v as string}` : vt("(không tên)");
    return { title, frontmatter: row, extra };
  });
}
