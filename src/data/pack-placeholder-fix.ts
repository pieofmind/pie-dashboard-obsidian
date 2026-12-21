// Nút "Cài dữ liệu mẫu" — Entity còn `{{folder:KEY}}` vì dashboard được chép thô từ Gói (không qua bộ cài).
// Phần THUẦN: tìm Source của Gói đóng sẵn khớp placeholder, lập kế hoạch tạo thư mục + note khung
// (dùng chung seedWrites với bộ cài), và điền thư mục vào mọi Entity cùng khoá. Ghi vault: installPackPlan.
import type { CollectionDef } from "../types";
import { cleanFolder, folderProblem, seedWrites, type PackBundle, type PackManifest } from "./pack-install";
import { sourcePlaceholders } from "./source-placeholder";
import type { DataSourceDef } from "./source-types";

export interface PackSourceMatch {
  pack: PackBundle;
  source: PackManifest["sources"][number];
  folderKey: string;
  folder: string;
}

/** Source của Entity chỉ còn đúng một `{{folder:KEY}}` và một Gói khai Source cùng KEY (cùng property/equals) → khớp. */
export function matchPackSource(source: DataSourceDef, packs: PackBundle[]): PackSourceMatch | null {
  const ph = sourcePlaceholders(source);
  // shortcut: chỉ xử lý Entity có MỘT placeholder thư mục; Gói nào sinh Source nhiều thư mục thì mở rộng ở đây.
  const key = ph.length === 1 ? /^\{\{folder:([^}]+)\}\}$/.exec(ph[0])?.[1] : undefined;
  if (!key) return null;
  const s = source as { property?: unknown; equals?: unknown };
  for (const pack of packs) {
    const hit = pack.manifest.sources.find(
      (p) =>
        p.folder === key &&
        (s.property === undefined || p.property === s.property) &&
        (s.equals === undefined || p.equals === s.equals)
    );
    const def = pack.manifest.folders[key]?.default;
    if (hit && def !== undefined && !folderProblem(def)) return { pack, source: hit, folderKey: key, folder: cleanFolder(def) };
  }
  return null;
}

/** Thư mục mặc định + note khung của riêng Source đó. Không có `sample` vì note mẫu là dữ liệu giả (xem planPackInstall). */
export function planSourceFix(m: PackSourceMatch): { folders: string[]; writes: { path: string; text: string }[] } {
  const folders = { [m.folderKey]: m.folder };
  return { folders: [m.folder], writes: seedWrites(m.pack, m.source, folders) };
}

/** Điền `{{folder:KEY}}` = folder vào mọi chuỗi trong Source của mọi Entity. Entity không đổi giữ nguyên tham chiếu. */
export function fillFolderPlaceholder(collections: CollectionDef[], key: string, folder: string): CollectionDef[] {
  const token = `{{folder:${key}}}`;
  const fill = (v: unknown): unknown =>
    typeof v === "string"
      ? v.split(token).join(folder)
      : Array.isArray(v)
        ? v.map(fill)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]))
          : v;
  return collections.map((c) =>
    JSON.stringify(c.source).includes(token) ? { ...c, source: fill(c.source) as DataSourceDef } : c
  );
}
