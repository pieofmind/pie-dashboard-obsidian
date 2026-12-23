import { App, Notice, TFile, TFolder, normalizePath } from "obsidian";
import type { DashboardStore } from "./store";
import type { WidgetRegistry } from "./registry";
import type { CollectionService } from "./data/collection-service";
import type { CollectionItem, DataSourceDef } from "./data/source-types";
import type { DashboardDef, WidgetInstance } from "./types";
import { hasBinding } from "./registry";
import { checkDashboard, renderCheckReport, type DashboardResult, type WidgetProbe } from "./data/dashboard-check";
import { toLocalYmd } from "./data/local-date";
import { dataTier } from "./data/large-data";
import { vt } from "./i18n";

/* Phần chạm vault của bước "plugin tự kiểm dashboard" (đợt 1). Logic thuần ở data/dashboard-check.ts.
   Agent dựng dashboard bằng cách ghi file nhưng không nhìn thấy kết quả — note này là mắt của nó. */

export const CHECK_NOTE_NAME = "Kiểm dashboard.md"; // i18n-ignore: tên file trong vault, đổi theo ngôn ngữ là lạc note cũ
/** Chờ sau thay đổi cuối rồi mới kiểm — tránh kiểm lại hàng chục lần khi agent ghi nhiều file. */
const DEBOUNCE_MS = 2500;

export class DashboardChecker {
  private timer: number | null = null;
  private running = false;
  /** Báo cáo đã ghi gần nhất, dựng với giờ trống: so được ở mọi ngôn ngữ mà không dò chữ "Lúc"/"At". */
  private lastBody = "";
  /** Kết quả lần kiểm trước, theo id dashboard — để lần sau chỉ kiểm lại cái vừa đổi. */
  private last = new Map<string, DashboardResult>();
  private pending: Set<string> | null = new Set();

  constructor(
    private app: App,
    private store: DashboardStore,
    private registry: WidgetRegistry,
    private data: CollectionService
  ) {}

  /**
   * Hẹn một lần kiểm (gộp nhiều lần gọi liên tiếp).
   * `only` = chỉ đọc lại dữ liệu của những dashboard này, các dashboard khác giữ kết quả lần trước.
   * Không truyền = kiểm lại tất cả.
   */
  schedule(delay = DEBOUNCE_MS, only?: string[]): void {
    if (!only) this.pending = null;
    else if (this.pending) for (const id of only) this.pending.add(id);
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.timer = null;
      void this.run().catch((err) => console.error(vt("[PieDashboard] kiểm dashboard lỗi"), err));
    }, delay);
  }

  dispose(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
  }

  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const only = this.pending;
    this.pending = new Set();
    try {
      const results: DashboardResult[] = [];
      for (const d of this.store.getAll()) {
        const cached = only && !only.has(d.id) ? this.last.get(d.id) : undefined;
        const r = cached ?? (await this.checkOne(d));
        this.last.set(d.id, r);
        results.push(r);
      }
      await this.write(renderCheckReport(results, stamp()), renderCheckReport(results, ""));
    } finally {
      this.running = false;
    }
  }

  private async checkOne(d: DashboardDef): Promise<DashboardResult> {
    const knownTypes = this.registry.list().map((def) => def.type);
    const knownCollectionIds = this.store.getCollections().map((c) => c.id);
    const knownViewIds = this.store.getViews().map((v) => v.id);
    let dataChecked = true;
    const widgets: WidgetProbe[] = [];
    for (const w of d.widgets ?? []) {
      const probe: WidgetProbe = {
        id: w.id,
        type: w.type,
        props: this.configProps(w),
        collectionId: typeof w.config?.collectionId === "string" ? w.config.collectionId : undefined,
        viewId: typeof w.config?.viewId === "string" ? w.config.viewId : undefined,
      };
      const source = this.sourceOf(w, knownCollectionIds);
      // #80 — Entity dùng bảng tổng hợp: không tải bảng thô chỉ để kiểm (đó chính là việc bảng tổng hợp tránh).
      // #81 — từ 20k dòng cũng vậy (nguồn đếm rẻ được thì biết trước khi tải).
      if (source && (this.data.usesRollup(source) || dataTier(await this.data.rowCount(source), source.limit) !== "raw")) dataChecked = false;
      else if (source) {
        try {
          const items = await this.data.load(source, undefined, { view: "list" });
          probe.data = { ok: true, count: items.length, propsSeen: propsOf(items) };
        } catch (err) {
          probe.data = { ok: false, error: (err as Error).message };
        }
      } else if (knownTypes.includes(w.type) && isBound(w)) {
        // Có gắn nguồn nhưng không dựng được source (Entity thiếu) → đã có lỗi riêng, đừng nói "đã kiểm dữ liệu".
        dataChecked = false;
      }
      widgets.push(probe);
    }
    return { name: d.name, dataChecked, problems: checkDashboard({ widgets, knownTypes, knownCollectionIds, knownViewIds }) };
  }

  /** Property widget đang trỏ tới — đọc từ chính field kiểu property-suggest của Kiểu widget đó. */
  private configProps(w: WidgetInstance): string[] {
    const def = this.registry.get(w.type);
    const out: string[] = [];
    for (const f of def?.fields ?? []) {
      if (f.type !== "property-suggest" && f.type !== "property-multi-suggest") continue;
      // Field đang bị ẩn (dependsOn không khớp) thì giá trị cũ còn sót không có tác dụng → đừng báo oan.
      if (f.dependsOn && !f.dependsOn.values.includes(`${(w.config?.[f.dependsOn.key] ?? "") as string}`)) continue;
      const raw = w.config?.[f.key];
      if (typeof raw !== "string") continue;
      for (const part of raw.split(",")) out.push(part.trim());
    }
    return out.filter(Boolean);
  }

  private sourceOf(w: WidgetInstance, knownCollectionIds: string[]): DataSourceDef | null {
    const c = (w.config ?? {});
    if (!isBound(w)) return null;
    if (!knownCollectionIds.includes(c.collectionId as string)) return null; // Entity thiếu → lỗi riêng, không tải
    return this.store.getCollection(c.collectionId as string)?.source ?? null;
  }

  private async write(text: string, body: string): Promise<void> {
    if (body === this.lastBody) return; // chỉ khác giờ → khỏi ghi
    const folder = (this.store.getSettings().dashboardFolder || "").replace(/^\/+|\/+$/g, "");
    const path = normalizePath(`${folder ? folder + "/" : ""}${CHECK_NOTE_NAME}`);
    try {
      if (folder && !(this.app.vault.getAbstractFileByPath(folder) instanceof TFolder)) return; // chưa có thư mục dashboard thì thôi
      const hit = this.app.vault.getAbstractFileByPath(path);
      if (hit instanceof TFile) await this.app.vault.modify(hit, text);
      else if (!hit) await this.app.vault.create(path, text);
      else return;
      this.lastBody = body;
    } catch (err) {
      console.error(vt("[PieDashboard] không ghi được note kiểm dashboard"), err);
      new Notice(vt("Pie Dashboard: không ghi được note kiểm dashboard — xem Console."));
    }
  }
}

function isBound(w: WidgetInstance): boolean {
  return hasBinding(w.config);
}

function propsOf(items: CollectionItem[]): string[] {
  const seen = new Set<string>();
  for (const it of items) for (const k of Object.keys(it.properties ?? {})) seen.add(k);
  return [...seen];
}

function stamp(): string {
  const d = new Date();
  return `${toLocalYmd(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
