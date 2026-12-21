// Sidebar nav — thuần, không đụng Obsidian/DOM (view nối render + gọi API).
// Nav mặc định TỰ liệt kê dashboard (bấm = chuyển); cấu hình được với hành động note/command/url.
import { linkAction, type LinkActionResult } from "./link-action";
import { str as toText } from "../data/json-read";

export interface NavItemCfg {
  label?: string;
  icon?: string;
  note?: string;
  command?: string;
  url?: string;
  /** Chuyển dashboard — theo id hoặc theo tên (tên tiện gõ tay). */
  dashboard?: string;
}
export interface NavGroupCfg {
  label?: string;
  items?: NavItemCfg[];
}

export interface DashboardRef {
  id: string;
  name: string;
}

export type NavAction = LinkActionResult | { kind: "dashboard"; value: string };

export interface NavItemModel {
  label: string;
  icon?: string;
  action: NavAction;
  active: boolean;
}
export interface NavGroupModel {
  label: string;
  items: NavItemModel[];
}

/** Resolve dashboard theo id trước, không có thì theo tên (khớp chính xác). undefined nếu không thấy. */
function resolveDashboardId(ref: string, dashboards: DashboardRef[]): string | undefined {
  const t = ref.trim();
  if (!t) return undefined;
  if (dashboards.some((d) => d.id === t)) return t;
  return dashboards.find((d) => d.name === t)?.id;
}

/**
 * Hành động của một nav item. Ưu tiên dashboard > note > command > url (dashboard là mục đích
 * chính của sidebar). URL/note/command dùng CHUNG link-action (đã test, có chặn scheme nguy hiểm).
 * dashboard trỏ tới bản không tồn tại → none (không nhảy bậy).
 */
export function navItemAction(item: NavItemCfg | null | undefined, dashboards: DashboardRef[]): NavAction {
  if (!item || typeof item !== "object") return { kind: "none" };
  const dash = typeof item.dashboard === "string" ? resolveDashboardId(item.dashboard, dashboards) : undefined;
  if (dash) return { kind: "dashboard", value: dash };
  if (typeof item.dashboard === "string" && item.dashboard.trim()) return { kind: "none" }; // trỏ dashboard lạ
  return linkAction(item);
}

/**
 * Mô hình nav để render. Không cấu hình (hoặc rỗng) → 1 nhóm liệt kê MỌI dashboard, bấm = chuyển,
 * dashboard đang mở được đánh dấu active → sidebar dùng được ngay mà không cần cài gì.
 */
export function sidebarNavModel(
  cfg: NavGroupCfg[] | undefined,
  dashboards: DashboardRef[],
  activeDashboardId: string
): NavGroupModel[] {
  const groups = Array.isArray(cfg) && cfg.length ? cfg : null;
  if (!groups) {
    if (!dashboards.length) return [];
    return [
      {
        label: "Dashboard",
        items: dashboards.map((d) => ({
          label: d.name,
          action: { kind: "dashboard" as const, value: d.id },
          active: d.id === activeDashboardId,
        })),
      },
    ];
  }
  return groups.map((g) => ({
    label: String(g.label ?? ""),
    items: (Array.isArray(g.items) ? g.items : []).map((it) => {
      const action = navItemAction(it, dashboards);
      return {
        label: String(it.label ?? ""),
        icon: typeof it.icon === "string" ? it.icon : undefined,
        action,
        active: action.kind === "dashboard" && action.value === activeDashboardId,
      };
    }),
  }));
}

/* ============================================================
   S14.6 — Chuyển đổi cho TRÌNH SỬA menu. Trình sửa dùng danh sách PHẲNG (mỗi dòng: nhóm ·
   nhãn · icon · loại · giá trị) vì thêm/xoá dễ hơn cây lồng nhau; lưu xuống vẫn là nhóm.
   ============================================================ */

export type NavRowKind = "dashboard" | "note" | "command" | "url" | "none";

export interface NavRow {
  group: string;
  label: string;
  icon: string;
  kind: NavRowKind;
  value: string;
}

/** Cấu hình nhóm → danh sách dòng phẳng để hiện trong trình sửa. */
export function navConfigToRows(cfg: NavGroupCfg[] | undefined): NavRow[] {
  if (!Array.isArray(cfg)) return [];
  const rows: NavRow[] = [];
  for (const g of cfg) {
    for (const it of Array.isArray(g?.items) ? g.items : []) {
      const kind: NavRowKind = it.dashboard
        ? "dashboard"
        : it.note
          ? "note"
          : it.command
            ? "command"
            : it.url
              ? "url"
              : "none";
      const value = kind === "none" ? "" : toText((it as Record<string, unknown>)[kind]);
      rows.push({ group: String(g?.label ?? ""), label: String(it.label ?? ""), icon: String(it.icon ?? ""), kind, value });
    }
  }
  return rows;
}

/**
 * Danh sách dòng → cấu hình nhóm. Gom theo TÊN nhóm (dòng cùng tên nằm rời nhau vẫn gộp, người
 * dùng không phải tự sắp xếp), giữ thứ tự xuất hiện. Dòng không có nhãn bị bỏ (dòng trống lỡ thêm).
 */
export function rowsToNavConfig(rows: NavRow[]): NavGroupCfg[] {
  const byGroup = new Map<string, NavItemCfg[]>();
  for (const r of Array.isArray(rows) ? rows : []) {
    const label = String(r?.label ?? "").trim();
    if (!label) continue;
    const item: NavItemCfg = { label };
    const icon = String(r.icon ?? "").trim();
    if (icon) item.icon = icon;
    const value = String(r.value ?? "").trim();
    if (r.kind !== "none" && value) (item as Record<string, unknown>)[r.kind] = value;
    const g = String(r.group ?? "").trim();
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g)!.push(item);
  }
  return [...byGroup].map(([label, items]) => ({ label, items }));
}

/* ============================================================
   S14.8 — Thao tác trên cây nav cho trình sửa dạng THẺ NHÓM.
   Tất cả BẤT BIẾN: trả mảng mới, không sửa đầu vào (sửa tại chỗ dễ làm UI lệch state).
   Chỉ số sai / đụng biên → trả nguyên trạng thay vì ném.
   ============================================================ */

function replaceAt<T>(arr: T[], i: number, v: T): T[] {
  return arr.map((x, k) => (k === i ? v : x));
}

function move<T>(arr: T[], i: number, delta: number): T[] {
  const j = i + delta;
  if (i < 0 || i >= arr.length || j < 0 || j >= arr.length) return arr.slice();
  const out = arr.slice();
  const [it] = out.splice(i, 1);
  out.splice(j, 0, it);
  return out;
}

const hasGroup = (gs: NavGroupCfg[], gi: number) => gi >= 0 && gi < gs.length;

export const navOps = {
  addGroup(groups: NavGroupCfg[], label: string): NavGroupCfg[] {
    return [...groups, { label, items: [] }];
  },
  removeGroup(groups: NavGroupCfg[], gi: number): NavGroupCfg[] {
    return hasGroup(groups, gi) ? groups.filter((_, k) => k !== gi) : groups.slice();
  },
  renameGroup(groups: NavGroupCfg[], gi: number, label: string): NavGroupCfg[] {
    return hasGroup(groups, gi) ? replaceAt(groups, gi, { ...groups[gi], label }) : groups.slice();
  },
  moveGroup(groups: NavGroupCfg[], gi: number, delta: number): NavGroupCfg[] {
    return move(groups, gi, delta);
  },
  addItem(groups: NavGroupCfg[], gi: number, item: NavItemCfg): NavGroupCfg[] {
    if (!hasGroup(groups, gi)) return groups.slice();
    const items = [...(groups[gi].items ?? []), item];
    return replaceAt(groups, gi, { ...groups[gi], items });
  },
  removeItem(groups: NavGroupCfg[], gi: number, ii: number): NavGroupCfg[] {
    if (!hasGroup(groups, gi)) return groups.slice();
    const cur = groups[gi].items ?? [];
    if (ii < 0 || ii >= cur.length) return groups.slice();
    return replaceAt(groups, gi, { ...groups[gi], items: cur.filter((_, k) => k !== ii) });
  },
  /** THAY THẾ trọn mục — đổi loại hành động thì field cũ (note/url…) phải biến mất. */
  updateItem(groups: NavGroupCfg[], gi: number, ii: number, item: NavItemCfg): NavGroupCfg[] {
    if (!hasGroup(groups, gi)) return groups.slice();
    const cur = groups[gi].items ?? [];
    if (ii < 0 || ii >= cur.length) return groups.slice();
    return replaceAt(groups, gi, { ...groups[gi], items: replaceAt(cur, ii, item) });
  },
  moveItem(groups: NavGroupCfg[], gi: number, ii: number, delta: number): NavGroupCfg[] {
    if (!hasGroup(groups, gi)) return groups.slice();
    return replaceAt(groups, gi, { ...groups[gi], items: move(groups[gi].items ?? [], ii, delta) });
  },
};

/**
 * Loại hành động của một mục, suy theo field CÓ MẶT (không theo giá trị rỗng/không).
 *
 * Quan trọng cho trình sửa: vừa chọn "Mở note" mà chưa kịp nhập gì thì `note` là chuỗi rỗng —
 * nếu suy theo giá trị thì loại nhảy về "Chỉ hiển thị" ngay khi vẽ lại (Nguyên gặp 2026-07-23).
 * Ưu tiên giống navItemAction: dashboard > note > command > url.
 */
export function itemKind(item: NavItemCfg | null | undefined): NavRowKind {
  if (!item || typeof item !== "object") return "none";
  if ("dashboard" in item) return "dashboard";
  if ("note" in item) return "note";
  if ("command" in item) return "command";
  if ("url" in item) return "url";
  return "none";
}

/** % đã qua của Năm / Quý / Tuần (tuần bắt đầu thứ Hai), 0–100. */
export function periodProgress(d: Date): [number, number, number] {
  const frac = (a: Date, b: Date) => Math.round(((d.getTime() - a.getTime()) / (b.getTime() - a.getTime())) * 100);
  const y = d.getFullYear();
  const q = Math.floor(d.getMonth() / 3) * 3;
  const mon = new Date(y, d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return [
    frac(new Date(y, 0, 1), new Date(y + 1, 0, 1)),
    frac(new Date(y, q, 1), new Date(y, q + 3, 1)),
    frac(mon, new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 7)),
  ];
}
