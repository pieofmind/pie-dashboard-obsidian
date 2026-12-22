import { App, TFile, getAllTags } from "obsidian";
import {
  DataSourceAdapter,
  FolderSource,
  PropertySource,
  RawRecord,
  TagSource,
  TaskSource,
} from "./source-types";
import { buildPieTaskRecord, groupPieTaskHierarchy } from "./pie-task";
import { vt } from "../i18n";

/** File → RawRecord qua metadataCache (không parse tay). */
export function fileToRaw(app: App, f: TFile, fm?: Record<string, unknown>): RawRecord {
  const cache = app.metadataCache.getFileCache(f);
  const frontmatter: Record<string, unknown> = fm || cache?.frontmatter || {};
  const tags = (getAllTags(cache ?? {}) || []).map((t) => t.replace(/^#/, ""));
  const links = (cache?.links || []).map((l) => l.link);
  const fmTitle = frontmatter.title;
  return {
    path: f.path,
    title: typeof fmTitle === "string" && fmTitle.trim() ? fmTitle : f.basename,
    frontmatter,
    tags,
    links,
  };
}

function inFolder(path: string, folder?: string): boolean {
  if (!folder) return true;
  const norm = folder.replace(/\/$/, "");
  return path === norm || path.startsWith(norm + "/");
}

/** Nguồn: mọi note trong thư mục. */
export const folderAdapter: DataSourceAdapter = {
  kind: "folder",
  label: vt("Thư mục"),
  isAvailable: () => true,
  async query(app, source) {
    const s = source as FolderSource;
    return app.vault
      .getMarkdownFiles()
      .filter((f) => inFolder(f.path, s.path))
      .map((f) => fileToRaw(app, f));
  },
};

/** Nguồn: note có property khớp (workhorse — tái hiện `subtype == "project"` native). */
export const propertyAdapter: DataSourceAdapter = {
  kind: "property",
  label: vt("Theo property"),
  isAvailable: () => true,
  async query(app, source) {
    const s = source as PropertySource;
    const out: RawRecord[] = [];
    for (const f of app.vault.getMarkdownFiles()) {
      if (!inFolder(f.path, s.folder)) continue;
      const fm = (app.metadataCache.getFileCache(f)?.frontmatter as Record<string, unknown>) || {};
      const val = fm[s.property];
      const match = s.exists
        ? val !== undefined
        : s.equals === undefined
          ? val !== undefined
          : String(val) === String(s.equals);
      if (match) out.push(fileToRaw(app, f, fm));
    }
    return out;
  },
};

/** Nguồn: note chứa tag. */
export const tagAdapter: DataSourceAdapter = {
  kind: "tag",
  label: vt("Theo tag"),
  isAvailable: () => true,
  async query(app, source) {
    const s = source as TagSource;
    const want = s.tag.replace(/^#/, "");
    return app.vault
      .getMarkdownFiles()
      .filter((f) => {
        const tags = (getAllTags(app.metadataCache.getFileCache(f) ?? {}) || []).map((t) =>
          t.replace(/^#/, "")
        );
        return tags.some(
          (t) => t === want || (s.includeChildren !== false && t.startsWith(want + "/"))
        );
      })
      .map((f) => fileToRaw(app, f));
  },
};

/** Lane = tiêu đề `##` gần nhất PHÍA TRÊN dòng — headings đã sắp theo thứ tự dòng trong cache. */
function laneForLine(
  headings: { level: number; heading: string; position: { start: { line: number } } }[] | undefined,
  line: number
): string | undefined {
  let lane: string | undefined;
  for (const h of headings || []) {
    if (h.level === 2 && h.position.start.line < line) {
      lane = h.heading.trim();
    } else if (h.position.start.line >= line) {
      break;
    }
  }
  return lane;
}

/** Nguồn: task (checkbox) trong 1 note/thư mục. Đọc thêm token metadata Pie Tasks khi có
 *  (S20.2) — task trần không token vẫn ra {status, done} y như cũ (AC7, tương thích ngược). */
export const taskAdapter: DataSourceAdapter = {
  kind: "task",
  label: vt("Việc (task)"),
  isAvailable: () => true,
  async query(app, source) {
    const s = source as TaskSource;
    const files = s.path
      ? app.vault.getMarkdownFiles().filter((f) => inFolder(f.path, s.path) || f.path === s.path)
      : app.vault.getMarkdownFiles();
    const out: RawRecord[] = [];
    for (const f of files) {
      const cache = app.metadataCache.getFileCache(f);
      const items = cache?.listItems || [];
      const tasks = items.filter((li) => li.task !== undefined);
      if (!tasks.length) continue;
      const lines = (await app.vault.cachedRead(f)).split("\n");

      // AC6 — gộp việc con thụt lề vào việc cha, dùng position/parent của listItems.
      const hierarchy = groupPieTaskHierarchy(
        tasks.map((li) => ({
          line: li.position.start.line,
          parent: li.parent,
          done: li.task !== " " && li.task !== "",
        }))
      );

      for (const li of tasks) {
        const line = li.position.start.line;
        if (hierarchy.childLines.has(line)) continue; // con đã gộp vào cha, không phát mục riêng
        const done = li.task !== " " && li.task !== "";
        if (s.status === "open" && done) continue;
        if (s.status === "done" && !done) continue;
        const raw = lines[line] || "";
        const text = raw.replace(/^\s*[-*+]\s*\[.\]\s*/, "").trim();
        const counts = hierarchy.counts.get(line);
        const { title, properties } = buildPieTaskRecord({
          text,
          done,
          lane: laneForLine(cache?.headings, line),
          subtasks: counts ? { total: counts.subtasks, done: counts.subtasksDone } : undefined,
        });
        out.push({ path: f.path, title, frontmatter: properties });
      }
    }
    return out;
  },
};

export const nativeAdapters: DataSourceAdapter[] = [
  propertyAdapter,
  folderAdapter,
  tagAdapter,
  taskAdapter,
];
