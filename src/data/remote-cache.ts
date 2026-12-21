// #78 — Số đã lưu của nguồn ngoài vault (NocoDB, Sheets, Supabase, API…) trên đĩa, qua vault adapter (chạy cả trên điện thoại,
// không Node fs). Mỗi nguồn một file `<băm>.json` chỉ chứa giờ tải + dòng thô; KHÔNG chứa khoá nguồn, cấu hình kết nối hay token.
// `index.json` giữ dung lượng + lần dùng cuối để dọn theo LRU khi vượt trần, cùng id kết nối + băm nguồn để xoá theo kết nối /
// Entity (chỉ id và băm — không cấu hình, không token). `.gitignore` "*" giữ dòng dữ liệu khỏi Git của vault.
import type { RawRecord } from "./source-types";

/** Trần dung lượng số đã lưu (ký tự JSON ≈ byte). Vượt thì dọn nguồn lâu không dùng nhất. */
export const REMOTE_CACHE_MAX_BYTES = 50 * 1024 * 1024;

/** Phần của vault adapter mà kho cần (để test không cần Obsidian). */
export interface CacheFileAdapter {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  write(path: string, data: string): Promise<void>;
  remove(path: string): Promise<void>;
  mkdir(path: string): Promise<void>;
}

export interface CachedScan {
  t: number;
  records: RawRecord[];
  /** #80 — thông tin kèm của bảng tổng hợp (số dòng thô…); bản thường không có. */
  meta?: Record<string, unknown>;
}

/** Tham chiếu ngược để xoá: id kết nối (`conn`) và băm nguồn (`src`). */
export interface CacheEntryRef {
  conn?: string;
  src?: string;
}

interface IndexEntry extends CacheEntryRef {
  size: number;
  used: number;
}

/** cyrb53 — băm 53 bit không mật mã, đủ để đặt tên file. */
function cyrb53(str: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Tên file của một nguồn: băm hai lượt (~106 bit) khoá chuẩn — không lộ khoá nguồn ra tên file. */
export function cacheKeyHash(canonicalKey: string): string {
  return cyrb53(canonicalKey, 0).toString(36).padStart(11, "0") + cyrb53(canonicalKey, 1).toString(36).padStart(11, "0");
}

function parseIndex(raw: string): Record<string, IndexEntry> {
  const out: Record<string, IndexEntry> = {};
  const obj = JSON.parse(raw) as unknown;
  if (!obj || typeof obj !== "object") return out;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const e = v as Partial<IndexEntry> | null;
    if (!/^[0-9a-z]+$/.test(k) || !e || typeof e.size !== "number" || typeof e.used !== "number") continue;
    out[k] = { size: e.size, used: e.used, ...(typeof e.conn === "string" ? { conn: e.conn } : {}), ...(typeof e.src === "string" ? { src: e.src } : {}) };
  }
  return out;
}

export class RemoteDiskCache {
  private index: Record<string, IndexEntry> | null = null;
  /** Mọi thao tác đi tuần tự — index không bị hai lần ghi chen nhau. */
  private chain: Promise<unknown> = Promise.resolve();
  private dirReady = false;

  constructor(
    private adapter: CacheFileAdapter,
    private dir: string,
    private maxBytes: number = REMOTE_CACHE_MAX_BYTES,
    private now: () => number = () => Date.now()
  ) {}

  private run<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.chain.then(fn, fn);
    this.chain = p.catch(() => undefined);
    return p;
  }

  private file(hash: string): string {
    return `${this.dir}/${hash}.json`;
  }

  private async loadIndex(): Promise<Record<string, IndexEntry>> {
    if (this.index) return this.index;
    try {
      const p = `${this.dir}/index.json`;
      this.index = (await this.adapter.exists(p)) ? parseIndex(await this.adapter.read(p)) : {};
    } catch {
      this.index = {}; // index hỏng: bắt đầu lại, file mồ côi bị ghi đè dần
    }
    return this.index;
  }

  /** Tạo thư mục (nếu thiếu) + `.gitignore` "*" (giữ nguyên nếu đã có), một lần mỗi phiên. */
  private async ensureDir(): Promise<void> {
    if (this.dirReady) return;
    if (!(await this.adapter.exists(this.dir))) await this.adapter.mkdir(this.dir);
    const ignore = `${this.dir}/.gitignore`;
    if (!(await this.adapter.exists(ignore))) await this.adapter.write(ignore, "*\n");
    this.dirReady = true;
  }

  private async saveIndex(): Promise<void> {
    await this.ensureDir();
    await this.adapter.write(`${this.dir}/index.json`, JSON.stringify(this.index ?? {}));
  }

  /** Tổng dung lượng đang giữ (theo index đã nạp). */
  totalBytes(): number {
    return Object.values(this.index ?? {}).reduce((s, e) => s + e.size, 0);
  }

  /** Số đã lưu của nguồn, hoặc null (chưa lưu / file hỏng). Đọc được thì ghi nhận lần dùng cho LRU. */
  get(hash: string): Promise<CachedScan | null> {
    return this.run(async () => {
      const index = await this.loadIndex();
      if (!index[hash]) return null;
      try {
        const data = JSON.parse(await this.adapter.read(this.file(hash))) as Partial<CachedScan> | null;
        if (!data || typeof data.t !== "number" || !Array.isArray(data.records)) return null;
        this.index = { ...index, [hash]: { ...index[hash], used: this.now() } };
        await this.saveIndex();
        const meta = data.meta && typeof data.meta === "object" ? { meta: data.meta } : {};
        return { t: data.t, records: data.records, ...meta };
      } catch {
        return null;
      }
    });
  }

  /** Ghi số mới của nguồn rồi dọn LRU tới khi tổng ≤ trần. Mục một mình đã vượt trần thì không giữ. */
  put(hash: string, t: number, records: RawRecord[], ref: CacheEntryRef = {}, meta?: Record<string, unknown>): Promise<void> {
    return this.run(async () => {
      const data = JSON.stringify(meta ? { t, records, meta } : { t, records });
      const index = { ...(await this.loadIndex()) };
      if (data.length > this.maxBytes) {
        if (index[hash]) {
          delete index[hash];
          this.index = index;
          await this.adapter.remove(this.file(hash)).catch(() => undefined);
          await this.saveIndex();
        }
        return;
      }
      await this.ensureDir();
      await this.adapter.write(this.file(hash), data);
      index[hash] = { size: data.length, used: this.now(), ...ref };
      const byOldest = Object.keys(index).filter((k) => k !== hash).sort((a, b) => index[a].used - index[b].used);
      let total = Object.values(index).reduce((s, e) => s + e.size, 0);
      for (const k of byOldest) {
        if (total <= this.maxBytes) break;
        total -= index[k].size;
        delete index[k];
        await this.adapter.remove(this.file(k)).catch(() => undefined);
      }
      this.index = index;
      await this.saveIndex();
    });
  }

  /** Xoá mọi mục khớp tham chiếu (xoá kết nối / Entity). Trả số mục đã xoá. */
  purge(match: (ref: CacheEntryRef) => boolean): Promise<number> {
    return this.run(async () => {
      const index = { ...(await this.loadIndex()) };
      const gone = Object.keys(index).filter((k) => match(index[k]));
      if (!gone.length) return 0;
      for (const k of gone) {
        delete index[k];
        await this.adapter.remove(this.file(k)).catch(() => undefined);
      }
      this.index = index;
      await this.saveIndex();
      return gone.length;
    });
  }
}
