import { appendSync, dropConnection, parseHistory, type SyncEntry, type SyncHistory } from "./connection-health";

/** Phần của vault adapter mà kho cần (để test không cần Obsidian). */
export interface HistoryFileAdapter {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  write(path: string, data: string): Promise<void>;
}

const WRITE_DELAY_MS = 30_000;

/**
 * Lịch sử đồng bộ giữ trong bộ nhớ, ghi ra FILE RIÊNG (không phải data.json/settings → không vào sao lưu xuất, không đi theo Git
 * cùng token). Nhiều lần ghi gộp thành một lần ghi đĩa sau WRITE_DELAY_MS; flush() ghi ngay (khi tắt plugin).
 */
export class ConnectionHistoryStore {
  private history: SyncHistory = {};
  private dirty = false;
  private scheduled = false;

  constructor(
    private adapter: HistoryFileAdapter,
    private path: string,
    /** Hẹn chạy `fn` sau độ trễ gộp. Mặc định setTimeout; test truyền bộ hẹn tay. */
    private schedule: (fn: () => void | Promise<void>, ms: number) => void = (fn, ms) => void window.setTimeout(() => void fn(), ms)
  ) {}

  async load(): Promise<void> {
    try {
      if (!(await this.adapter.exists(this.path))) return;
      this.history = parseHistory(JSON.parse(await this.adapter.read(this.path)));
    } catch {
      this.history = {}; // file hỏng: bắt đầu lại, không chặn plugin
    }
  }

  get(connectionId: string): SyncEntry[] {
    return this.history[connectionId] ?? [];
  }

  record(connectionId: string, entry: SyncEntry): void {
    this.history = appendSync(this.history, connectionId, entry);
    this.markDirty();
  }

  drop(connectionId: string): void {
    this.history = dropConnection(this.history, connectionId);
    this.markDirty();
  }

  async flush(): Promise<void> {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      await this.adapter.write(this.path, JSON.stringify(this.history));
    } catch {
      this.dirty = true; // ghi lỗi: giữ để lần sau thử lại
    }
  }

  private markDirty(): void {
    this.dirty = true;
    if (this.scheduled) return;
    this.scheduled = true;
    this.schedule(async () => {
      this.scheduled = false;
      await this.flush();
    }, WRITE_DELAY_MS);
  }
}
