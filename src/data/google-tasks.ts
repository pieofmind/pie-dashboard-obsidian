import type { ConnectionType, ConnResolver, ConnPersist, ResourceOption } from "./connection-types";
import type { DataSourceAdapter, GoogleTasksSource, RawRecord } from "./source-types";
import { GOOGLE_TASKS_SCOPE, googleAccessFor, googleGetJson, parseBundle } from "./google-auth";
import { at } from "./json-read";
import { vt } from "../i18n";

/**
 * Connector Google Tasks (chỉ đọc). Việc của MỘT danh sách thành bản ghi để bảng việc / Kanban / collection đọc.
 * Cùng bộ property với việc trong vault (`status` "xong"/"chưa", `done`, `due`, `subtasks`) nên các widget
 * việc đọc được cả hai nguồn. Đăng nhập + kiểm scope + lỗi dễ hiểu ở `google-auth.ts`.
 */

const API = "https://tasks.googleapis.com/tasks/v1";
const SERVICE = "Google Tasks";
const PAGE_SIZE = 100;
const MAX_PAGES = 20;
const MAX_TASKS = PAGE_SIZE * MAX_PAGES;

interface GTask {
  id?: string;
  title?: string;
  status?: string;
  due?: string;
  notes?: string;
  completed?: string;
  parent?: string;
  deleted?: boolean;
  webViewLink?: string;
}

/**
 * Việc → RawRecord. THUẦN. `due`/`completed` cắt 10 ký tự đầu của chuỗi RFC3339 (Google ghi ngày hạn là
 * nửa đêm UTC của chính ngày đó — cắt chuỗi cho đúng ngày, không qua Date/múi giờ). Việc cha có `subtasks`
 * và `subtasksDone`; việc con có `parent` = TIÊU ĐỀ việc cha. `listName` không có thì không ghi `list`.
 */
export function tasksToRaw(tasks: GTask[], listName?: string): RawRecord[] {
  const live = tasks.filter((t) => !t.deleted);
  const titleOf = new Map<string, string>();
  for (const t of live) if (t.id) titleOf.set(t.id, t.title?.trim() || vt("(việc không tên)"));
  const kids = new Map<string, { total: number; done: number }>();
  for (const t of live) {
    if (!t.parent) continue;
    const k = kids.get(t.parent) ?? { total: 0, done: 0 };
    k.total++;
    if (t.status === "completed") k.done++;
    kids.set(t.parent, k);
  }
  return live.map((t) => {
    const done = t.status === "completed";
    const fm: Record<string, unknown> = { status: done ? "xong" : "chưa", done }; // i18n-ignore: frontmatter ghi vào vault
    if (t.due) fm.due = t.due.slice(0, 10);
    if (t.completed) fm.completed = t.completed.slice(0, 10);
    if (t.notes) fm.notes = t.notes;
    if (listName) fm.list = listName;
    if (t.parent && titleOf.has(t.parent)) fm.parent = titleOf.get(t.parent);
    if (t.webViewLink) fm.link = t.webViewLink;
    const k = t.id ? kids.get(t.id) : undefined;
    if (k) {
      fm.subtasks = k.total;
      fm.subtasksDone = k.done;
    }
    return { title: t.title?.trim() || vt("(việc không tên)"), frontmatter: fm, extra: { remote: true, googletasks: true } };
  });
}

function tasksUrl(listId: string, pageToken?: string): string {
  const params = new URLSearchParams({ showCompleted: "true", showHidden: "true", maxResults: String(PAGE_SIZE) });
  if (pageToken) params.set("pageToken", pageToken);
  return `${API}/lists/${encodeURIComponent(listId)}/tasks?${params.toString()}`;
}

export function makeGoogleTasksAdapter(resolve: ConnResolver, persist?: ConnPersist): DataSourceAdapter {
  const persistFn: ConnPersist = persist ?? (async () => {});
  return {
    kind: "googletasks",
    label: SERVICE,
    isAvailable() {
      return true;
    },
    async query(_app, source) {
      const s = source as GoogleTasksSource;
      if (!s.taskListId) throw new Error(vt("{SERVICE}: chưa cấu hình — chọn danh sách việc trong widget", { SERVICE }));
      const access = await googleAccessFor(SERVICE, GOOGLE_TASKS_SCOPE, s.connectionId, resolve, persistFn);
      const all: GTask[] = [];
      let pageToken: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const body = await googleGetJson(SERVICE, tasksUrl(s.taskListId, pageToken), access);
        const items = at(body, "items");
        all.push(...((Array.isArray(items) ? items : []) as GTask[]));
        const nextPageToken = at(body, "nextPageToken");
        pageToken = typeof nextPageToken === "string" && nextPageToken ? nextPageToken : undefined;
        if (!pageToken || all.length >= MAX_TASKS) break;
      }
      return tasksToRaw(all.slice(0, MAX_TASKS));
    },
    async describeResource(): Promise<null> {
      return null;
    },
  };
}

/** Liệt kê danh sách việc → dropdown. Token hết hạn / thiếu quyền / lỗi → [] (wizard fallback ô nhập tay). */
export async function listGoogleTaskLists(ctx: { config: Record<string, unknown>; secret?: string }): Promise<ResourceOption[]> {
  const access = parseBundle(ctx.secret)?.access ?? "";
  if (!access) return [];
  let body: unknown;
  try {
    body = await googleGetJson(SERVICE, `${API}/users/@me/lists?maxResults=100`, access);
  } catch {
    return [];
  }
  const bodyItems = at(body, "items");
  const items = (Array.isArray(bodyItems) ? bodyItems : []) as Array<{ id?: string; title?: string }>;
  const out: ResourceOption[] = [];
  for (const l of items) {
    if (!l.id) continue;
    out.push({ label: l.title || l.id, values: { taskListId: l.id } });
  }
  return out;
}

export const googleTasksConnectionType: ConnectionType = {
  type: "googletasks",
  label: SERVICE,
  icon: "check-square",
  accountType: "google",
  configFields: [],
  secretFields: [],
  resourceFields: [{ key: "taskListId", label: vt("Danh sách việc"), type: "text", placeholder: "@default" }],
  listResources: listGoogleTaskLists,
  makeAdapter: makeGoogleTasksAdapter,
};
