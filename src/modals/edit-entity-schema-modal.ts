// MS — modal sửa EntitySchema (family/role/type override theo field).
import { parseStatusScale, type StatusScale } from "../data/status-scale";
import { parseCondRules, type CondRule } from "../data/cond-format";
import { renderCondRulesEditor } from "./cond-rules-field";
import { App, Notice, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import { CollectionDef, FieldSpec } from "../types";
import { CollectionItem, MeasureAgg } from "../data/source-types";
import { aggsFor, PropType } from "../data/field-types";
import { EntitySchemaWithProvenance, FieldSpecWithProvenance, PartialEntitySchema, ProvenanceSource, setFamilyOverride, setFieldOverrideAttr, ValueWithProvenance } from "../data/entity-schema";
import { effectiveSchemasFor, type SchemaRead } from "../data/effective-schema";
import { describeDrift, diffAgainstSnapshot, diffEntitySchema, driftSignature, filterUnseenDrift, SchemaDrift } from "../data/schema-drift";
import { CollectionService } from "../data/collection-service";
import { formatIncompatReason, formatNumber, formatWith, NUMBER_FORMATS, NUMBER_FORMAT_LABEL, NumberFormatKind } from "../data/number-format";
import { AGG_LABEL } from "./labels";
import { vt } from "../i18n";

/** S17.4b — nhãn tiếng Việt cho màn hình sửa schema (`EditEntitySchemaModal`). */
const FAMILY_LABEL: Record<"document" | "fact", string> = {
  document: vt("Note — mỗi bản ghi là một note có danh tính"),
  fact: vt("Bảng — mỗi bản ghi là một hàng của bảng"),
};

type SeFilter = "all" | "measure" | "dimension" | "override";
const FILTERS: [SeFilter, string][] = [["all", vt("Tất cả")], ["measure", vt("Chỉ số")], ["dimension", vt("Phương diện")], ["override", vt("Đã ghi đè")]];
const MEASURE_ONLY = new Set(["unit", "defaultAgg", "numberFormat", "status"]);
const PROV_ATTRS = ["label", "role", "type", "unit", "defaultAgg", "numberFormat", "status", "rules"] as const;
const SAMPLE_COUNT = 3;

const ROLE_OPTIONS = ["dimension", "measure"] as const;

const ROLE_LABEL: Record<"dimension" | "measure", string> = {
  dimension: vt("Phương diện"),
  measure: vt("Chỉ số"),
};

const TYPE_ICON: Record<PropType, string> = {
  text: "type",
  number: "hash",
  date: "calendar",
  boolean: "toggle-left",
  unknown: "circle-help",
};

const TYPE_OPTIONS = ["text", "number", "date", "boolean", "unknown"] as const;

const TYPE_LABEL: Record<PropType, string> = {
  text: vt("Chữ"),
  number: vt("Số"),
  date: vt("Ngày"),
  boolean: vt("Đúng/Sai"),
  unknown: vt("Chưa rõ"),
};

/** AC3 — nhãn hiện nguồn gốc từng giá trị: người dùng khai / kho công bố / suy từ dữ liệu / mặc định. */
const PROVENANCE_LABEL: Record<ProvenanceSource, string> = {
  override: vt("Ghi đè"),
  published: vt("Từ kho công bố"),
  inferred: vt("Suy từ dữ liệu"),
  default: vt("Mặc định"),
};

/**
 * S17.4b (AD-12 R2, AC1-8) — màn hình sửa schema của MỘT Entity. Bảng field kiểu "Data source
 * fields" của Looker Studio (chủ dự án gửi ảnh): Tên · Nhãn · Vai trò · Kiểu · Đơn vị · Phép gộp
 * mặc định, cộng `family` ở đầu. Mỗi ô hiện rõ NGUỒN GỐC (AC3 — lý do màn hình này tồn tại: người
 * dùng thấy `role: dimension` phải biết đó là họ khai tay hay máy đoán vì thiếu bằng chứng, không
 * thì dễ tin nhầm số) và có nút "bỏ ghi đè" khi ô đó đang là override (AC8).
 *
 * Đọc dữ liệu qua `dataService` — GIỐNG HỆT `ensureFieldTypes()` của `WidgetConfigModal` (mẫu item
 * để suy `type` + `describeResource()` lấy schema kho công bố) — khác ở chỗ gọi bản CÓ PROVENANCE
 * (`resolveEntitySchemaWithProvenance()`) thay vì `resolveEntitySchema()` thường.
 *
 * `draft` khởi tạo từ CHÍNH `collection.schema` đã lưu (override thật, có thể thiếu thuộc tính —
 * KHÔNG phải bản đã hoà đầy đủ) — mọi lần sửa chỉ gọi `setFieldOverrideAttr()`/`setFamilyOverride()`
 * đúng MỘT thuộc tính đang thao tác, nên field/thuộc tính người dùng chưa từng đụng tới không bao
 * giờ lọt vào override khi lưu (điểm dễ trượt #3 của story: "đừng để override nuốt hết").
 */
export class EditEntitySchemaModal extends PdModal {
  private draft: PartialEntitySchema;
  /** Dòng mẫu của lượt vẽ gần nhất (từ Schema hiệu lực) — cho ô giá trị mẫu. */
  private items: CollectionItem[] = [];
  /** Đang chờ lượt nạp xong để vẽ lại · đã so lệch "kho tự đổi" cho phiên này chưa. */
  private waiting = false;
  private driftChecked = false;
  /** Bản đã lưu gần nhất — gốc để đếm "N thay đổi". */
  private baseline: PartialEntitySchema;
  private countEl: HTMLElement | undefined;
  private bodyEl!: HTMLElement;
  /** S17.5 (AC6) — chữ ký các lệch schema ĐÃ báo trong PHIÊN mở modal này (sống qua nhiều lần
   * paint(), khác biến cục bộ trong paint() sẽ mất trạng thái và báo lại mỗi lần vẽ). Banner ở
   * paint() vẫn LUÔN vẽ đủ danh sách lệch hiện tại (AC3, phản ánh đúng thực trạng); tập này chỉ
   * chặn KHÔNG bắn lại `Notice` cho lệch đã báo rồi — điểm dễ trượt #2 của story ("gào sói"). */
  private notifiedDrift: Set<string> = new Set();
  /** S17.5 (sửa sau review) — lệch "kho tự đổi" (origin="warehouse"), so `collection.publishedSnapshot`
   * (snapshot CŨ, chụp trước khi modal này mở) với `published` (đọc được lần này) — tính MỘT LẦN
   * khi `loadSource()` xong (KHÔNG tính lại mỗi paint() như nhánh override, vì `this.collection`
   * không đổi trong phiên modal — snapshot mới đã ghi qua store nhưng biến cục bộ này KHÔNG được
   * cập nhật lại theo, giữ đúng bức ảnh "trước khi mở modal" để so hiển thị nhất quán cả phiên). */
  private warehouseDrift: SchemaDrift[] = [];
  /** Màn 4 — tìm/lọc, hàng đang chọn (sửa hàng loạt), Field đang mở ngưỡng Trạng thái. */
  private query = "";
  private filter: SeFilter = "all";
  private selected: Set<string> = new Set();
  private openStatus: string | undefined;
  /** Vai trò từng Field ở lần vẽ gần nhất — để sửa hàng loạt chỉ áp cột Chỉ số cho Chỉ số. */
  private roleOf: Map<string, "dimension" | "measure"> = new Map();
  private kindEl: HTMLElement | undefined;
  private segEl!: HTMLElement;

  constructor(
    app: App,
    private collection: CollectionDef,
    private dataService: CollectionService,
    private onSave: (collectionId: string, schema: PartialEntitySchema) => Promise<boolean>,
    /** S17.5 (sửa sau review) — lưu bản CHỤP schema kho công bố mới nhất
     * (`CollectionDef.publishedSnapshot`) sau khi đã so với snapshot CŨ. Tuỳ chọn: caller cũ chưa
     * truyền vẫn mở được modal (chỉ là nhánh "kho tự đổi" sẽ không có gì để lưu cho lần sau). */
    private onUpdateSnapshot?: (collectionId: string, snapshot: PartialEntitySchema) => Promise<boolean>
  ) {
    super(app);
    // Bản sao MỚI — sửa draft không được đụng object `collection.schema` gốc còn sống trên store
    // (immutability, AD-2) tới khi bấm Lưu.
    const saved = collection.schema;
    this.draft = saved ? { ...saved, fields: (saved.fields || []).map((f) => ({ ...f })) } : {};
    this.baseline = this.draft;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    this.modalEl.addClass("pd-cfgx", "pd-se-modal");
    const hd = contentEl.createDiv({ cls: "pd-cfgx-hd" });
    const ic = hd.createDiv({ cls: "pd-cfgx-ic" });
    setIcon(ic, "database");
    const tt = hd.createDiv({ cls: "pd-cfgx-tt" });
    tt.createDiv({ cls: "pd-cfgx-title", text: vt("Sửa schema — {name}", { name: this.collection.name }) });
    this.kindEl = tt.createDiv({ cls: "pd-cfgx-kind" });
    const close = hd.createEl("button", { cls: "pd-cfgx-x", attr: { "aria-label": vt("Đóng") } });
    setIcon(close, "x");
    close.onclick = () => this.close();
    const wrap = contentEl.createDiv({ cls: "pd-se-body" });
    this.renderTools(wrap);
    this.bodyEl = wrap.createDiv({ cls: "pd-se-main" });
    this.renderFooter(contentEl);
    this.paint();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  /**
   * Đọc Schema hiệu lực (có provenance) của Entity với nháp đang sửa — data/effective-schema.ts lo nạp
   * mẫu + schema kho, cache, trạng thái. AC7: không đọc được nguồn KHÔNG chặn màn hình (vẫn hoà được
   * từ nháp + bản chụp kho). Đang nạp thì hẹn vẽ lại đúng một lần.
   */
  private readSchema(): SchemaRead<EntitySchemaWithProvenance> {
    const schemas = effectiveSchemasFor(this.dataService);
    const read = schemas.readWithProvenance(this.collection, this.draft);
    if (read.status === "loading" && !this.waiting) {
      this.waiting = true;
      void schemas.settled(this.collection).then(() => { this.waiting = false; this.paint(); });
    }
    if (read.status === "ready" && !this.driftChecked) {
      this.driftChecked = true;
      // S17.5 — THỨ TỰ BẮT BUỘC: so với snapshot CŨ TRƯỚC (diffAgainstSnapshot, `this.collection.publishedSnapshot`
      // là giá trị từ trước khi modal mở), rồi MỚI cập nhật snapshot qua onUpdateSnapshot(). Ngược thứ tự thì
      // snapshot cũ/mới giống hệt nhau — lệch không bao giờ báo được. Một lần mỗi phiên modal.
      this.warehouseDrift = diffAgainstSnapshot(this.collection.publishedSnapshot, read.published);
      if (read.published) void this.onUpdateSnapshot?.(this.collection.id, read.published);
    }
    this.items = read.sample;
    return read;
  }

  /** Thanh công cụ dựng MỘT lần (ô tìm giữ focus khi gõ); chỉ dải lọc vẽ lại theo số đếm. */
  private renderTools(host: HTMLElement): void {
    const tools = host.createDiv({ cls: "pd-se-tools" });
    const q = tools.createEl("input", { cls: "pd-se-in pd-se-q", attr: { type: "text", placeholder: vt("Tìm Field…"), "aria-label": vt("Tìm Field") } });
    q.addEventListener("input", () => {
      this.query = q.value.trim().toLowerCase();
      this.paint();
    });
    this.segEl = tools.createDiv({ cls: "pd-cfgx-seg" });
    const legend = tools.createSpan({ cls: "pd-se-legend" });
    legend.createSpan({ cls: "pd-se-bar" });
    legend.createSpan({ text: vt("Ghi đè") });
    legend.createSpan({ cls: "pd-se-dot" });
    legend.createSpan({ text: vt("Sửa chưa lưu") });
    legend.createSpan({ cls: "pd-se-plain", text: vt("Ô trơn = mặc định") });
  }

  /** Nhãn nguồn ngắn cho phụ đề: kiểu nguồn + đường dẫn/tên nếu có. */
  private sourceText(): string {
    const src = this.collection.source as unknown as Record<string, unknown>;
    const where = [src.path, src.file, src.table, src.resource, src.name].find((v) => typeof v === "string" && v);
    return [src.kind, where].filter(Boolean).join(" ");
  }

  private setFieldAttr<K extends "label" | "role" | "type" | "unit" | "defaultAgg" | "status" | "numberFormat">(
    fieldKey: string,
    attr: K,
    value: FieldSpec[K] | undefined
  ): void {
    // Sửa hàng loạt: hàng đang chọn (≥2) → áp cùng cột cho mọi hàng chọn; cột chỉ của Chỉ số chỉ áp cho Chỉ số.
    const bulk = this.selected.has(fieldKey) && this.selected.size > 1;
    const keys = bulk ? [...this.selected].filter((k) => !MEASURE_ONLY.has(attr) || this.roleOf.get(k) === "measure") : [fieldKey];
    for (const k of keys) this.draft = setFieldOverrideAttr(this.draft, k, attr, value);
    this.paint();
  }

  /** Thuộc tính của Field khác bản đã lưu — ô có chấm "Sửa chưa lưu". */
  private isChanged(key: string, attr: string): boolean {
    const pick = (s: PartialEntitySchema) => (s.fields ?? []).find((f) => f.key === key) as Record<string, unknown> | undefined;
    return JSON.stringify(pick(this.baseline)?.[attr]) !== JSON.stringify(pick(this.draft)?.[attr]);
  }

  private toggleSelect(keys: string[], on: boolean): void {
    const next = new Set(this.selected);
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)));
    this.selected = next;
    this.paint();
  }

  private checkbox(host: HTMLElement, checked: boolean, label: string, onChange: (on: boolean) => void): void {
    const cb = host.createEl("input", { cls: "pd-se-cb", attr: { type: "checkbox", "aria-label": label } });
    cb.checked = checked;
    cb.addEventListener("change", () => onChange(cb.checked));
  }

  /** #21 — ngưỡng Trạng thái 4 mức của Measure: mọi widget dùng Measure này tô cùng mức (widget được ghi đè). */
  private renderStatusRow(host: HTMLElement, key: string, cur: StatusScale | undefined): void {
    const row = host.createDiv({ cls: "pd-se-status" });
    row.createSpan({ cls: "pd-se-status-lbl", text: vt("Trạng thái") });
    const dir = row.createEl("select", { cls: "dropdown" });
    [["", vt("Không tô")], ["up", vt("Càng cao càng tốt")], ["down", vt("Càng thấp càng tốt")]].forEach(([v, t]) => dir.createEl("option", { value: v, text: t }));
    dir.value = cur?.dir ?? "";
    const inputs = (["over", "ok", "warn"] as const).map((k) => {
      const wrap = row.createSpan({ cls: "pd-se-status-in" });
      wrap.createSpan({ text: { over: vt("Vượt"), ok: vt("Tốt"), warn: vt("Cảnh báo") }[k] + (k === "over" ? vt(" (tuỳ chọn)") : "") });
      const el = wrap.createEl("input", { type: "number", attr: { step: "any" } });
      el.value = cur?.[k] === undefined ? "" : String(cur[k]);
      return [k, el] as const;
    });
    const commit = () => {
      if (!dir.value) return this.setFieldAttr(key, "status", undefined);
      const raw: Record<string, unknown> = { dir: dir.value };
      for (const [k, el] of inputs) if (el.value !== "") raw[k] = Number(el.value);
      const parsed = parseStatusScale(raw);
      if (parsed) this.setFieldAttr(key, "status", parsed);
      else new Notice(vt("Ngưỡng chưa hợp lệ: cần \"Tốt\" và \"Cảnh báo\", và thứ tự đúng hướng (cao→thấp khi càng cao càng tốt)."));
    };
    dir.onchange = commit;
    inputs.forEach(([, el]) => (el.onchange = commit));
    row.createDiv({ cls: "pd-ap-hint", text: vt("Mức: vượt · tốt · cảnh báo · xấu (xấu = dưới ngưỡng cảnh báo).") });
  }

  /** #65 — quy tắc định dạng có điều kiện của Field: mọi widget dùng Field này tô cùng quy tắc (widget ghi đè được). */
  private renderRulesRow(host: HTMLElement, key: string, cur: CondRule[] | undefined): void {
    const row = host.createDiv({ cls: "pd-se-status pd-se-rules" });
    row.createSpan({ cls: "pd-se-status-lbl", text: vt("Định dạng có điều kiện") });
    // Chỉ lưu phần hợp lệ; hàng gõ dở nằm trong bộ sửa tới khi đủ, đóng/mở lại thì chỉ còn phần đã lưu.
    renderCondRulesEditor(row.createDiv(), cur ?? [], (rules) => {
      const valid = parseCondRules(rules);
      this.draft = setFieldOverrideAttr(this.draft, key, "rules", valid.length ? valid : undefined);
      const n = this.changeCount(); // không vẽ lại cả bảng: ô đang gõ giữ con trỏ
      this.countEl?.setText(n ? vt("{n} thay đổi", { n }) : "");
    });
  }

  /** Một ô của bảng: tô theo nguồn gốc (ghi đè = accent), badge nhỏ (AC3) + nút bỏ ghi đè hiện khi rê (AC8). */
  private td(row: HTMLElement, col: string, source: ProvenanceSource | null, onReset?: () => void, changed = false): HTMLElement {
    const cell = row.createDiv({ cls: `pd-se-td is-${source ?? "na"}`, attr: { "data-col": col } });
    if (changed) cell.addClass("is-chg");
    if (!source) {
      cell.createSpan({ cls: "pd-se-na", text: "—" });
      return cell;
    }
    const ctl = cell.createDiv({ cls: "pd-se-ctl" });
    const meta = cell.createDiv({ cls: "pd-se-prov" });
    // Ô trơn = mặc định/suy từ dữ liệu: không badge cho đỡ rối; chỉ Ghi đè + Từ kho công bố hiện nhãn.
    if (source === "override" || source === "published") meta.createSpan({ cls: `pd-se-badge is-${source}`, text: PROVENANCE_LABEL[source] });
    else meta.setAttribute("title", PROVENANCE_LABEL[source]);
    if (changed) meta.createSpan({ cls: "pd-se-dot", attr: { title: vt("Sửa chưa lưu") } });
    if (source === "override" && onReset) {
      const reset = meta.createEl("button", { cls: "pd-se-reset", attr: { "aria-label": vt("Bỏ ghi đè"), title: vt("Bỏ ghi đè") } });
      setIcon(reset, "rotate-ccw");
      reset.onclick = onReset;
    }
    return ctl;
  }

  /** AC2 — ô "Nhãn"/"Đơn vị": input văn bản thường, KHÔNG ô JSON thô. Xoá trắng = bỏ ghi đè. */
  private textCell(row: HTMLElement, col: "label" | "unit", key: string, val: ValueWithProvenance<string | undefined>): void {
    const ctl = this.td(row, col, val.source, () => this.setFieldAttr(key, col, undefined), this.isChanged(key, col));
    const inp = ctl.createEl("input", { cls: "pd-se-in", attr: { type: "text", placeholder: "—" } });
    inp.value = val.value ?? "";
    inp.addEventListener("change", () => this.setFieldAttr(key, col, inp.value.trim() === "" ? undefined : inp.value));
  }

  /** AC2 — ô dropdown giá trị hợp lệ. `opts` = [giá trị, chữ, lý do mờ?]; giá trị "" = bỏ ghi đè. */
  private selectCell(host: HTMLElement, current: string, opts: [string, string, string?][], onChange: (v: string) => void): void {
    const sel = host.createEl("select", { cls: "pd-se-in dropdown" });
    for (const [value, text, reason] of opts) {
      const o = sel.createEl("option", { value, text });
      if (reason) {
        o.disabled = true;
        o.setAttribute("title", reason);
      }
    }
    sel.value = current;
    sel.addEventListener("change", () => onChange(sel.value));
  }

  /** Giá trị số mẫu đầu tiên của Field để ô Định dạng số hiện chính dữ liệu thật. */
  private sampleNumber(key: string): number {
    for (const it of this.items) {
      const v = it.properties[key];
      if (typeof v === "number" && Number.isFinite(v)) return v;
    }
    return 12345;
  }

  /** 2–3 giá trị mẫu của Field từ dữ liệu thật; Chỉ số in bằng chính formatter đang dùng. */
  private sampleText(f: FieldSpecWithProvenance): string {
    const out: string[] = [];
    for (const it of this.items) {
      const v = it.properties[f.key];
      if (v === undefined || v === null || v === "") continue;
      out.push(typeof v === "number" && f.role.value === "measure" ? formatWith(f.numberFormat.value, v, f.unit.value) : `${v as string}`);
      if (out.length >= SAMPLE_COUNT) break;
    }
    return out.join(" · ");
  }

  /** Một hàng = một Field, đủ 7 ô; Phương diện không có Đơn vị/Gộp/Định dạng số → gạch mờ. */
  private renderRow(table: HTMLElement, f: FieldSpecWithProvenance): void {
    const k = f.key;
    const isMeasure = f.role.value === "measure";
    const row = table.createDiv({ cls: "pd-se-tr", attr: { "data-key": k } });
    if (this.selected.has(k)) row.addClass("is-sel");
    this.checkbox(row.createDiv({ cls: "pd-se-td pd-se-ck" }), this.selected.has(k), vt("Chọn {k}", { k }), (on) => this.toggleSelect([k], on));
    // Ô tên: khe icon cố định · chữ (tên + mẫu) · khe phải cho nút ngưỡng — cùng khuôn ở mọi hàng để chữ thẳng hàng.
    const name = row.createDiv({ cls: "pd-se-td pd-se-name", attr: { "data-col": "key" } });
    setIcon(name.createSpan({ cls: "pd-se-ticon", attr: { title: TYPE_LABEL[f.type.value] } }), TYPE_ICON[f.type.value]);
    const nm = name.createSpan({ cls: "pd-se-nm" });
    nm.createSpan({ cls: "pd-se-key", text: k });
    nm.createSpan({ cls: "pd-se-sample", text: this.sampleText(f) });
    const slot = name.createSpan({ cls: "pd-se-nameslot" });
    // #65 — mọi Field mở được Định dạng có điều kiện; Chỉ số có thêm ngưỡng Trạng thái.
    const open = this.openStatus === k;
    const expLabel = isMeasure ? vt("Ngưỡng trạng thái và định dạng có điều kiện") : vt("Định dạng có điều kiện");
    const exp = slot.createEl("button", { cls: "pd-se-reset pd-se-exp", attr: { "aria-label": expLabel, title: expLabel, "aria-expanded": String(open) } });
    setIcon(exp, open ? "chevron-down" : "chevron-up");
    exp.onclick = () => {
      this.openStatus = open ? undefined : k;
      this.paint();
    };
    const renderSub = () => {
      if (!open) return;
      const subEl = table.createDiv({ cls: "pd-se-sub" });
      if (isMeasure) this.renderStatusRow(subEl, k, f.status.value);
      this.renderRulesRow(subEl, k, f.rules.value);
    };

    this.textCell(row, "label", k, f.label);
    this.selectCell(this.td(row, "role", f.role.source, () => this.setFieldAttr(k, "role", undefined), this.isChanged(k, "role")), f.role.value,
      ROLE_OPTIONS.map((o) => [o, ROLE_LABEL[o]]), (v) => this.setFieldAttr(k, "role", v as FieldSpec["role"]));
    this.selectCell(this.td(row, "type", f.type.source, () => this.setFieldAttr(k, "type", undefined), this.isChanged(k, "type")), f.type.value,
      TYPE_OPTIONS.map((o) => [o, TYPE_LABEL[o]]), (v) => this.setFieldAttr(k, "type", v as PropType));
    if (!isMeasure) {
      for (const col of ["unit", "defaultAgg", "numberFormat"]) this.td(row, col, null);
      renderSub();
      return;
    }
    this.textCell(row, "unit", k, f.unit);
    // AC2 — Gộp LỌC qua aggsFor(type): cấm phép vô nghĩa (vd SUM trên chữ).
    const allowed = aggsFor(f.type.value);
    this.selectCell(this.td(row, "defaultAgg", f.defaultAgg.source, () => this.setFieldAttr(k, "defaultAgg", undefined), this.isChanged(k, "defaultAgg")),
      f.defaultAgg.value && allowed.includes(f.defaultAgg.value) ? f.defaultAgg.value : "",
      [["", vt("Chưa đặt")], ...allowed.map((a): [string, string] => [a, AGG_LABEL[a]])],
      (v) => this.setFieldAttr(k, "defaultAgg", v === "" ? undefined : (v as MeasureAgg)));
    // #35 — tên kiểu + giá trị mẫu của chính Field; kiểu không hợp đơn vị mờ kèm lý do.
    const unit = f.unit.value;
    const n = this.sampleNumber(k);
    this.selectCell(this.td(row, "numberFormat", f.numberFormat.source, () => this.setFieldAttr(k, "numberFormat", undefined), this.isChanged(k, "numberFormat")),
      f.numberFormat.value ?? "",
      [["", vt("Tự động · {v0}", { v0: formatWith(undefined, n, unit) })], ...NUMBER_FORMATS.map((kind): [string, string, string?] => {
        const reason = formatIncompatReason(kind, unit);
        return [kind, `${NUMBER_FORMAT_LABEL[kind]} · ${reason ?? formatNumber(n, kind, unit)}`, reason];
      })],
      (v) => this.setFieldAttr(k, "numberFormat", v === "" ? undefined : (v as NumberFormatKind)));
    renderSub();
  }

  /** Số thuộc tính khác bản đã lưu — hiện ở chân "N thay đổi". */
  private changeCount(): number {
    const byKey = (s: PartialEntitySchema) => new Map((s.fields ?? []).map((f) => [f.key, f as Record<string, unknown>]));
    const a = byKey(this.baseline);
    const b = byKey(this.draft);
    let n = this.baseline.family === this.draft.family ? 0 : 1;
    for (const key of new Set([...a.keys(), ...b.keys()])) {
      const fa = a.get(key) ?? {};
      const fb = b.get(key) ?? {};
      for (const attr of new Set([...Object.keys(fa), ...Object.keys(fb)]))
        if (attr !== "key" && JSON.stringify(fa[attr]) !== JSON.stringify(fb[attr])) n++;
    }
    return n;
  }

  private paint(): void {
    const host = this.bodyEl;
    host.empty();

    const read = this.readSchema();
    if (read.status === "loading") host.createDiv({ cls: "pd-config-hint", text: vt("Đang tải…") });
    if (read.error) {
      // AC7 — không chặn màn hình, chỉ báo: schema vẫn hoà được từ 2 nhánh còn lại (override + suy).
      host.createDiv({ cls: "pd-config-hint is-err", text: vt("Không đọc được nguồn (vẫn sửa được): {error}", { error: read.error }) });
    }

    // S17.5 (AD-12 R5, AC1/AC3, sửa sau review) — HAI nhánh BỔ SUNG nhau, gộp chung một banner:
    //   - "warehouse" (this.warehouseDrift, tính 1 lần ở loadSource()) — kho có TỰ ĐỔI so với lần
    //     đọc trước không, KHÔNG phụ thuộc override — bắt đúng ca CHÍNH của story.
    //   - "override" (tính lại mỗi paint vì phản ứng theo `this.draft` đang sửa) — ghi đè của
    //     người dùng (`this.draft`) có còn khớp `this.published` không (AC5, có thể là cố ý).
    // `published == null` → cả hai đều [] (AC4, kho không công bố schema là BÌNH THƯỜNG).
    const overrideDrift = diffEntitySchema(this.draft, read.published, "override");
    const drift = [...this.warehouseDrift, ...overrideDrift];
    if (drift.length) {
      const driftBox = host.createDiv({ cls: "pd-se-drift" });
      drift.forEach((d) => {
        driftBox.createDiv({ cls: `pd-se-drift-item is-${d.kind}`, text: describeDrift(d) });
      });
    }
    // AC6 — chỉ bắn Notice cho lệch CHƯA từng báo trong phiên mở modal này.
    const newDrift = filterUnseenDrift(drift, this.notifiedDrift);
    if (newDrift.length) {
      new Notice(vt("Entity \"{name}\": {length} field lệch schema với kho — xem chi tiết bên dưới.", { name: this.collection.name, length: newDrift.length }));
      newDrift.forEach((d) => this.notifiedDrift.add(driftSignature(d)));
    }

    // AC3 — hoà CÓ PROVENANCE (readWithProvenance), không phải bản thường (mất dấu vết nguồn).
    const schema = read.schema;

    // AC5 — family sửa được ở đây.
    const famRow = host.createDiv({ cls: "pd-se-family" });
    famRow.createDiv({ cls: "pd-se-cell-lbl", text: "Family" });
    const famCtl = this.td(famRow, "family", schema.family.source, () => {
      this.draft = setFamilyOverride(this.draft, undefined);
      this.paint();
    });
    this.selectCell(famCtl, schema.family.value, (["document", "fact"] as const).map((o) => [o, FAMILY_LABEL[o]]), (v) => {
      this.draft = setFamilyOverride(this.draft, v as "document" | "fact");
      this.paint();
    });

    this.roleOf = new Map(schema.fields.map((f) => [f.key, f.role.value]));
    this.kindEl?.setText(vt("Mỗi Field một hàng · chọn nhiều hàng để sửa cùng lúc · {v0} · {length} Field", { v0: this.sourceText(), length: schema.fields.length }));
    const overridden = (f: FieldSpecWithProvenance) => PROV_ATTRS.some((a) => f[a].source === "override");
    const pass: Record<SeFilter, (f: FieldSpecWithProvenance) => boolean> = {
      all: () => true, measure: (f) => f.role.value === "measure", dimension: (f) => f.role.value === "dimension", override: overridden,
    };
    this.segEl.empty();
    for (const [id, text] of FILTERS) {
      const b = this.segEl.createEl("button", { cls: "pd-cfgx-segb" + (this.filter === id ? " is-on" : ""), text });
      b.createEl("small", { text: String(schema.fields.filter(pass[id]).length) });
      b.onclick = () => {
        this.filter = id;
        this.paint();
      };
    }
    const visible = schema.fields.filter((f) => pass[this.filter](f) && (!this.query || `${f.key} ${f.label.value ?? ""}`.toLowerCase().includes(this.query)));
    this.renderBulkBar(host);

    // Bảng: mỗi Field một hàng (sửa hàng loạt), Phương diện trước Chỉ số; cuộn ngang trong modal khi hẹp.
    if (!schema.fields.length) {
      host.createDiv({ cls: "pd-config-hint", text: vt("Chưa có field nào.") });
    } else {
      const wrap = host.createDiv({ cls: "pd-se-scroll" });
      const table = wrap.createDiv({ cls: "pd-se-table", attr: { role: "table" } });
      const head = table.createDiv({ cls: "pd-se-thead" });
      const allKeys = visible.map((f) => f.key);
      this.checkbox(head.createDiv({ cls: "pd-se-th pd-se-ck" }), allKeys.length > 0 && allKeys.every((k) => this.selected.has(k)), vt("Chọn tất cả"), (on) => this.toggleSelect(allKeys, on));
      [vt("Tên · mẫu"), vt("Nhãn"), vt("Vai trò"), vt("Kiểu"), vt("Đơn vị"), vt("Gộp"), vt("Định dạng số")].forEach((h) => head.createDiv({ cls: "pd-se-th", text: h }));
      for (const [role, title] of [["dimension", vt("Phương diện")], ["measure", vt("Chỉ số")]] as const) {
        const group = visible.filter((f) => f.role.value === role);
        if (!group.length) continue;
        const keys = group.map((f) => f.key);
        const gh = table.createDiv({ cls: "pd-se-group" });
        this.checkbox(gh, keys.every((k) => this.selected.has(k)), vt("Chọn cả nhóm {title}", { title }), (on) => this.toggleSelect(keys, on));
        gh.createSpan({ text: `${title} · ${group.length}` });
        group.forEach((f) => this.renderRow(table, f));
      }
      if (!visible.length) table.createDiv({ cls: "pd-se-group", text: vt("Không có Field khớp.") });
    }
    const n = this.changeCount();
    this.countEl?.setText(n ? vt("{n} thay đổi", { n }) : "");
  }

  /** Thanh khi đã chọn hàng: đếm, nhắc cột chỉ áp cho Chỉ số, Bỏ ghi đè cả loạt, Bỏ chọn. */
  private renderBulkBar(host: HTMLElement): void {
    const sel = [...this.selected].filter((k) => this.roleOf.has(k));
    if (!sel.length) return;
    const bar = host.createDiv({ cls: "pd-se-bulk" });
    bar.createEl("b", { text: vt("{length} Field đã chọn", { length: sel.length }) });
    const nMeasure = sel.filter((k) => this.roleOf.get(k) === "measure").length;
    bar.createSpan({ cls: "pd-se-bulk-hint", text: sel.length > 1
      ? vt("Sửa một ô sẽ áp cùng cột cho mọi hàng đã chọn") + (nMeasure && nMeasure < sel.length ? vt(" · Đơn vị, Gộp, Định dạng chỉ áp cho {nMeasure} Chỉ số", { nMeasure }) : "")
      : vt("Chọn thêm hàng để sửa cùng lúc") });
    bar.createDiv({ cls: "pd-cfgx-sp" });
    bar.createEl("button", { cls: "pd-cfgx-btn", text: vt("Bỏ ghi đè") }).onclick = () => {
      const drop = new Set(sel);
      this.draft = { ...this.draft, fields: (this.draft.fields ?? []).filter((f) => !drop.has(f.key)) };
      this.paint();
    };
    bar.createEl("button", { cls: "pd-cfgx-btn", text: vt("Bỏ chọn") }).onclick = () => this.toggleSelect(sel, false);
  }

  private renderFooter(host: HTMLElement): void {
    const footer = host.createDiv({ cls: "pd-cfgx-ft" });
    footer.createEl("button", { text: vt("Huỷ"), cls: "pd-cfgx-btn" }).onclick = () => this.close();
    footer.createDiv({ cls: "pd-cfgx-sp" });
    this.countEl = footer.createSpan({ cls: "pd-se-count" });
    const saveBtn = footer.createEl("button", { text: vt("Lưu"), cls: "pd-cfgx-btn is-primary" });
    saveBtn.onclick = async () => {
      const ok = await this.onSave(this.collection.id, this.draft);
      if (ok) {
        this.baseline = this.draft;
        this.paint();
        new Notice(vt("Đã lưu schema"));
      } else new Notice(vt("Không lưu được schema"));
    };
  }
}
