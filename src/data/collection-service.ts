import { App, EventRef } from "obsidian";
import { getPrefs } from "../prefs";
import { AdapterRegistry } from "./adapter";
import { nativeAdapters } from "./native";
import { basesAdapter } from "./bases";
import { csvAdapter } from "./csv";
import { mdtableAdapter } from "./mdtable";
import { jsonFileAdapter } from "./jsonfile";
import { vaultFileAdapter } from "./vaultfile";
import { dataviewAdapter } from "./dataview";
import { CONNECTION_TYPES, ConnResolver, ConnPersist } from "./connection-types";
import { normalize } from "./normalize";
import { applyQuery } from "./query";
import { CollectionItem, CollectionQuery, CollectionViewConfig, DataSourceDef, DataSourceKind, RawRecord } from "./source-types";
import type { PartialEntitySchema } from "./entity-schema";
import { Connection } from "../types";
import { AdapterUnavailableError, EntityTooLargeError, RemoteFetchError, RollupBuildingError, RollupUnsupportedError, UnresolvedPlaceholderError, type RollupProgress } from "./errors";
import { dataTier, type DataTier } from "./large-data";
import { cacheKeyHash, type CachedScan, type RemoteDiskCache } from "./remote-cache";
import { sourcePlaceholders } from "./source-placeholder";
import { NetBlockedError } from "./net-gate";
import type { SyncEntry } from "./connection-health";
import { truncationOf, type RowTruncation } from "./row-truncation";
import { usedColumns, type ColumnRefs } from "./used-columns";
import { dayBefore, daysBefore, dayStr, maxDay, rollupWeight, RollupBuilder, ROLLUP_FULL_EVERY_MS, ROLLUP_REFRESH_DAYS, TITLE_KEY, type RollupPlan } from "./rollup";
import { ApiJsonError } from "./apijson";

interface Watchable {
  registerEvent(ref: EventRef): void;
}

/** Store connection (AD-9) mà service đọc lười để resolve endpoint + secret. */
type ConnStore = { connections?: Connection[]; secrets?: Record<string, string> };

/** Kind đọc dữ liệu ngoài vault (AD-7): cache theo TTL, miễn vault-event invalidation. Suy từ ConnectionType đã đăng ký. */
const REMOTE_KINDS: ReadonlySet<DataSourceKind> = new Set<DataSourceKind>(
  CONNECTION_TYPES.filter((ct) => !!ct.makeAdapter).map((ct) => ct.type as DataSourceKind)
);
const isRemoteKind = (kind: DataSourceKind): boolean => REMOTE_KINDS.has(kind);
/** TTL mặc định remote (giây) khi connection.config không đặt ttlSec. */
const DEFAULT_REMOTE_TTL_SEC = 300;

/** Entry tầng 1 — giàu hơn Promise để hỗ trợ TTL + phân biệt remote/non-remote. */
interface ScanEntry {
  p: Promise<RawRecord[]>;
  time: number;
  kind: DataSourceKind;
}

/** #80 — bảng tổng hợp đang dựng: tiến độ + người nghe (thẻ "Đang chuẩn bị dữ liệu…"). */
interface RollupBuild {
  progress: RollupProgress;
  subs: Set<() => void>;
}

/** #80 — cỡ bảng tổng hợp đã dựng (ghi chú "Tính từ bảng tổng hợp (N dòng thô, M dòng gộp)"). */
export interface RollupInfo {
  rawRows: number;
  rollupRows: number;
}

/** #80 — kế hoạch gộp của nguồn trên một Dashboard (view.ts suy từ widget); `published` = cột nguồn công bố. */
export type RollupPlanFor = (source: DataSourceDef, published: PartialEntitySchema | null) => RollupPlan | undefined;

/** #80 — adapter không trao từng trang: gộp phần trả về theo khúc cỡ này, nhường luồng giữa hai khúc. */
const ROLLUP_CHUNK = 1000;

import { REMOTE_FETCH_TIMEOUT_MS } from "./remote-http";
export { REMOTE_FETCH_TIMEOUT_MS };

/**
 * Chạy `start(poke)` với thời hạn KHÔNG CÓ TIẾN TRIỂN: mỗi lần `poke()` (một trang về) đếm lại từ đầu; im lặng quá `ms`
 * thì ném. Kết quả về muộn bị bỏ (không ai nghe nữa). Gốc (đo 24/11): thời hạn tổng 30 s cắt mọi lần nạp đầu của
 * bảng 85,147 dòng (tải 8–170 s) dù server vẫn trả từng trang đều đặn.
 */
function withIdleTimeout<T>(start: (poke: () => void) => Promise<T>, ms: number): Promise<T> {
  let timer: number | undefined;
  let stall: (e: Error) => void = () => undefined;
  const idle = new Promise<never>((_, reject) => (stall = reject));
  const poke = (): void => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => stall(new Error(`Nguồn không trả lời sau ${Math.round(ms / 1000)} giây`)), ms);
  };
  poke();
  return Promise.race([start(poke), idle]).finally(() => window.clearTimeout(timer));
}

/** #78 — trạng thái một nguồn remote cho dòng "Dữ liệu cập nhật lúc …": giờ của số đang dùng, đang làm mới ngầm, ngoại tuyến. */
export interface RemoteStatus {
  fetchedAt: number | null;
  refreshing: boolean;
  offline: boolean;
}

/** Hostname của kết nối (giá trị URL đầu tiên trong config) để báo lỗi — không lấy đường dẫn, query hay token. */
function connectionHost(config: Record<string, unknown> | undefined): string {
  for (const v of Object.values(config ?? {})) {
    if (typeof v !== "string" || !/^https?:\/\//i.test(v)) continue;
    try {
      return new URL(v).hostname;
    } catch {
      /* URL hỏng: thử giá trị kế */
    }
  }
  return "Nguồn";
}

/** #79 — nguồn như Entity lưu (bỏ khoảng ngày service gắn lúc tải): trạng thái "Cập nhật lúc" và xoá số đã lưu theo nó. */
function storedSource(source: DataSourceDef): DataSourceDef {
  if (source.kind !== "apijson" || !source.range) return source;
  const { range: _range, ...rest } = source;
  return rest;
}
const statusKeyOf = (source: DataSourceDef): string => stableStringify(storedSource(source));

/** Khoá đệm → khoá nguồn gốc: bỏ danh sách cột (#77, `{"fields":[…],"source":…}`) và khoảng ngày (#79). */
function baseKeyOf(key: string): string | undefined {
  try {
    const o = JSON.parse(key) as { fields?: unknown; rollup?: unknown; source?: DataSourceDef };
    return statusKeyOf((Array.isArray(o.fields) || o.rollup) && o.source !== undefined ? o.source : (o as DataSourceDef));
  } catch {
    return undefined;
  }
}

/** Canonical key không phụ thuộc thứ tự property (AD-4) — sort key đệ quy trước khi stringify. */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(obj)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k]))
      .join(",") +
    "}"
  );
}

/**
 * Orchestrator read-only: source → adapter.query → normalize → applyQuery → CollectionItem[].
 * Cache 2 tầng (AD-4): tầng adapter-scan (theo `source`, raw records TRƯỚC applyQuery) tách khỏi
 * tầng applyQuery (theo query+view). Đổi global filter chỉ chạy lại tầng 2, KHÔNG quét lại vault.
 * Tự invalidate tầng 1 khi vault đổi (debounce) → báo subscriber refresh.
 */
export class CollectionService {
  private adapters = new AdapterRegistry();
  /** Tầng 1 — adapter-scan theo canonical key của `source`: raw records trước normalize/applyQuery. */
  private scanCache = new Map<string, ScanEntry>();
  /** S17.3 — cache `adapter.describeResource()` theo canonical key của `source`, TTL AD-7 (dùng chung `remoteTtlMs`). */
  private schemaCache = new Map<string, { p: Promise<PartialEntitySchema | null>; time: number }>();
  private subs = new Set<() => void>();
  /** Báo mỗi lần tải một nguồn của kết nối remote (thành công/lỗi) để thẻ kết nối vẽ trạng thái + biểu đồ từ dữ liệu thật. */
  onSync?: (connectionId: string, entry: SyncEntry) => void;
  private timer: number | null = null;
  /** #78 — số đã lưu trên đĩa cho nguồn remote (main.ts gắn). Không gắn (wizard/test) → chỉ cache bộ nhớ như cũ. */
  diskCache?: RemoteDiskCache;
  private status = new Map<string, RemoteStatus>();
  private statusSubs = new Set<() => void>();
  /** Lần tải remote đang chạy theo khoá — nhiều widget cùng nguồn không tải chồng. */
  private inflight = new Map<string, Promise<RawRecord[]>>();
  /** Hết giờ chờ mạng (ms) — test đặt nhỏ. */
  fetchTimeoutMs = REMOTE_FETCH_TIMEOUT_MS;

  constructor(
    private app: App,
    private getConnStore?: () => ConnStore,
    /** CN7.0 — GHI lại secret sau refresh token (chỉ connector OAuth dùng). main.ts nối vào store. */
    private persistSecret?: ConnPersist
  ) {
    nativeAdapters.forEach((a) => this.adapters.register(a));
    this.adapters.register(basesAdapter);
    this.adapters.register(csvAdapter);
    this.adapters.register(mdtableAdapter);
    this.adapters.register(jsonFileAdapter);
    this.adapters.register(vaultFileAdapter);
    this.adapters.register(dataviewAdapter);
    // Đăng ký generic mọi ConnectionType (AD-9): adapter đọc config+secret qua resolver theo connectionId.
    // `persist` (CN7.0) chỉ connector OAuth dùng để ghi token mới; connector cũ bỏ qua tham số 2.
    CONNECTION_TYPES.forEach((ct) => ct.makeAdapter && this.adapters.register(ct.makeAdapter(this.resolver, this.persist)));
  }

  /** Resolve config + secret của một connection theo id (AD-9 secret indirection). */
  private resolver: ConnResolver = (connectionId) => {
    const store = this.getConnStore?.();
    const conn = store?.connections?.find((c) => c.id === connectionId);
    if (!conn) return undefined;
    const secret = conn.secretRef ? store?.secrets?.[conn.secretRef] : undefined;
    return { config: conn.config ?? {}, secret };
  };

  /**
   * CN7.0 — GHI secret của connection (đường ngược resolver): connector OAuth gọi sau khi refresh
   * để lưu bó token mới. Uỷ quyền cho callback `persistSecret` do main.ts nối vào store (service này
   * KHÔNG giữ store để ghi). Không có callback (wizard/test tạo service trần) → no-op an toàn.
   */
  private persist: ConnPersist = async (connectionId, secret) => {
    await this.persistSecret?.(connectionId, secret);
  };

  /** Đăng ký lắng nghe vault (plugin sở hữu → auto-dispose khi unload). */
  startWatching(plugin: Watchable): void {
    // Tắt "Tự cập nhật khi note đổi" → không vẽ lại theo vault; mở lại dashboard thì đọc dữ liệu mới.
    const onChange = () => {
      if (getPrefs().liveRefresh) this.invalidateSoon();
    };
    plugin.registerEvent(this.app.metadataCache.on("changed", onChange));
    plugin.registerEvent(this.app.metadataCache.on("resolved", onChange));
    plugin.registerEvent(this.app.vault.on("create", onChange));
    plugin.registerEvent(this.app.vault.on("delete", onChange));
    plugin.registerEvent(this.app.vault.on("rename", onChange));
    // AC8 (CN1) — file .csv (non-md) không đi qua metadataCache, chỉ "modify" mới bắt được đổi nội
    // dung; thiếu dòng này thì sửa .csv trong vault không refresh dashboard.
    plugin.registerEvent(this.app.vault.on("modify", onChange));
  }

  /**
   * Gộp burst thay đổi ~400ms rồi xoá tầng 1 (adapter-scan) + báo subscriber.
   * Vault đổi KHÔNG liên quan nguồn remote (AD-7) → chỉ xoá key non-remote, giữ cache remote.
   */
  private invalidateSoon(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.timer = null;
      for (const [key, entry] of this.scanCache) {
        if (!isRemoteKind(entry.kind)) this.scanCache.delete(key);
      }
      Array.from(this.subs).forEach((cb) => cb());
    }, 400);
  }

  /** Danh sách connection đã đăng ký (AD-9) — dùng cho wizard/settings chọn kết nối remote. */
  getConnections(): Connection[] {
    return this.getConnStore?.()?.connections ?? [];
  }

  /** config + secret của 1 connection — wizard cần để gọi `ConnectionType.listResources`. */
  resolveConnection(connectionId: string): { config: Record<string, unknown>; secret?: string } | undefined {
    return this.resolver(connectionId);
  }

  /** Refresh tay nguồn remote (AD-7): xoá mọi cache remote (raw records + schema) + báo subscriber. */
  refreshRemote(): void {
    for (const [key, entry] of this.scanCache) {
      if (isRemoteKind(entry.kind)) this.scanCache.delete(key);
    }
    this.schemaCache.clear();
    this.rollupFail.clear();
    this.counts.clear(); // #81 — Làm mới ngay = đếm lại số dòng (nguồn có thể đã to / nhỏ đi)
    this.rollupClock.countsAfter = Date.now();
    this.rollupClock.fullAfter = Date.now(); // #80 — Làm mới ngay = dựng lại toàn bộ bảng tổng hợp, không chỉ phần mới
    Array.from(this.subs).forEach((cb) => cb());
  }

  /**
   * S17.3 (AD-12 R3) — đọc schema kho công bố qua `adapter.describeResource()` (nhánh `published`
   * của `mergeEntitySchema()`, caller tự truyền vào — service này KHÔNG tự gọi `mergeEntitySchema`).
   * Adapter không cài `describeResource` → `null` ngay, KHÔNG ném (AC7, tương thích ngược). Cache
   * TTL AD-7 (dùng chung `remoteTtlMs` với tầng scan); refresh tay qua `refreshRemote()`. Lỗi từ
   * adapter KHÔNG bị cache (cho retry) và được ném nguyên vẹn ra ngoài — "gọi được nhưng server từ
   * chối" khác "không đọc được schema" (null), UI cần phân biệt hai trạng thái này.
   */
  describeResource(source: DataSourceDef): Promise<PartialEntitySchema | null> {
    const adapter = this.adapters.resolve(this.app, source.kind);
    if (!adapter?.describeResource) return Promise.resolve(null);
    const key = stableStringify(source);
    const cached = this.schemaCache.get(key);
    if (cached && Date.now() - cached.time <= this.remoteTtlMs(source)) {
      return cached.p;
    }
    const p = adapter.describeResource(this.app, source).catch((e) => {
      this.schemaCache.delete(key); // lỗi thì đừng cache → cho retry
      throw e;
    });
    this.schemaCache.set(key, { p, time: Date.now() });
    return p;
  }

  /** Widget đăng ký refresh khi vault đổi. Trả hàm huỷ đăng ký. */
  subscribe(cb: () => void): () => void {
    this.subs.add(cb);
    return () => {
      this.subs.delete(cb);
    };
  }

  /** #78 — trạng thái nguồn remote (undefined: không phải remote hoặc chưa nạp lần nào). */
  remoteStatus(source: DataSourceDef): RemoteStatus | undefined {
    return this.status.get(stableStringify(source));
  }

  isRemoteSource(source: DataSourceDef): boolean {
    return isRemoteKind(source.kind);
  }

  /** Báo khi trạng thái nguồn remote đổi (dòng đầu dashboard vẽ lại). Trả hàm huỷ. */
  onRemoteStatus(cb: () => void): () => void {
    this.statusSubs.add(cb);
    return () => {
      this.statusSubs.delete(cb);
    };
  }

  /** #78 — Entity bị xoá: bỏ số đã lưu (bộ nhớ + đĩa) của nguồn nó. Hoàn tác thì lần nạp sau tải lại. */
  async forgetSource(source: DataSourceDef): Promise<void> {
    const key = stableStringify(source);
    // #77 — bản đã thu hẹp cột có khoá {fields, source}: xoá cả các bản đó.
    for (const k of [...this.scanCache.keys()]) if (k === key || baseKeyOf(k) === key) this.scanCache.delete(k);
    this.status.delete(key);
    this.counts.delete(key);
    Array.from(this.statusSubs).forEach((cb) => cb());
    const src = cacheKeyHash(key);
    await this.diskCache?.purge((ref) => ref.src === src).catch((e) => console.error("[PieDashboard] xoá số đã lưu lỗi", e));
  }

  /** #78 — kết nối bị xoá: bỏ số đã lưu (bộ nhớ + đĩa) của mọi nguồn dùng kết nối đó. */
  async forgetConnection(connectionId: string): Promise<void> {
    const usesConn = (key: string): boolean => {
      try {
        const o = JSON.parse(key) as { connectionId?: unknown; source?: { connectionId?: unknown }; fields?: unknown; rollup?: unknown };
        return ((o.fields || o.rollup) && o.source ? o.source.connectionId : o.connectionId) === connectionId;
      } catch {
        return false;
      }
    };
    for (const key of [...this.scanCache.keys()]) if (usesConn(key)) this.scanCache.delete(key);
    for (const key of [...this.status.keys()]) if (usesConn(key)) this.status.delete(key);
    for (const key of [...this.counts.keys()]) if (usesConn(key)) this.counts.delete(key);
    Array.from(this.statusSubs).forEach((cb) => cb());
    await this.diskCache?.purge((ref) => ref.conn === connectionId).catch((e) => console.error("[PieDashboard] xoá số đã lưu lỗi", e));
  }

  private setStatus(key: string, patch: Partial<RemoteStatus>): void {
    const prev = this.status.get(key) ?? { fetchedAt: null, refreshing: false, offline: false };
    this.status.set(key, { ...prev, ...patch });
    Array.from(this.statusSubs).forEach((cb) => cb());
  }

  /**
   * #77 — bản service cho widget của MỘT Dashboard: `refsFor` cho biết Dashboard dùng cột nào của nguồn, để adapter
   * remote chỉ tải các cột đó. Service trần (Quản lý dữ liệu, wizard, hộp cấu hình) không có `refsFor` → lấy hết cột.
   * Bản này kế thừa prototype nên dùng chung cache, adapter, subscriber với service gốc.
   */
  forDashboard(
    refsFor: (source: DataSourceDef) => ColumnRefs | undefined,
    /** #79 — khoảng ngày bộ lọc của Dashboard ("YYYY-MM-DD"); nguồn API JSON bật Tham số ngày gửi nó lên API. */
    dateRange?: () => { from: string; to: string } | undefined,
    /** #80 — kế hoạch bảng tổng hợp của nguồn (chỉ dùng khi công tắc của nguồn bật). */
    planFor?: RollupPlanFor,
    /** #81 — tên Entity của nguồn cho khối "Entity quá lớn để tải về". */
    entityName?: (source: DataSourceDef) => string | undefined
  ): CollectionService {
    return Object.assign(Object.create(this) as CollectionService, { refsFor, dateRange, planFor, entityName });
  }
  private refsFor?: (source: DataSourceDef) => ColumnRefs | undefined;
  private dateRange?: () => { from: string; to: string } | undefined;
  private planFor?: RollupPlanFor;
  private entityName?: (source: DataSourceDef) => string | undefined;

  /** #79 — API JSON bật Tham số ngày: gắn khoảng ngày Dashboard vào nguồn → khoá đệm (bộ nhớ + đĩa) mỗi khoảng một bản. */
  private withDateRange(source: DataSourceDef): DataSourceDef {
    if (source.kind !== "apijson" || !source.dateParams) return source;
    const range = this.dateRange?.();
    return range ? { ...source, range } : source;
  }

  /**
   * #80 — `rollup: true` = người gọi gộp bằng aggregate() chung (biểu đồ/KPI, lọc chéo, ô lọc) nên đọc được dòng của bảng
   * tổng hợp. Không có cờ mà Entity đang dùng bảng tổng hợp → RollupUnsupportedError("rows"): widget xem từng dòng báo rõ.
   */
  async load(
    source: DataSourceDef,
    query: CollectionQuery | undefined,
    view: CollectionViewConfig,
    opts?: { rollup?: boolean }
  ): Promise<CollectionItem[]> {
    if ((await this.tierOf(source)) === "block") throw this.tooLarge(source);
    const plan = await this.rollupPlanOf(source);
    if (plan) {
      if (!opts?.rollup) throw new RollupUnsupportedError("rows");
      return applyQuery(normalize(await this.scanRollup(source, plan), view, source.kind), query);
    }
    // Tầng 2: normalize + applyQuery TRÊN kết quả tầng 1 (tính lại — in-memory nhanh, đủ theo AD-4).
    const raw = await this.rawScan(source);
    if (!raw) return this.load(source, query, view, opts); // #81 — lần nạp đầu cho biết mức khác: đi lại theo mức mới
    return applyQuery(normalize(raw, view, source.kind), query);
  }

  /** #77 — nguồn trả ít dòng hơn tổng của nó (Entity đặt giới hạn hoặc nguồn không trả hết); dùng chung cache với load(). */
  async truncation(source: DataSourceDef): Promise<RowTruncation | undefined> {
    if ((await this.tierOf(source)) === "block") return undefined; // #81 — không kéo dòng thô
    if (await this.rollupPlanOf(source)) return undefined; // bảng tổng hợp gộp đủ dòng, không tải bảng thô ở đây
    const raw = await this.rawScan(source);
    return raw ? truncationOf(raw) : this.truncation(source);
  }

  /* ============ #81 — mức dữ liệu theo số dòng (thô < 20k ≤ bảng tổng hợp ≤ 100k < chặn) ============ */

  /** Số dòng thô đã biết theo nguồn gốc (statusKeyOf). `cheap` = adapter đếm rẻ → đếm lại khi hết TTL. Dùng chung mọi bản. */
  private counts = new Map<string, { n: number; time: number; cheap: boolean }>();
  private countReqs = new Map<string, Promise<number | undefined>>();
  /** Nguồn đang bật bảng tổng hợp DO MỨC (không phải người dùng bật tay) — mức đổi về thô thì tắt lại. */
  private rollupAuto = new Set<string>();

  /**
   * #81 — số dòng thô của nguồn: adapter đếm rẻ (cache theo TTL của nguồn) hoặc số biết sau lần nạp / dựng bảng tổng hợp
   * (giữ tới lần sau, nhớ cả trên đĩa). undefined = chưa biết.
   */
  rowCount(source: DataSourceDef): Promise<number | undefined> {
    const key = statusKeyOf(source);
    const running = this.countReqs.get(key);
    if (running) return running;
    const p = this.countNow(source, key).finally(() => this.countReqs.delete(key));
    this.countReqs.set(key, p);
    return p;
  }

  private async countNow(source: DataSourceDef, key: string): Promise<number | undefined> {
    let known = this.counts.get(key);
    if (!known) {
      const disk = await this.readDisk(this.countKey(key));
      const n = disk?.meta?.n;
      if (disk && typeof n === "number" && disk.t > this.rollupClock.countsAfter) {
        known = { n, time: disk.t, cheap: disk.meta?.cheap === true };
        this.counts.set(key, known);
      }
    }
    const adapter = this.adapters.resolve(this.app, source.kind);
    const fresh = known && (!known.cheap || Date.now() - known.time <= this.remoteTtlMs(source));
    if (fresh || !adapter?.countRows) return known?.n;
    const n = await adapter.countRows(this.app, source).catch(() => undefined); // lỗi mạng: dùng số cũ nếu có
    if (n === undefined) return known?.n;
    this.noteCount(source, n, true);
    return n;
  }

  private countKey(statusKey: string): string {
    return stableStringify({ count: true, source: statusKey });
  }

  /** Ghi số dòng đã biết (bộ nhớ + đĩa, để mở lại khỏi nạp thô chỉ để đếm). */
  private noteCount(source: DataSourceDef, n: number, cheap: boolean): void {
    const key = statusKeyOf(source);
    const t = Date.now();
    this.counts.set(key, { n, time: t, cheap });
    const connId = (source as { connectionId?: string }).connectionId;
    const ref = { ...(connId ? { conn: connId } : {}), src: cacheKeyHash(key) };
    void this.diskCache?.put(cacheKeyHash(this.countKey(key)), t, [], ref, { n, cheap }).catch((e) => console.error("[PieDashboard] ghi số dòng lỗi", e));
  }

  /**
   * Mức của nguồn trên Dashboard (chỉ bản có kế hoạch Dashboard, chỉ nguồn ngoài vault): bật / tắt bảng tổng hợp tự động.
   * Service trần (Quản lý dữ liệu, wizard) không áp mức.
   */
  private async tierOf(source: DataSourceDef): Promise<DataTier> {
    if (!this.planFor || !isRemoteKind(source.kind)) return "raw";
    const tier = dataTier(await this.rowCount(source), source.limit);
    const key = stableStringify(source);
    if (tier === "rollup" && !this.rollupOn.has(key)) {
      this.rollupOn.add(key);
      this.rollupAuto.add(key);
    } else if (tier === "raw" && this.rollupAuto.delete(key)) this.rollupOn.delete(key);
    return tier;
  }

  private tooLarge(source: DataSourceDef): EntityTooLargeError {
    return new EntityTooLargeError(this.counts.get(statusKeyOf(source))?.n ?? 0, this.entityName?.(source));
  }

  /**
   * Nạp thô. Nguồn chưa biết số dòng (không đếm rẻ được, vd API JSON): lần nạp này cho biết → ghi lại; mức khác thô thì
   * bỏ dòng thô khỏi bộ nhớ, bảng tổng hợp dựng từ CHÍNH các dòng đã có (không kéo lần hai) và trả undefined (gọi lại).
   */
  private async rawScan(source: DataSourceDef): Promise<RawRecord[] | undefined> {
    const known = !this.planFor || !isRemoteKind(source.kind) || this.counts.has(statusKeyOf(source));
    const raw = await this.scan(source);
    if (known) return raw;
    this.noteCount(source, truncationOf(raw)?.total ?? raw.length, false);
    const tier = await this.tierOf(source);
    if (tier === "raw") return raw;
    const plan = tier === "rollup" ? await this.rollupPlanOf(source) : undefined;
    if (tier === "rollup" && !plan) return raw; // không có kế hoạch gộp (Dashboard chưa dùng cột nào): dùng dòng đã có
    const base = statusKeyOf(source);
    for (const k of [...this.scanCache.keys()]) if (k === base || baseKeyOf(k) === base) this.scanCache.delete(k);
    if (plan) {
      const key = this.rollupKey(source, plan);
      if (!this.scanCache.has(key) && !this.rollupBuilds.has(key) && !(await this.readDisk(key))) this.startRollup(source, plan, key, undefined, raw);
    }
    return undefined;
  }

  /* ============ #80 — bảng tổng hợp plugin tự dựng (Q10) ============ */

  /** Nguồn (khoá chuẩn) đang bật bảng tổng hợp — dùng chung mọi bản forDashboard. */
  private rollupOn = new Set<string>();
  private rollupBuilds = new Map<string, RollupBuild>();
  private rollupMeta = new Map<string, RollupInfo>();
  /** Lần dựng TOÀN BỘ gần nhất của từng bảng (cũng ghi đĩa, meta.fullAt). */
  private rollupFullAt = new Map<string, number>();
  /** "Làm mới ngay" lúc nào: bảng dựng toàn bộ trước mốc này phải dựng lại toàn bộ. Đối tượng để mọi bản forDashboard dùng chung. */
  private rollupClock = { fullAfter: 0, countsAfter: 0 };
  /** Lần dựng đầu lỗi (chưa có bản nào): widget hiện "Chưa tải được nguồn" + Thử lại, không dựng lại liên tục. */
  private rollupFail = new Map<string, RemoteFetchError>();

  /**
   * #80 — CÔNG TẮC "dùng bảng tổng hợp cho Entity này" (#81 bật theo ngưỡng số dòng). Chỉ nguồn ngoài vault; đổi → widget
   * vẽ lại. Kiểm trong Obsidian: `app.plugins.plugins["pie-dashboard"].data.setRollup(entity.source, true)`.
   */
  setRollup(source: DataSourceDef, on: boolean): void {
    const key = stableStringify(source);
    if (on === this.rollupOn.has(key)) return;
    if (on) this.rollupOn.add(key);
    else this.rollupOn.delete(key);
    Array.from(this.subs).forEach((cb) => cb());
  }

  usesRollup(source: DataSourceDef): boolean {
    return isRemoteKind(source.kind) && this.rollupOn.has(stableStringify(source));
  }

  /** Cỡ bảng tổng hợp đang dùng cho nguồn trên Dashboard này; undefined = không dùng / chưa dựng xong. */
  async rollupInfo(source: DataSourceDef): Promise<RollupInfo | undefined> {
    if ((await this.tierOf(source)) === "block") return undefined;
    const plan = await this.rollupPlanOf(source);
    if (!plan) return undefined;
    const ready = await this.scanRollup(source, plan).then(() => true, () => false);
    return ready ? this.rollupMeta.get(this.rollupKey(source, plan)) : undefined;
  }

  private async rollupPlanOf(source: DataSourceDef): Promise<RollupPlan | undefined> {
    if (!this.planFor || !this.usesRollup(source)) return undefined;
    return this.planFor(source, await this.describeResource(source).catch(() => null));
  }

  private rollupKey(source: DataSourceDef, plan: RollupPlan): string {
    return stableStringify({ rollup: plan, source });
  }

  private buildingError(b: RollupBuild): RollupBuildingError {
    return new RollupBuildingError(
      () => b.progress,
      (cb) => {
        b.subs.add(cb);
        return () => b.subs.delete(cb);
      }
    );
  }

  /** Bộ nhớ → đĩa (dùng ngay + làm mới ngầm) → chưa có: dựng trong nền, widget hiện "Đang chuẩn bị dữ liệu…". */
  private async scanRollup(source: DataSourceDef, plan: RollupPlan): Promise<RawRecord[]> {
    const key = this.rollupKey(source, plan);
    const cached = this.scanCache.get(key);
    if (cached) {
      if (Date.now() - cached.time > this.remoteTtlMs(source)) this.refreshRollup(source, plan, key);
      return cached.p;
    }
    const failed = this.rollupFail.get(key);
    if (failed) throw failed;
    const building = this.rollupBuilds.get(key);
    if (building) throw this.buildingError(building);
    const disk = await this.readDisk(key);
    const again = this.scanCache.get(key); // widget khác đã nạp xong trong lúc chờ đĩa
    if (again) return again.p;
    if (disk) {
      const raw = disk.meta?.rawRows;
      const rawRows = typeof raw === "number" ? raw : disk.records.reduce((s, r) => s + (rollupWeight(r.frontmatter ?? {}) ?? 0), 0);
      this.rollupMeta.set(key, { rawRows, rollupRows: disk.records.length });
      const fullAt = disk.meta?.fullAt;
      this.rollupFullAt.set(key, typeof fullAt === "number" ? fullAt : 0);
      this.scanCache.set(key, { p: Promise.resolve(disk.records), time: Date.now(), kind: source.kind });
      this.setStatus(stableStringify(source), { fetchedAt: disk.t, offline: false });
      this.refreshRollup(source, plan, key);
      return disk.records;
    }
    throw this.buildingError(this.rollupBuilds.get(key) ?? this.startRollup(source, plan, key));
  }

  /** Làm mới ngầm bảng đang dùng: chỉ phần mới nếu nguồn cho lọc theo ngày, không thì dựng lại; lỗi thì giữ bản cũ. */
  private refreshRollup(source: DataSourceDef, plan: RollupPlan, key: string): void {
    const entry = this.scanCache.get(key);
    if (this.rollupBuilds.has(key) || !entry) return;
    this.scanCache.set(key, { ...entry, time: Date.now() }); // một lượt làm mới mỗi TTL
    void entry.p.then((base) => {
      if (!this.rollupBuilds.has(key)) this.startRollup(source, plan, key, base);
    });
  }

  private startRollup(source: DataSourceDef, plan: RollupPlan, key: string, base?: RawRecord[], seed?: RawRecord[]): RollupBuild {
    const build: RollupBuild = { progress: { done: 0 }, subs: new Set() };
    this.rollupBuilds.set(key, build);
    this.runRollup(source, plan, key, build, base, seed)
      .catch((e) => {
        if (base || e instanceof NetBlockedError || e instanceof AdapterUnavailableError) return; // có bản cũ: giữ nó, ngoại tuyến
        console.error("[PieDashboard] dựng bảng tổng hợp lỗi", e);
        const connId = (source as { connectionId?: string }).connectionId;
        const host = connectionHost(connId ? this.resolver(connId)?.config : undefined);
        this.rollupFail.set(key, new RemoteFetchError(host, e, () => {
          this.rollupFail.delete(key);
          this.refreshRemote();
        }));
      })
      .finally(() => {
        this.rollupBuilds.delete(key);
        Array.from(this.subs).forEach((cb) => cb()); // xong (hoặc lỗi) → widget đang chờ / đang dùng bản cũ vẽ lại
      });
    return build;
  }

  /** Kéo từng trang, gộp ngay rồi bỏ dòng thô; xong thì giữ bộ nhớ + ghi đĩa. */
  private async runRollup(source: DataSourceDef, plan: RollupPlan, key: string, build: RollupBuild, base?: RawRecord[], seed?: RawRecord[]): Promise<void> {
    const adapter = this.adapters.resolve(this.app, source.kind);
    if (!adapter) throw new AdapterUnavailableError(`Nguồn "${source.kind}" chưa khả dụng`);
    const statusKey = stableStringify(source);
    const connId = (source as { connectionId?: string }).connectionId;
    const started = Date.now();
    // Chỉ cửa sổ gần đây: thay trọn ROLLUP_REFRESH_DAYS ngày cuối (dòng sửa / xoá trong cửa sổ đều đúng), giữ dòng gộp
    // của ngày cũ hơn. Chỉ khi Field ngày là cột phân nhóm ở mức NGÀY (thay được cả ngày), nguồn lọc được theo ngày, và đã
    // dựng toàn bộ trong 24 giờ qua sau lần "Làm mới ngay" cuối; còn lại dựng lại toàn bộ (bảng cũ vẫn dùng trong lúc đó).
    const fullAt = this.rollupFullAt.get(key) ?? 0;
    const recentFull = fullAt > this.rollupClock.fullAfter && Date.now() - fullAt < ROLLUP_FULL_EVERY_MS;
    const since = base?.length && plan.since && plan.dayKeys.includes(plan.since) && adapter.supportsSince && recentFull ? plan.since : undefined;
    const last = since ? maxDay(base!, since) : "";
    const inc = since && last ? { field: since, from: daysBefore(last, ROLLUP_REFRESH_DAYS) } : undefined;
    const keep = inc ? base!.filter((r) => dayStr(r.frontmatter?.[inc.field]) < inc.from) : [];
    const builder = new RollupBuilder(plan, keep.map((r) => ({ ...r, frontmatter: { ...r.frontmatter } })));
    const fresh = (rows: RawRecord[]): RawRecord[] => (inc ? rows.filter((r) => dayStr(r.frontmatter?.[inc.field]) >= inc.from) : rows);
    const tell = (done: number, total?: number): void => {
      build.progress = { done, ...(total !== undefined ? { total } : {}) };
      Array.from(build.subs).forEach((cb) => cb());
    };
    // Bảng lớn tải lâu, nhưng nguồn im lặng quá lâu GIỮA hai trang thì coi là lỗi — không treo "Đang chuẩn bị".
    let timer: number | undefined;
    let stall: (e: Error) => void = () => undefined;
    const idle = new Promise<never>((_, reject) => (stall = reject));
    const poke = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => stall(new Error(`Nguồn không trả lời sau ${Math.round(this.fetchTimeoutMs / 1000)} giây`)), this.fetchTimeoutMs);
    };
    this.setStatus(statusKey, { refreshing: true, offline: false });
    try {
      poke();
      // "title" là tên dòng (pickTitle đọc nhiều cột) → tải mọi cột; còn lại chỉ cột phân nhóm + cột số.
      const fields = plan.keys.includes(TITLE_KEY) ? undefined : [...plan.keys, ...plan.measures];
      // #81 — `seed` = dòng thô vừa nạp lần đầu (nguồn không đếm rẻ được): gộp từ đó, không kéo lần hai.
      const left =
        seed ??
        (await Promise.race([
          adapter.query(this.app, source, {
            ...(fields ? { fields } : {}),
            onPage: (rows, p) => {
              poke();
              builder.add(fresh(rows));
              tell(p.done, p.total);
            },
            ...(inc ? { since: { field: inc.field, from: dayBefore(inc.from) } } : {}),
          }),
          idle,
        ]));
      window.clearTimeout(timer);
      // Adapter không trao từng trang: đã có đủ dòng một lần; gộp theo khúc, nhường luồng cho giao diện giữa hai khúc.
      for (let i = 0; i < left.length; i += ROLLUP_CHUNK) {
        builder.add(fresh(left.slice(i, i + ROLLUP_CHUNK)));
        tell(Math.min(i + ROLLUP_CHUNK, left.length), left.length);
        await new Promise((r) => window.setTimeout(r, 0));
      }
      const rows = builder.rows();
      const t = Date.now();
      const info: RollupInfo = { rawRows: builder.rawRows, rollupRows: rows.length };
      this.rollupMeta.set(key, info);
      // #81 — dựng toàn bộ = biết đúng số dòng thô; nguồn không đếm rẻ được thì lấy số này cho mức lần sau.
      if (!inc && !this.counts.get(statusKeyOf(source))?.cheap) this.noteCount(source, info.rawRows, false);
      const full = inc ? fullAt : t;
      this.rollupFullAt.set(key, full);
      this.scanCache.set(key, { p: Promise.resolve(rows), time: t, kind: source.kind });
      this.setStatus(statusKey, { fetchedAt: t, refreshing: false, offline: false });
      if (connId) this.onSync?.(connId, { t, n: info.rawRows, ms: t - started, ok: true });
      const ref = { ...(connId ? { conn: connId } : {}), src: cacheKeyHash(statusKey) };
      void this.diskCache?.put(cacheKeyHash(key), t, rows, ref, { ...info, fullAt: full }).catch((e) => console.error("[PieDashboard] ghi bảng tổng hợp lỗi", e));
    } catch (e) {
      window.clearTimeout(timer);
      if (connId && !(e instanceof NetBlockedError)) this.onSync?.(connId, { t: Date.now(), n: 0, ms: Date.now() - started, ok: false });
      this.setStatus(statusKey, { refreshing: false, offline: true });
      throw e;
    }
  }

  /** Cột cần tải: chỉ khi có ngữ cảnh Dashboard VÀ adapter đọc được danh sách cột thật của nguồn; lỗi/không biết → mọi cột. */
  private async columnsFor(source: DataSourceDef): Promise<string[] | undefined> {
    const refs = this.refsFor?.(source);
    if (!refs) return undefined;
    const schema = await this.describeResource(source).catch(() => null);
    return usedColumns((schema?.fields ?? []).map((f) => f.key), refs);
  }

  /** Tầng 1: quét vault qua adapter theo `source` (canonical key). Đổi query/global-filter KHÔNG chạm tầng này. */
  private async scan(source: DataSourceDef): Promise<RawRecord[]> {
    // #32 — Source còn `{{…}}` chưa thay: báo lỗi rõ, không đọc một thư mục không tồn tại rồi hiện "rỗng".
    const placeholders = sourcePlaceholders(source);
    if (placeholders.length) throw new UnresolvedPlaceholderError(placeholders);
    if (isRemoteKind(source.kind)) {
      // #77 — Dashboard chỉ tải cột nó dùng: khoá đệm (bộ nhớ + đĩa) gồm cả danh sách cột; trạng thái/xoá theo nguồn gốc (#78).
      const fields = await this.columnsFor(source);
      const src = this.withDateRange(source);
      return this.scanRemote(src, stableStringify(fields ? { source: src, fields } : src), fields);
    }
    const key = stableStringify(source);
    const cached = this.scanCache.get(key);
    // Non-remote: cache tới khi vault đổi (remote đi scanRemote ở trên).
    if (cached) return cached.p;
    const adapter = this.adapters.resolve(this.app, source.kind);
    // S15.5 (AD-3) — typed: khác lỗi mạng/parse thường (nguồn KHÔNG có adapter nào đọc được).
    if (!adapter) throw new AdapterUnavailableError(`Nguồn "${source.kind}" chưa khả dụng`);
    const connId = (source as { connectionId?: string }).connectionId;
    const started = Date.now();
    const p = adapter.query(this.app, source).then(
      (records) => {
        if (connId) this.onSync?.(connId, { t: Date.now(), n: records.length, ms: Date.now() - started, ok: true });
        return records;
      },
      (e) => {
        this.scanCache.delete(key); // lỗi thì đừng cache → cho retry
        // Chế độ "Không ra mạng" chặn trước khi gọi — không phải kết nối hỏng nên không ghi.
        if (connId && !(e instanceof NetBlockedError)) this.onSync?.(connId, { t: Date.now(), n: 0, ms: Date.now() - started, ok: false });
        throw e;
      }
    );
    this.scanCache.set(key, { p, time: Date.now(), kind: source.kind });
    return p;
  }

  /**
   * #78 — Nguồn remote, stale-while-revalidate: còn hạn → bộ nhớ; hết hạn → trả bản đang có rồi làm mới ngầm; chưa có trong
   * bộ nhớ → số đã lưu trên đĩa (nếu có) + làm mới ngầm, không có thì tải thật. Số mới về → báo subscriber (widget vẽ lại).
   */
  private scanRemote(source: DataSourceDef, key: string, fields?: string[]): Promise<RawRecord[]> {
    const cached = this.scanCache.get(key);
    if (cached) {
      if (Date.now() - cached.time > this.remoteTtlMs(source)) void this.revalidate(source, key, fields);
      return cached.p;
    }
    const p = this.readDisk(key).then((disk) => {
      if (!disk) return this.fetchRemote(source, key, false, fields);
      this.setStatus(statusKeyOf(source), { fetchedAt: disk.t, offline: false });
      void this.revalidate(source, key, fields);
      return disk.records;
    });
    // Widget khác cùng nguồn đọc lại trong lúc chờ đĩa/mạng thì dùng chung promise này.
    this.scanCache.set(key, { p, time: Date.now(), kind: source.kind });
    p.catch(() => this.scanCache.get(key)?.p === p && this.scanCache.delete(key));
    return p;
  }

  private readDisk(key: string): Promise<CachedScan | null> {
    return this.diskCache ? this.diskCache.get(cacheKeyHash(key)).catch(() => null) : Promise.resolve(null);
  }

  /** Làm mới ngầm: lỗi thì giữ bản đang có + đánh dấu ngoại tuyến (không ném, không bắt widget vẽ lại). */
  private async revalidate(source: DataSourceDef, key: string, fields?: string[]): Promise<void> {
    if (this.inflight.has(key)) return;
    try {
      await this.fetchRemote(source, key, true, fields);
      Array.from(this.subs).forEach((cb) => cb());
    } catch {
      const entry = this.scanCache.get(key);
      if (entry) this.scanCache.set(key, { ...entry, time: Date.now() }); // chờ hết TTL mới thử lại
    }
  }

  /**
   * Tải thật một nguồn remote (gộp lần tải trùng), ghi đĩa khi xong. `background` = đã có bản đang dùng: lỗi chỉ đánh dấu
   * ngoại tuyến. Không có bản nào: bọc lỗi thành RemoteFetchError (widget hiện "Chưa tải được nguồn" + Thử lại).
   */
  private fetchRemote(source: DataSourceDef, key: string, background: boolean, fields?: string[]): Promise<RawRecord[]> {
    const statusKey = statusKeyOf(source); // trạng thái theo nguồn gốc, không theo danh sách cột hay khoảng ngày
    const running = this.inflight.get(key);
    if (running) return running;
    const adapter = this.adapters.resolve(this.app, source.kind);
    if (!adapter) return Promise.reject(new AdapterUnavailableError(`Nguồn "${source.kind}" chưa khả dụng`));
    const connId = (source as { connectionId?: string }).connectionId;
    const started = Date.now();
    this.setStatus(statusKey, { refreshing: true, offline: false });
    const p = withIdleTimeout((poke) => adapter.query(this.app, source, { ...(fields ? { fields } : {}), onProgress: poke }), this.fetchTimeoutMs).then(
      (records) => {
        this.inflight.delete(key);
        const t = Date.now();
        if (connId) this.onSync?.(connId, { t, n: records.length, ms: t - started, ok: true });
        this.scanCache.set(key, { p: Promise.resolve(records), time: t, kind: source.kind });
        this.setStatus(statusKey, { fetchedAt: t, refreshing: false, offline: false });
        const ref = { ...(connId ? { conn: connId } : {}), src: cacheKeyHash(statusKey) };
        void this.diskCache?.put(cacheKeyHash(key), t, records, ref).catch((e) => console.error("[PieDashboard] ghi số đã lưu lỗi", e));
        return records;
      },
      (e) => {
        this.inflight.delete(key);
        // Chế độ "Không ra mạng" chặn trước khi gọi — không phải kết nối hỏng nên không ghi.
        if (connId && !(e instanceof NetBlockedError)) this.onSync?.(connId, { t: Date.now(), n: 0, ms: Date.now() - started, ok: false });
        this.setStatus(statusKey, { refreshing: false, offline: true });
        // #79 — lỗi cấu hình (không phải JSON, quá lớn, sai Mảng dòng) nói đúng nguyên nhân, không gói thành "không phản hồi".
        if (background || e instanceof NetBlockedError || e instanceof AdapterUnavailableError || e instanceof ApiJsonError) throw e;
        console.error("[PieDashboard] tải nguồn ngoài lỗi", e);
        throw new RemoteFetchError(connectionHost(connId ? this.resolver(connId)?.config : undefined), e, () => this.refreshRemote());
      }
    );
    this.inflight.set(key, p);
    return p;
  }

  /** TTL (ms) cho nguồn remote — đọc `ttlSec` từ config của connection mà source trỏ tới. */
  private remoteTtlMs(source: DataSourceDef): number {
    const connectionId = (source as { connectionId?: string }).connectionId;
    const config = connectionId ? this.resolver(connectionId)?.config : undefined;
    const raw = config?.ttlSec;
    const ttlSec = typeof raw === "number" && raw > 0 ? raw : undefined;
    return (ttlSec ?? DEFAULT_REMOTE_TTL_SEC) * 1000;
  }
}
