// #78 — Dòng "Dữ liệu cập nhật lúc …" MỘT lần ở đầu dashboard (prototype màn 21, "Ở đầu dashboard (đã chốt)"). Ba tình huống:
// vừa mở (đang làm mới ngầm) / đã làm mới / mất mạng (đang dùng số đã lưu). Dashboard không có Entity remote thì không có dòng.
import { setIcon } from "obsidian";
import type { CollectionService, RemoteStatus } from "./data/collection-service";
import { dashboardEntityIds } from "./data/dashboard-entities";
import type { DataSourceDef } from "./data/source-types";
import type { DashboardDef, SavedViewDef } from "./types";
import type { RelationDef } from "./data/relations";
import { vt } from "./i18n";

export type FreshLineState = { kind: "open" | "fresh" | "off"; at: number } | null;

/** Gộp trạng thái các nguồn remote của dashboard: giờ = lần tải CŨ nhất; ngoại tuyến > đang làm mới > đã làm mới. */
export function freshLineState(statuses: RemoteStatus[]): FreshLineState {
  const times = statuses.map((s) => s.fetchedAt).filter((t): t is number => typeof t === "number");
  if (!times.length) return null;
  const at = Math.min(...times);
  const kind = statuses.some((s) => s.offline && s.fetchedAt !== null) ? "off" : statuses.some((s) => s.refreshing) ? "open" : "fresh";
  return { kind, at };
}

const pad = (n: number): string => String(n).padStart(2, "0");

/** "HH:MM" nếu cùng ngày với `now`, khác ngày thì kèm "DD/MM" — số lưu từ hôm qua không bị đọc nhầm là hôm nay. */
export function clockText(t: number, now: number = Date.now()): string {
  const d = new Date(t);
  const n = new Date(now);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  return sameDay ? hm : `${hm} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

type DataLike = Pick<CollectionService, "remoteStatus" | "onRemoteStatus" | "refreshRemote" | "isRemoteSource">;

/** Source của các Entity remote thuộc dashboard (không trùng). */
export function dashboardRemoteSources(
  dashboard: Pick<DashboardDef, "widgets" | "entityIds">,
  store: { getRelations(): RelationDef[]; getViews(): readonly SavedViewDef[]; getCollections(): { id: string; source: DataSourceDef }[] },
  data: Pick<DataLike, "isRemoteSource">
): DataSourceDef[] {
  const ids = dashboardEntityIds(dashboard, store.getRelations(), store.getViews());
  const seen = new Set<string>();
  return store
    .getCollections()
    .filter((c) => ids.has(c.id) && data.isRemoteSource(c.source))
    .map((c) => c.source)
    .filter((s) => {
      const k = JSON.stringify(s);
      return seen.has(k) ? false : (seen.add(k), true);
    });
}

function renderLine(host: HTMLElement, state: FreshLineState, onRefresh: () => void): void {
  host.empty();
  if (!state) return;
  const off = state.kind === "off";
  const line = host.createDiv({ cls: off ? "pd-widget-body pd-fresh-line is-off" : "pd-widget-body pd-fresh-line" });
  setIcon(line.createSpan({ cls: "pd-fresh-icon" }), off ? "wifi-off" : "clock");
  const text = line.createSpan({ cls: "pd-fresh-text" });
  const at = clockText(state.at);
  if (off) {
    text.createEl("b", { cls: "pd-fresh-off-b", text: vt("Ngoại tuyến.") });
    text.createSpan({ text: vt(" Đang dùng số đã lưu lúc {at}.", { at }) });
  } else if (state.kind === "open") {
    text.createSpan({ text: vt("Dữ liệu cập nhật lúc {at} · ", { at }) });
    setIcon(text.createSpan({ cls: "pd-fresh-spin" }), "refresh-cw");
    text.createSpan({ text: vt("đang làm mới ngầm…") });
  } else {
    text.createSpan({ text: vt("Dữ liệu cập nhật lúc {at}", { at }) });
  }
  const btn = line.createEl("button", { cls: "pd-fresh-btn mod-muted", text: off ? vt("Thử lại") : vt("Làm mới ngay") });
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    onRefresh();
  });
}

/** Vẽ dòng vào `host` và vẽ lại mỗi khi trạng thái nguồn remote đổi. Trả hàm huỷ (gọi khi dựng lại view). */
export function mountFreshLine(host: HTMLElement, data: DataLike, sources: DataSourceDef[]): () => void {
  const draw = () =>
    renderLine(
      host,
      freshLineState(sources.map((s) => data.remoteStatus(s)).filter((s): s is RemoteStatus => !!s)),
      () => data.refreshRemote()
    );
  draw();
  return sources.length ? data.onRemoteStatus(draw) : () => {};
}
