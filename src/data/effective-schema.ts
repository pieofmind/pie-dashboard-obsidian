// Schema hiệu lực của Entity (CONTEXT.md): MỘT nơi trả lời "Entity này có Field nào".
// Hoà Schema khai tay → kho công bố → suy từ mẫu → mặc định (AD-12, `mergeEntitySchema()`), tự nạp và
// cache phần đắt (mẫu item, schema kho) theo nguồn của Entity. Schema khai tay KHÔNG cache: luôn đọc
// tươi từ Entity truyền vào. Dịch vụ dữ liệu báo đổi (vault đổi, Làm mới nguồn remote) → nạp lại ngầm, giữ bản
// đang có; kết quả khác trước thì báo qua onChange() để nơi đang vẽ vẽ lại.
// Panel và widget hỏi ở đây, không tự hoà (gate verify:effective-schema).
import type { EntitySchema, FieldSpec } from "../types";
import type { CollectionItem, CollectionQuery, CollectionViewConfig, DataSourceDef } from "./source-types";
import { inferPropTypes, type PropType } from "./field-types";
import { mergeEntitySchema, mergeEntitySchemaWithProvenance, type EntitySchemaWithProvenance, type PartialEntitySchema } from "./entity-schema";

/** Số dòng mẫu đầu dùng để suy kiểu Field. */
export const SCHEMA_SAMPLE_LIMIT = 200;

/** Phần dịch vụ dữ liệu mà module cần (CollectionService thật thoả; test dùng bản giả). */
export interface SchemaDataPort {
  load(source: DataSourceDef, query: CollectionQuery | undefined, view: CollectionViewConfig): Promise<CollectionItem[]>;
  describeResource(source: DataSourceDef): Promise<PartialEntitySchema | null>;
  subscribe(cb: () => void): () => void;
}

/** Phần của Entity cần để hoà. `schema` là Schema khai tay (thưa). */
export interface SchemaEntity {
  source: DataSourceDef;
  schema?: PartialEntitySchema;
  publishedSnapshot?: PartialEntitySchema;
}

export interface SchemaRead<S> {
  /** loading: đang nạp mẫu + schema kho · error: không đọc được mẫu (xem `error`) · ready: đã hoà đủ. */
  status: "loading" | "ready" | "error";
  error?: string;
  /** Luôn có: chưa nạp xong hoặc lỗi thì hoà từ Schema khai tay + bản chụp kho đã lưu. */
  schema: S;
  /** Schema kho VỪA đọc lần này (null: chưa đọc xong, kho không công bố, hoặc kho từ chối) — để so lệch với bản chụp. */
  published: PartialEntitySchema | null;
  /** Các dòng mẫu đã nạp (rỗng khi chưa nạp xong hoặc lỗi) — để hiện giá trị mẫu thật. */
  sample: CollectionItem[];
}

interface Loaded {
  status: "loading" | "ready" | "error";
  error?: string;
  inferred?: Record<string, PropType>;
  published: PartialEntitySchema | null;
  sample: CollectionItem[];
  /** Dịch vụ dữ liệu đã báo đổi: lần đọc tới nạp lại NGẦM, giữ bản đang có cho tới khi xong. */
  stale: boolean;
  done: Promise<void>;
}

/** Khoá cache theo nội dung nguồn, không theo thứ tự key. */
function sourceKey(v: unknown): string {
  if (Array.isArray(v)) return "[" + v.map(sourceKey).join(",") + "]";
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return "{" + Object.keys(o).sort().map((k) => JSON.stringify(k) + ":" + sourceKey(o[k])).join(",") + "}";
  }
  return JSON.stringify(v) ?? "null";
}

/** Hai nguồn là một (so nội dung). */
export const sameSource = (a: unknown, b: unknown): boolean => sourceKey(a) === sourceKey(b);

export class EffectiveSchemas {
  private cache = new Map<string, Loaded>();
  private listeners = new Set<(source: DataSourceDef) => void>();

  constructor(private port: SchemaDataPort) {
    port.subscribe(() => this.cache.forEach((e) => (e.stale = true)));
  }

  /** Schema hiệu lực lúc này. Lượt đầu khởi động việc nạp; `override` (nháp chưa lưu) thay Schema khai tay đã lưu. */
  read(entity: SchemaEntity, override: PartialEntitySchema | undefined = entity.schema): SchemaRead<EntitySchema> {
    return this.merged(entity, (pub, inferred) => mergeEntitySchema(override, pub, inferred, entity.source));
  }

  /** Như `read()` nhưng từng giá trị kèm nguồn gốc (màn Sửa schema). */
  readWithProvenance(entity: SchemaEntity, override: PartialEntitySchema | undefined = entity.schema): SchemaRead<EntitySchemaWithProvenance> {
    return this.merged(entity, (pub, inferred) => mergeEntitySchemaWithProvenance(override, pub, inferred, entity.source));
  }

  /** Xong lượt nạp hiện tại của nguồn Entity (kể cả khi lỗi) — không bao giờ ném. */
  settled(entity: SchemaEntity): Promise<void> {
    return this.loaded(entity.source).done;
  }

  /** Báo khi phần đã nạp của một nguồn ĐỔI (lượt đầu xong, hoặc nạp lại ra kết quả khác) — nơi đang vẽ thì vẽ lại. */
  onChange(cb: (source: DataSourceDef) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private merged<S>(
    entity: SchemaEntity,
    merge: (published: PartialEntitySchema | undefined, inferred: Record<string, PropType> | undefined) => S
  ): SchemaRead<S> {
    const l = this.loaded(entity.source);
    // Kho chưa đọc được lần này → dùng bản chụp đã lưu làm tầng "kho công bố".
    const schema = merge(l.published ?? entity.publishedSnapshot, l.inferred);
    return { status: l.status, error: l.error, schema, published: l.published, sample: l.sample };
  }

  private loaded(source: DataSourceDef): Loaded {
    const key = sourceKey(source);
    let entry = this.cache.get(key);
    if (entry && !entry.stale) return entry;
    if (!entry) this.cache.set(key, (entry = { status: "loading", published: null, sample: [], stale: false, done: Promise.resolve() }));
    entry.stale = false;
    entry.done = this.load(source, entry);
    return entry;
  }

  private async load(source: DataSourceDef, entry: Loaded): Promise<void> {
    const before = JSON.stringify([entry.status, entry.error, entry.inferred, entry.published]);
    // Hai việc độc lập: nguồn dùng bảng tổng hợp không đọc được dòng thô nhưng vẫn đọc được schema kho.
    // Kho không đọc được schema là BÌNH THƯỜNG (AD-12 R3) → null, không tính là lỗi.
    const [items, published] = await Promise.allSettled([
      Promise.resolve().then(() => this.port.load(source, { limit: SCHEMA_SAMPLE_LIMIT }, { view: "list" })),
      Promise.resolve().then(() => this.port.describeResource(source)),
    ]);
    entry.published = published.status === "fulfilled" ? published.value ?? null : null;
    if (items.status === "fulfilled") {
      entry.inferred = inferPropTypes(items.value);
      entry.sample = items.value;
      entry.status = "ready";
      entry.error = undefined;
    } else {
      const e: unknown = items.reason;
      entry.inferred = undefined;
      entry.sample = [];
      entry.status = "error";
      entry.error = e instanceof Error ? e.message : `${e as string}`;
    }
    if (JSON.stringify([entry.status, entry.error, entry.inferred, entry.published]) !== before) this.listeners.forEach((cb) => cb(source));
  }
}

const shared = new WeakMap<SchemaDataPort, EffectiveSchemas>();

/** Một bản dùng chung cho mỗi dịch vụ dữ liệu — panel và widget đọc cùng một cache. */
export function effectiveSchemasFor(port: SchemaDataPort): EffectiveSchemas {
  let s = shared.get(port);
  if (!s) shared.set(port, (s = new EffectiveSchemas(port)));
  return s;
}

/** Entity có Schema khai tay (người dùng đã khai ít nhất một Field) hay không. */
export const hasDeclaredFields = (entity: SchemaEntity | undefined): boolean => !!entity?.schema?.fields?.length;

/**
 * Danh sách Field hiệu lực của Entity — lối tắt cho nơi chỉ cần Field (nhãn, kiểu, đơn vị, ngưỡng…).
 * Không có dịch vụ dữ liệu (hàm thuần, modal không nạp) → hoà Schema khai tay + bản chụp kho, không nạp.
 */
export function effectiveFields(port: SchemaDataPort | undefined, entity: SchemaEntity | undefined): FieldSpec[] {
  if (!entity) return [];
  return port ? effectiveSchemasFor(port).read(entity).schema.fields : fieldsWithPublished(entity, null);
}

/**
 * Field hiệu lực khi người gọi ĐÃ có schema kho vừa đọc (hàm thuần, không nạp mẫu): Schema khai tay thắng,
 * rồi kho vừa đọc; kho không đọc được (null) thì dùng bản chụp đã lưu. Dùng cho kế hoạch bảng tổng hợp.
 */
export function fieldsWithPublished(entity: SchemaEntity, published: PartialEntitySchema | null): FieldSpec[] {
  return mergeEntitySchema(entity.schema, published ?? entity.publishedSnapshot, undefined, entity.source).fields;
}
