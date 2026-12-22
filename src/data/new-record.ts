import type { DataSourceDef } from "./source-types";
import { vt } from "../i18n";

/* ADR-0009 — plugin được TẠO Bản ghi mới từ note mẫu, không sửa/xoá dữ liệu có sẵn.
   File này là phần THUẦN (không Obsidian/DOM): quyết định có tạo được không, đặt ở đâu,
   note mới cần property gì. Phần chạm vault nằm ở src/new-record-note.ts. */

export interface NewRecordPlan {
  /** Thư mục đặt note mới. "" = gốc vault. */
  folder: string;
  /** Property BẮT BUỘC để note lọt vào Source (giá trị cố định). */
  seed: Record<string, string>;
  /** Property để trống sẵn cho người dùng điền (các cột View đang hiện). */
  blanks: string[];
}

/** Source mà mỗi Bản ghi là một note → kế hoạch tạo note. Source khác (task, bảng, kho ngoài) → null. */
export function planNewRecord(source: DataSourceDef, blanks: string[] = []): NewRecordPlan | null {
  const clean = (list: string[], taken: string[]) => {
    const out: string[] = [];
    for (const raw of list) {
      const k = String(raw ?? "").trim();
      if (k && !taken.includes(k) && !out.includes(k)) out.push(k);
    }
    return out;
  };
  if (source.kind === "folder") {
    const folder = trimSlash(source.path ?? "");
    return { folder, seed: {}, blanks: clean(blanks, []) };
  }
  if (source.kind === "property") {
    const property = String(source.property ?? "").trim();
    // Không biết property nào thì note mới không thể lọt vào Source → thà không cho tạo.
    if (!property) return null;
    const seed = { [property]: String(source.equals ?? "") };
    return { folder: trimSlash(source.folder ?? ""), seed, blanks: clean(blanks, [property]) };
  }
  return null;
}

/** Vì sao không tạo được Bản ghi từ dashboard — câu nói thẳng cho người dùng. */
export function whyNoNewRecord(source: DataSourceDef): string {
  switch (source.kind) {
    case "property":
      return vt("Nguồn chưa khai property nào — mở Sửa widget để khai trước.");
    case "task":
      return vt("Nguồn là danh sách việc trong note — thêm một dòng việc ngay trong note đó.");
    case "tag":
      return vt("Nguồn theo tag — tạo note rồi gắn tag, dashboard chưa tạo hộ được.");
    case "csv":
    case "mdtable":
    case "jsonfile":
      return vt("Nguồn là bảng — thêm dòng ngay trong file bảng.");
    case "bases":
    case "dataview":
      return vt("Nguồn là truy vấn — tạo note hợp truy vấn đó trong vault.");
    default:
      return vt("Nguồn nằm ở kho ngoài — thêm bản ghi ngay trong kho đó.");
  }
}

/** Nội dung note mới: frontmatter đủ để lọt vào Source, thân để trống. */
export function recordNoteText(plan: NewRecordPlan): string {
  const lines = ["---"];
  for (const [k, v] of Object.entries(plan.seed)) lines.push(`${k}: ${yamlValue(v)}`);
  for (const k of plan.blanks) lines.push(`${k}: ""`);
  lines.push("---", "");
  return lines.join("\n");
}

/** Tên file an toàn từ tiêu đề người dùng gõ. Rỗng/toàn ký tự cấm → "Bản ghi mới". */
export function safeRecordName(raw: string): string {
  const clean = String(raw ?? "")
    .replace(/[\\/:*?"<>|#^[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .trim();
  return clean || vt("Bản ghi mới");
}

/** Đường dẫn note mới; `taken` = các đường dẫn đã có (trùng thì thêm " 2", " 3"…). */
export function recordPath(folder: string, name: string, taken: (path: string) => boolean): string {
  const dir = trimSlash(folder);
  for (let n = 1; ; n++) {
    const path = `${dir ? dir + "/" : ""}${name}${n > 1 ? " " + n : ""}.md`;
    if (!taken(path)) return path;
  }
}

function trimSlash(s: string): string {
  return String(s ?? "").replace(/^\/+|\/+$/g, "").trim();
}

/** Chuỗi → giá trị YAML an toàn (luôn nháy kép, escape \ và "). */
function yamlValue(v: string): string {
  return `"${String(v ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}
