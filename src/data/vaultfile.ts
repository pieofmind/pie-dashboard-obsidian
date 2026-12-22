import { getAllTags } from "obsidian";
import { DataSourceAdapter, VaultFileSource } from "./source-types";
import { vt } from "../i18n";

const pad = (n: number) => String(n).padStart(2, "0");

/** Ngày giờ địa phương "YYYY-MM-DD HH:mm" — cùng dạng chuỗi ngày mà field-types suy là ngày. */
function localStamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Nguồn: MỌI tệp trong vault (kể cả đính kèm), mỗi tệp một bản ghi {name, folder, extension, mtime, tag}.
 * Mới sửa trước — thứ tự mặc định là cái "File gần đây" cần; Entity/View vẫn sắp lại được.
 * Family "fact" (TABLE_SHAPED_KINDS): hàng là lát số liệu để đếm/gộp theo thư mục.
 */
export const vaultFileAdapter: DataSourceAdapter = {
  kind: "vaultfile",
  label: vt("Tệp trong vault"),
  isAvailable: () => true,
  async query(app, source) {
    const folder = (source as VaultFileSource).folder?.replace(/\/$/, "");
    return app.vault
      .getFiles()
      .filter((f) => !folder || f.path.startsWith(folder + "/"))
      .sort((a, b) => b.stat.mtime - a.stat.mtime)
      .map((f) => {
        const tags = (getAllTags(app.metadataCache.getFileCache(f) ?? {}) || []).map((t) => t.replace(/^#/, ""));
        return {
          path: f.path,
          title: f.basename,
          frontmatter: { name: f.name, folder: f.parent?.path || "/", extension: f.extension, mtime: localStamp(f.stat.mtime), tag: tags.join(", ") },
          tags,
        };
      });
  },
};
