import { vt, type Lang } from "../i18n";
/* Cài một Gói dashboard (docs/pack-format.md) — phần THUẦN: từ bộ file của Gói + thư mục người dùng
   chọn → danh sách thư mục cần tạo và file cần ghi. Dùng chung cho bộ cài trong plugin và
   scripts/install-pack.mjs, để hai đường cài không lệch nhau (ADR-0010). Không ghi đè: việc kiểm
   "file đã có" là của phía ghi vault. */

export interface PackManifest {
  id: string;
  name: string;
  desc: string;
  icon: string;
  tier: "free" | "pro";
  folders: Record<string, { label: string; default: string }>;
  sources: { key: string; label: string; folder: string; property?: string; equals?: string; sample?: string; seed?: string[] }[];
}

/** Gói đã nạp: manifest + nội dung file theo đường dẫn tương đối trong thư mục Gói. */
export interface PackBundle {
  manifest: PackManifest;
  files: Record<string, string>;
  /** Bản tiếng Anh (packs/<id>/en/): cùng đường dẫn file, cùng tên field và giá trị khớp dữ liệu, chỉ khác chữ. */
  en?: { manifest: PackManifest; files: Record<string, string> };
}

/** Gói theo ngôn ngữ giao diện: en dùng bản dịch nếu có, còn lại giữ bản gốc tiếng Việt. */
export function localizePack(b: PackBundle, l: Lang): PackBundle {
  return l === "en" && b.en ? { manifest: b.en.manifest, files: b.en.files } : b;
}

export interface PackInstallPlan {
  dashboardName: string;
  dashboardPath: string;
  folders: string[];
  writes: { path: string; text: string }[];
}

/** Bỏ khoảng trắng và gạch chéo đầu/cuối: " /Học tập/ " → "Học tập". */
export function cleanFolder(s: string): string {
  return s.trim().replace(/^\/+|\/+$/g, "");
}

/** Lý do thư mục không dùng được, hoặc null. `"` và `\` đi vào khối JSON của dashboard → vỡ cả file. */
export function folderProblem(folder: string): string | null {
  const f = cleanFolder(folder);
  if (!f) return vt("Thư mục không được để trống.");
  if (/["\\]/.test(f)) return vt("Tên thư mục không được chứa dấu \" hoặc \\.");
  if (f.split("/").some((part) => part === ".." || part === "." || part.startsWith("."))) return vt("Tên thư mục không được bắt đầu bằng dấu chấm.");
  return null;
}

/** Tên dashboard = `dashboard.name` trong dashboard.md của Gói (skill bước 6b dùng đúng tên này). */
export function packDashboardName(dashboardMd: string): string {
  const m = /```json\n([\s\S]*?)\n```/.exec(dashboardMd);
  if (!m) throw new Error(vt("dashboard.md của Gói không có khối JSON"));
  const name = (JSON.parse(m[1]) as { dashboard?: { name?: unknown } } | null)?.dashboard?.name;
  if (typeof name !== "string" || !name.trim()) throw new Error(vt("dashboard.md của Gói thiếu dashboard.name"));
  return name.trim();
}

/** Thư mục mặc định cho từng khoá thư mục của Gói. */
export function defaultFolders(pack: PackManifest): Record<string, string> {
  return Object.fromEntries(Object.entries(pack.folders).map(([k, f]) => [k, cleanFolder(f.default)]));
}

type PackSource = PackManifest["sources"][number];

/** Thay `{{folder:k}}` bằng thư mục đã chọn; khoá lạ giữ nguyên. */
export function fillFolders(text: string, folders: Record<string, string>): string {
  return text.replace(/\{\{folder:([^}]+)\}\}/g, (all, k: string) => folders[k] ?? all);
}

function readPackFile(pack: PackBundle, rel: string): string {
  const t = pack.files[rel];
  if (t === undefined) throw new Error(vt("Gói {id} thiếu file {rel}", { id: pack.manifest.id, rel }));
  return t;
}

/** Note khung (seed) của MỘT Source, đặt vào thư mục của nó. Dùng chung cho cài Gói và nút "Cài dữ liệu mẫu". */
export function seedWrites(
  pack: PackBundle,
  s: PackSource,
  folders: Record<string, string>,
  fill: (text: string) => string = (t) => fillFolders(t, folders)
): { path: string; text: string }[] {
  return (s.seed ?? []).map((rel) => ({ path: `${folders[s.folder]}/${rel.split("/").pop()}`, text: fill(readPackFile(pack, rel)) }));
}

export function planPackInstall(pack: PackBundle, chosen: Record<string, string>, dashFolder: string): PackInstallPlan {
  const m = pack.manifest;
  const folders: Record<string, string> = {};
  for (const k of Object.keys(m.folders)) {
    const f = cleanFolder(chosen[k] ?? m.folders[k].default);
    const bad = folderProblem(f);
    if (bad) throw new Error(`${m.folders[k].label}: ${bad}`);
    folders[k] = f;
  }
  let guidePath = "";
  // {{guide}} = đường dẫn note Hướng dẫn cập nhật (vd link trong rail) — chỉ biết khi đã chọn thư mục dashboard.
  const fill = (text: string) => fillFolders(text, folders).replace(/\{\{guide\}\}/g, () => guidePath);
  const read = (rel: string) => readPackFile(pack, rel);

  const dash = read("dashboard.md");
  const dashboardName = packDashboardName(dash);
  // Thư mục dashboard trống = gốc vault (như cài đặt của plugin).
  const base = cleanFolder(dashFolder);
  const at = (name: string) => (base ? `${base}/${name}` : name);
  const dashboardPath = at(`${dashboardName}.md`);
  guidePath = at(vt("{dashboardName} — hướng dẫn.md", { dashboardName }));
  const writes = [
    { path: dashboardPath, text: fill(dash) },
    { path: guidePath, text: fill(read("huong-dan.md")) },
  ];
  // Chỉ note khung (seed). Note mẫu (sample) là khuôn tạo Bản ghi — ghi vào vault là dữ liệu giả.
  for (const s of m.sources) writes.push(...seedWrites(pack, s, folders, fill));
  return { dashboardName, dashboardPath, folders: [...new Set(Object.values(folders))], writes };
}
