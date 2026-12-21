// Tuỳ chọn cấp plugin đọc lúc chạy (giống net-gate): main.ts nạp khi load và khi Settings đổi, widget đọc thẳng.
// Không import "obsidian" ngoài type để test được trong Node.
import type { App } from "obsidian";

export type OpenNotesIn = "same" | "tab" | "split";

export interface RuntimePrefs {
  narrowPx: number;
  mediumPx: number;
  openNotesIn: OpenNotesIn;
  liveRefresh: boolean;
  pauseAnimHidden: boolean;
}

export const PREF_DEFAULTS: RuntimePrefs = { narrowPx: 600, mediumPx: 1200, openNotesIn: "same", liveRefresh: true, pauseAnimHidden: true };

let prefs: RuntimePrefs = { ...PREF_DEFAULTS };

const OPEN_MODES: OpenNotesIn[] = ["same", "tab", "split"];

/** Chuẩn hoá giá trị từ data.json (có thể thiếu/sai kiểu); ngưỡng vừa luôn lớn hơn ngưỡng hẹp ít nhất 100px. */
export function normalizePrefs(raw: Partial<Record<keyof RuntimePrefs, unknown>> | undefined): RuntimePrefs {
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
  const narrowPx = num(raw?.narrowPx, 300, 1000, PREF_DEFAULTS.narrowPx);
  const mediumPx = Math.max(narrowPx + 100, num(raw?.mediumPx, 600, 2400, PREF_DEFAULTS.mediumPx));
  const openNotesIn = OPEN_MODES.includes(raw?.openNotesIn as OpenNotesIn) ? (raw!.openNotesIn as OpenNotesIn) : PREF_DEFAULTS.openNotesIn;
  return {
    narrowPx,
    mediumPx,
    openNotesIn,
    liveRefresh: raw?.liveRefresh !== false,
    pauseAnimHidden: raw?.pauseAnimHidden !== false,
  };
}

export function setPrefs(raw: Partial<Record<keyof RuntimePrefs, unknown>> | undefined): void {
  prefs = normalizePrefs(raw);
}

export function getPrefs(): RuntimePrefs {
  return prefs;
}

/** Mở note theo tuỳ chọn "Mở note từ widget": tab hiện tại, tab mới hoặc chia đôi. */
export function openNote(app: App, path: string | undefined): void {
  if (!path) return;
  const m = prefs.openNotesIn;
  void app.workspace.openLinkText(path, "", m === "same" ? false : m);
}

/** Bỏ qua một nhịp hoạt ảnh/đồng hồ khi bật "Dừng hoạt ảnh khi tab ẩn" mà cửa sổ hoặc tab đang khuất. */
export function animPaused(el?: HTMLElement | null): boolean {
  if (!prefs.pauseAnimHidden) return false;
  if (typeof activeDocument !== "undefined" && activeDocument.hidden) return true;
  return !!el && (!el.isConnected || el.offsetParent === null);
}
