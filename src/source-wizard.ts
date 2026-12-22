import { AbstractInputSuggest, App, Notice, TFile, TFolder, setIcon } from "obsidian";
import { PdModal } from "./pd-modal";
import { CollectionService } from "./data/collection-service";
import { dataviewAdapter } from "./data/dataview";
import { selectInput, textareaInput, textInput } from "./config-field-kit";
import { CONNECTION_TYPES, ConnectionType, acceptsConnection, visibleResourceFields } from "./data/connection-types";
import { CollectionItem, DataSourceDef, DataSourceKind } from "./data/source-types";
import type { Connection } from "./types";
import { apiJsonBlocked, apiJsonSource, newApiJsonDraft, renderApiJsonStep2, renderApiJsonStep3, rowsBlocked, type ApiJsonDraft } from "./apijson-wizard";
import { jsonFileName, jsonFileSource, newJsonFileDraft, renderJsonFileStep2, renderJsonFileStep3, type JsonFileDraft } from "./jsonfile-wizard";
import { vt } from "./i18n";

/** Bản nháp cấu hình wizard — gom mọi field của mọi kind. */
interface WizardDraft {
  kind: DataSourceKind;
  folder: string;
  recursive: boolean;
  tag: string;
  includeChildren: boolean;
  property: string;
  equals: string;
  propFolder: string;
  basesFile: string;
  csvFile: string;
  mdtableFile: string;
  dataviewQuery: string;
  /** Nguồn task: note/thư mục giới hạn (trống = toàn vault) + trạng thái việc. */
  taskPath: string;
  taskStatus: "open" | "done" | "any";
  /** Nguồn tệp trong vault: thu hẹp theo thư mục (trống = toàn vault). */
  vaultFolder: string;
  /** Remote (AD-9, generic theo ConnectionType): connection đã chọn + resource-selector (tableId/viewId…). */
  remoteConnectionId: string;
  remoteResource: Record<string, string>;
  /** AD-12 R6 — nhãn người-đọc-được của resource đã CHỌN qua dropdown (vd "Base A › Tasks").
   *  Rỗng nếu người dùng gõ tay ID (không đi qua picker) → autoName() rơi về tableName/tableId. */
  remoteResourceLabel: string;
  /** #79 — bước 2 của nguồn API JSON (Đường dẫn, Mảng dòng, Tham số ngày). */
  apijson?: ApiJsonDraft;
  /** #79 — bước 2 của nguồn Tệp JSON (File .json, Mảng dòng). */
  jsonfile?: JsonFileDraft;
  name: string;
}

/** Metadata thẻ chọn loại nguồn ở bước 1. */
interface SourceCard {
  kind: DataSourceKind;
  icon: string;
  name: string;
  desc: string;
}

const NATIVE_SOURCE_CARDS: SourceCard[] = [
  { kind: "folder", icon: "folder", name: vt("Thư mục"), desc: vt("Note trong một thư mục") },
  { kind: "tag", icon: "tag", name: "Tag", desc: vt("Note theo #tag") },
  { kind: "property", icon: "hash", name: "Property", desc: vt("Theo frontmatter") },
  { kind: "task", icon: "square-check", name: vt("Việc (task)"), desc: vt("Dòng - [ ] trong note, đọc cả token Pie Tasks") },
  { kind: "bases", icon: "file", name: "File .base", desc: vt("Bảng từ Bases") },
  { kind: "csv", icon: "file-spreadsheet", name: "File CSV", desc: vt("Các hàng của 1 file .csv") },
  { kind: "jsonfile", icon: "file-json", name: vt("Tệp JSON"), desc: vt("Các phần tử của một mảng trong 1 file .json") },
  { kind: "mdtable", icon: "table", name: vt("Bảng Markdown"), desc: vt("Các hàng của bảng đầu tiên trong 1 file .md") },
  { kind: "vaultfile", icon: "files", name: vt("Tệp trong vault"), desc: vt("Mỗi tệp một dòng: tên, thư mục, ngày sửa, tag") },
  { kind: "dataview", icon: "code", name: "Dataview", desc: vt("Truy vấn DQL") },
];

/** Thẻ chọn nguồn = 5 loại native + mỗi ConnectionType đã đăng ký (AD-9) — thêm nguồn mới KHÔNG sửa file này. */
export const SOURCE_CARDS: SourceCard[] = [
  ...NATIVE_SOURCE_CARDS,
  // Chỉ loại NGUỒN (có adapter): loại kết nối tài khoản như "google" không tự đọc dữ liệu — chọn nó thì "chưa khả dụng".
  ...CONNECTION_TYPES.filter((ct) => !!ct.makeAdapter).map(
    (ct): SourceCard => ({
      kind: ct.type as DataSourceKind,
      icon: ct.icon || "database",
      name: ct.label,
      desc: vt("Bảng {label} (remote — cấu hình kết nối ở Settings › Pie Dashboard)", { label: ct.label }),
    })
  ),
];

/** Suy ra `DataSourceDef` từ bản nháp theo kind đang chọn. */
export function buildSource(d: WizardDraft): DataSourceDef {
  if (d.kind === "apijson") return apiJsonSource(d.remoteConnectionId.trim(), d.apijson ?? newApiJsonDraft());
  const remoteType = CONNECTION_TYPES.find((t) => t.type === d.kind);
  if (remoteType) {
    return {
      kind: d.kind,
      connectionId: d.remoteConnectionId.trim(),
      ...d.remoteResource,
    } as DataSourceDef;
  }
  switch (d.kind) {
    case "folder":
      return { kind: "folder", path: d.folder.trim(), recursive: d.recursive };
    case "tag":
      return { kind: "tag", tag: d.tag.trim().replace(/^#/, ""), includeChildren: d.includeChildren };
    case "property":
      return {
        kind: "property",
        property: d.property.trim() || "type",
        equals: d.equals.trim() || undefined,
        folder: d.propFolder.trim() || undefined,
      };
    case "task": {
      const path = d.taskPath.trim();
      return path ? { kind: "task", path, status: d.taskStatus } : { kind: "task", status: d.taskStatus };
    }
    case "bases":
      return { kind: "bases", file: d.basesFile.trim() };
    case "csv":
      return { kind: "csv", file: d.csvFile.trim() };
    case "mdtable":
      return { kind: "mdtable", file: d.mdtableFile.trim() };
    case "jsonfile":
      return jsonFileSource(d.jsonfile ?? newJsonFileDraft());
    case "vaultfile": {
      const folder = d.vaultFolder.trim();
      return folder ? { kind: "vaultfile", folder } : { kind: "vaultfile" };
    }
    case "dataview":
      return { kind: "dataview", query: d.dataviewQuery.trim() };
    default:
      return { kind: "folder", path: "" };
  }
}

/** Tên nguồn gợi ý theo cấu hình (dùng khi user để trống ô tên). */
export function autoName(d: WizardDraft): string {
  const remoteType = CONNECTION_TYPES.find((t) => t.type === d.kind);
  if (remoteType) {
    // AD-12 R6 — nhãn từ resource picker (vd "Base A › Tasks") ưu tiên trước tableName/tableId
    // thô, vì tableId một mình vô nghĩa với người dùng ("t1"); giữ label = giữ được thứ picker
    // đã đọc từ server thay vì để tên Entity rơi về id nội bộ.
    return d.remoteResourceLabel || d.remoteResource.tableName || d.remoteResource.tableId || remoteType.label;
  }
  switch (d.kind) {
    case "folder":
      return d.folder.trim().split("/").filter(Boolean).pop() || vt("Thư mục");
    case "tag":
      return "#" + (d.tag.trim().replace(/^#/, "") || "tag");
    case "property":
      return (d.property.trim() || "property") + (d.equals.trim() ? ` = ${d.equals.trim()}` : "");
    case "task": {
      const last = d.taskPath.trim().split("/").filter(Boolean).pop()?.replace(/\.md$/, "");
      return last ? vt("Việc · {last}", { last }) : vt("Việc");
    }
    case "bases":
      return (d.basesFile.trim().split("/").pop() || "Bases").replace(/\.base$/, "");
    case "csv":
      return (d.csvFile.trim().split("/").pop() || "CSV").replace(/\.csv$/, "");
    case "mdtable":
      return (d.mdtableFile.trim().split("/").pop() || vt("Bảng Markdown")).replace(/\.md$/, "");
    case "jsonfile":
      return jsonFileName(d.jsonfile ?? newJsonFileDraft());
    case "vaultfile": {
      const last = d.vaultFolder.trim().split("/").filter(Boolean).pop();
      return last ? vt("Tệp · {last}", { last }) : vt("Tệp trong vault");
    }
    case "dataview":
      return "Dataview";
    default:
      return vt("Nguồn");
  }
}

/** Định dạng gọn giá trị property cho bảng preview. */
function formatVal(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  const s = Array.isArray(v) ? v.join(", ") : `${v as string}`;
  return s.length > 40 ? s.slice(0, 39) + "…" : s;
}

/** Gợi ý đường dẫn từ danh sách (folder hoặc file .base). */
class PathSuggest extends AbstractInputSuggest<string> {
  constructor(app: App, input: HTMLInputElement, private paths: string[], private onPick: (v: string) => void) {
    super(app, input);
  }
  getSuggestions(query: string): string[] {
    const q = query.toLowerCase();
    return this.paths.filter((p) => p.toLowerCase().includes(q)).slice(0, 20);
  }
  renderSuggestion(value: string, el: HTMLElement): void {
    el.setText(value || "/");
  }
  selectSuggestion(value: string): void {
    this.setValue(value);
    this.onPick(value);
    this.close();
  }
}

/**
 * Wizard 3 bước chọn nguồn dữ liệu: Loại nguồn → Cấu hình → Xem trước.
 * Preview đọc dữ liệu qua `CollectionService` (không tự query vault).
 */
export class SourceWizardModal extends PdModal {
  private step: 1 | 2 | 3 = 1;
  private draft: WizardDraft = {
    kind: "folder",
    folder: "",
    recursive: true,
    tag: "",
    includeChildren: true,
    property: "type",
    equals: "",
    propFolder: "",
    basesFile: "",
    csvFile: "",
    mdtableFile: "",
    dataviewQuery: "",
    taskPath: "",
    taskStatus: "any",
    vaultFolder: "",
    remoteConnectionId: "",
    remoteResource: {},
    remoteResourceLabel: "",
    apijson: newApiJsonDraft(),
    jsonfile: newJsonFileDraft(),
    name: "",
  };
  private stepsEl!: HTMLElement;
  private bodyEl!: HTMLElement;
  private footEl!: HTMLElement;
  private cancelled = false;
  private previewToken = 0;
  /** Nút chính của footer + cờ chặn (API JSON: Mảng dòng sai / xem trước lỗi). */
  private primaryEl?: HTMLButtonElement;
  private blocked = false;
  private setBlocked = (b: boolean): void => {
    this.blocked = b;
    if (this.primaryEl) this.primaryEl.disabled = b;
  };

  constructor(
    app: App,
    private data: CollectionService,
    private onDone: (source: DataSourceDef, name: string) => void | Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal", "pd-sw-modal");
    const head = contentEl.createDiv("pd-sw-h");
    setIcon(head.createSpan(), "database");
    head.createEl("b", { text: vt("Kết nối nguồn dữ liệu") });
    this.stepsEl = contentEl.createDiv("pd-sw-steps");
    this.bodyEl = contentEl.createDiv("pd-sw-body");
    this.footEl = contentEl.createDiv("pd-sw-foot");
    this.renderStep();
  }

  onClose(): void {
    this.cancelled = true;
    this.contentEl.empty();
  }

  /** Thanh chỉ bước "1 Loại nguồn → 2 Cấu hình → 3 Xem trước". */
  private renderSteps(): void {
    this.stepsEl.empty();
    const labels: [number, string][] = [
      [1, vt("Loại nguồn")],
      [2, vt("Cấu hình")],
      [3, vt("Xem trước")],
    ];
    labels.forEach(([n, lbl], i) => {
      const cls = this.step === n ? "on" : this.step > n ? "done" : "";
      const st = this.stepsEl.createDiv(`pd-sw-step ${cls}`);
      const num = st.createSpan("n");
      if (this.step > n) setIcon(num, "check");
      else num.setText(String(n));
      st.createSpan({ text: lbl });
      if (i < labels.length - 1) setIcon(this.stepsEl.createSpan("pd-sw-arrow"), "chevron-right");
    });
  }

  /** Vẽ lại thanh bước + body + footer theo bước hiện tại. */
  private renderStep(): void {
    this.renderSteps();
    this.bodyEl.empty();
    this.footEl.empty();
    this.primaryEl = undefined;
    this.blocked = false;
    if (this.step === 1) this.renderStep1();
    else if (this.step === 2) this.renderStep2();
    else this.renderStep3();
    this.renderFooter();
  }

  /** Bước 1 — lưới thẻ chọn loại nguồn (Dataview mờ nếu chưa cài). */
  private renderStep1(): void {
    this.bodyEl.createDiv("pd-sw-hint").setText(vt("Chọn nơi widget lấy dữ liệu: trong vault hoặc một kho ngoài của bạn."));
    const grid = this.bodyEl.createDiv("pd-sw-grid");
    const dvOn = dataviewAdapter.isAvailable(this.app);
    SOURCE_CARDS.forEach((c) => {
      const disabled = c.kind === "dataview" && !dvOn;
      const card = grid.createDiv(
        `pd-sw-card${this.draft.kind === c.kind ? " on" : ""}${disabled ? " disabled" : ""}`
      );
      setIcon(card.createSpan(), c.icon);
      card.createEl("b", { text: c.name });
      card.createSpan({ text: c.desc });
      if (disabled) card.createSpan({ cls: "pd-sw-need", text: vt("⚠ Cần cài & bật plugin Dataview") });
      else
        card.addEventListener("click", () => {
          this.draft.kind = c.kind;
          this.renderStep();
        });
    });
  }

  /** Bước 2 — form cấu hình theo kind + ô tên nguồn. */
  private renderStep2(): void {
    const k = this.draft.kind;
    const remoteType = CONNECTION_TYPES.find((t) => t.type === k);
    if (k === "apijson") this.renderApiJsonFields();
    else if (remoteType) this.renderRemoteFields(remoteType);
    else if (k === "folder") this.renderFolderFields();
    else if (k === "tag") this.renderTagFields();
    else if (k === "property") this.renderPropertyFields();
    else if (k === "task") this.renderTaskFields();
    else if (k === "bases") this.renderBasesField();
    else if (k === "csv") this.renderCsvField();
    else if (k === "mdtable") this.renderMdtableField();
    else if (k === "jsonfile") this.renderJsonFileFields();
    else if (k === "vaultfile") this.renderVaultFileField();
    else this.renderDataviewField();

    const f = this.field(vt("Tên nguồn"));
    f.input.value = this.draft.name;
    f.input.placeholder = autoName(this.draft);
    f.input.addEventListener("input", () => (this.draft.name = f.input.value));
    this.nameInput = f.input;
  }
  private nameInput?: HTMLInputElement;

  /** #79 — bước 2 API JSON (apijson-wizard.ts); tên nguồn gợi ý "Kết nối › Mảng dòng". */
  private renderApiJsonFields(): void {
    const d = this.draft;
    const conns = this.data.getConnections().filter((c) => c.type === "apijson");
    if (!conns.some((c) => c.id === d.remoteConnectionId)) d.remoteConnectionId = conns[0]?.id ?? "";
    const draft = (d.apijson ??= newApiJsonDraft());
    const label = (): void => {
      const conn = conns.find((c) => c.id === d.remoteConnectionId);
      d.remoteResourceLabel = conn && draft.rowsPath.trim() ? `${conn.label} › ${draft.rowsPath.trim()}` : "";
      if (this.nameInput) this.nameInput.placeholder = autoName(d);
    };
    label();
    renderApiJsonStep2(this.bodyEl, {
      conns,
      connectionId: d.remoteConnectionId,
      resolve: (id) => this.data.resolveConnection(id),
      onConn: (id) => {
        d.remoteConnectionId = id;
        this.renderStep();
      },
      draft,
      setBlocked: this.setBlocked,
      onChange: label,
      rerender: () => this.renderStep(),
    });
  }

  private renderFolderFields(): void {
    const f = this.field(vt("Thư mục nguồn"));
    f.input.value = this.draft.folder;
    f.input.placeholder = "Projects/2025";
    new PathSuggest(this.app, f.input, this.folderPaths(), (v) => (this.draft.folder = v));
    f.input.addEventListener("input", () => (this.draft.folder = f.input.value));
    this.segToggle(vt("Bao gồm thư mục con"), this.draft.recursive, (v) => (this.draft.recursive = v));
  }

  private renderTagFields(): void {
    const f = this.field("Tag");
    f.input.value = this.draft.tag;
    f.input.placeholder = "#project";
    f.input.addEventListener("input", () => (this.draft.tag = f.input.value));
    this.segToggle(vt("Bao gồm tag con"), this.draft.includeChildren, (v) => (this.draft.includeChildren = v));
  }

  private renderPropertyFields(): void {
    const p = this.field("Property");
    p.input.value = this.draft.property;
    p.input.placeholder = "type";
    p.input.addEventListener("input", () => (this.draft.property = p.input.value));
    const eq = this.field(vt("Bằng giá trị (tuỳ chọn)"));
    eq.input.value = this.draft.equals;
    eq.input.placeholder = "project, lead, sop…";
    eq.input.addEventListener("input", () => (this.draft.equals = eq.input.value));
    const fo = this.field(vt("Giới hạn trong thư mục (tuỳ chọn)"));
    fo.input.value = this.draft.propFolder;
    new PathSuggest(this.app, fo.input, this.folderPaths(), (v) => (this.draft.propFolder = v));
    fo.input.addEventListener("input", () => (this.draft.propFolder = fo.input.value));
  }

  private renderTaskFields(): void {
    const f = this.field(vt("Trong note hoặc thư mục (trống = toàn vault)"));
    f.input.value = this.draft.taskPath;
    f.input.placeholder = vt("Projects/ hoặc Daily/2026-11-23.md");
    new PathSuggest(this.app, f.input, [...this.folderPaths(), ...this.mdtableFilePaths()], (v) => (this.draft.taskPath = v));
    f.input.addEventListener("input", () => (this.draft.taskPath = f.input.value));
    const wrap = this.bodyEl.createDiv("pd-sw-field");
    wrap.createEl("label", { text: vt("Trạng thái việc") });
    const sel = selectInput(wrap, {
      options: [
        { value: "any", label: vt("Tất cả") },
        { value: "open", label: vt("Chưa xong") },
        { value: "done", label: vt("Đã xong") },
      ],
      value: this.draft.taskStatus,
    });
    sel.addEventListener("change", () => (this.draft.taskStatus = sel.value as WizardDraft["taskStatus"]));
  }

  private renderBasesField(): void {
    const f = this.field("File .base");
    f.input.value = this.draft.basesFile;
    f.input.placeholder = "Dashboard Projects.base";
    new PathSuggest(this.app, f.input, this.baseFilePaths(), (v) => (this.draft.basesFile = v));
    f.input.addEventListener("input", () => (this.draft.basesFile = f.input.value));
  }

  private renderCsvField(): void {
    const f = this.field("File .csv");
    f.input.value = this.draft.csvFile;
    f.input.placeholder = "Data/quang-cao.csv";
    new PathSuggest(this.app, f.input, this.csvFilePaths(), (v) => (this.draft.csvFile = v));
    f.input.addEventListener("input", () => (this.draft.csvFile = f.input.value));
  }

  private renderMdtableField(): void {
    const f = this.field(vt("File .md chứa bảng"));
    f.input.value = this.draft.mdtableFile;
    f.input.placeholder = "Data/bao-cao.md";
    new PathSuggest(this.app, f.input, this.mdtableFilePaths(), (v) => (this.draft.mdtableFile = v));
    f.input.addEventListener("input", () => (this.draft.mdtableFile = f.input.value));
  }

  /** #79 — bước 2 Tệp JSON (jsonfile-wizard.ts); tên nguồn gợi ý "tên file › Mảng dòng". */
  private renderJsonFileFields(): void {
    renderJsonFileStep2(this.bodyEl, {
      app: this.app,
      draft: (this.draft.jsonfile ??= newJsonFileDraft()),
      suggest: (input, onPick) => void new PathSuggest(this.app, input, this.filePathsByExt("json"), onPick),
      setBlocked: this.setBlocked,
      onChange: () => {
        if (this.nameInput) this.nameInput.placeholder = autoName(this.draft);
      },
      rerender: () => this.renderStep(),
    });
  }

  private renderVaultFileField(): void {
    const f = this.field(vt("Trong thư mục (trống = toàn vault)"));
    f.input.value = this.draft.vaultFolder;
    f.input.placeholder = "Projects/";
    new PathSuggest(this.app, f.input, this.folderPaths(), (v) => (this.draft.vaultFolder = v));
    f.input.addEventListener("input", () => (this.draft.vaultFolder = f.input.value));
  }

  private renderDataviewField(): void {
    const wrap = this.bodyEl.createDiv("pd-sw-field");
    wrap.createEl("label", { text: vt("Truy vấn Dataview (nguồn pages)") });
    textareaInput(wrap, {
      value: this.draft.dataviewQuery,
      rows: 3,
      placeholder: '#project or "Folder"',
      onInput: (v) => (this.draft.dataviewQuery = v),
    });
  }

  /** Bước 2 cho kind remote (AD-9, generic): chọn connection đã cấu hình sẵn + resourceFields của ConnectionType. */
  private renderRemoteFields(ct: ConnectionType): void {
    const conns = this.data.getConnections().filter((c) => acceptsConnection(ct, c.type));
    if (conns.length === 0) {
      this.bodyEl
        .createDiv("pd-sw-hint")
        .setText(vt("Chưa có kết nối {label}. Vào Settings › Pie Dashboard thêm trước.", { label: ct.label }));
      return;
    }
    const wrap = this.bodyEl.createDiv("pd-sw-field");
    wrap.createEl("label", { text: vt("Kết nối") });
    if (!this.draft.remoteConnectionId) this.draft.remoteConnectionId = conns[0].id;
    const select = selectInput(wrap, { options: conns.map((c) => ({ value: c.id, label: c.label })), value: this.draft.remoteConnectionId });
    // Đổi kết nối → apiVersion có thể khác → bộ resourceFields hiện ra cũng khác ⇒ vẽ lại cả bước.
    select.addEventListener("change", () => {
      this.draft.remoteConnectionId = select.value;
      this.renderStep();
    });

    const conn = conns.find((c) => c.id === this.draft.remoteConnectionId) ?? conns[0];
    if (ct.listResources) this.renderResourcePicker(ct, conn);

    // CHỈ field hợp lệ với apiVersion của kết nối đang chọn (v2: tableId/viewId · v1: projectId/tableName).
    visibleResourceFields(ct, conn.config).forEach((spec) => {
      const f = this.field(spec.label);
      f.input.value = this.draft.remoteResource[spec.key] ?? (spec.default !== undefined ? String(spec.default) : "");
      if (spec.placeholder) f.input.placeholder = spec.placeholder;
      if (spec.type === "number") f.input.type = "number";
      f.input.addEventListener("input", () => {
        this.draft.remoteResource[spec.key] = f.input.value;
        this.draft.remoteResourceLabel = ""; // gõ tay đè lên lựa chọn picker → nhãn cũ không còn đúng
      });
    });
  }

  /**
   * Dropdown chọn bảng lấy thật từ server — khỏi đi copy Table ID từ URL.
   * Mọi nhánh hỏng (không hỗ trợ / token sai / mất mạng) đều KHÔNG chặn: ô nhập tay bên dưới
   * vẫn còn nguyên, người dùng luôn có đường đi tiếp.
   */
  private renderResourcePicker(ct: ConnectionType, conn: Connection): void {
    const wrap = this.bodyEl.createDiv("pd-sw-field");
    wrap.createEl("label", { text: vt("Chọn bảng") });
    const sel = selectInput(wrap, { options: [vt("Đang tải…")], value: vt("Đang tải…") });
    sel.disabled = true;
    const r = this.data.resolveConnection(conn.id);
    ct.listResources!({ config: r?.config ?? {}, secret: r?.secret })
      .then((opts) => {
        // Promise về muộn sau khi đã vẽ lại bước → element cũ đã lìa DOM, bỏ qua.
        if (this.cancelled || !sel.isConnected) return;
        if (!opts.length) return wrap.remove(); // không hỗ trợ picker → ẩn hẳn, chỉ còn nhập tay
        sel.empty();
        sel.createEl("option", { text: vt("— Chọn bảng —"), value: "" });
        opts.forEach((o, i) => sel.createEl("option", { text: o.label, value: String(i) }));
        sel.disabled = false;
        sel.addEventListener("change", () => {
          const picked = opts[Number(sel.value)];
          if (!picked) return;
          Object.assign(this.draft.remoteResource, picked.values);
          this.draft.remoteResourceLabel = picked.label; // AD-12 R6 — giữ nhãn cho autoName()
          this.renderStep(); // vẽ lại để ô Table ID hiện giá trị vừa điền (minh bạch, sửa tay được)
        });
      })
      .catch((e) => {
        if (this.cancelled || !sel.isConnected) return;
        wrap.remove();
        const err = this.bodyEl.createDiv("pd-sw-hint");
        err.addClass("is-err");
        err.setText(vt("Không lấy được danh sách bảng: {v0} — nhập ID tay bên dưới.", { v0: e instanceof Error ? e.message : String(e) }));
      });
  }

  /** Bước 3 — live preview qua CollectionService (limit 5). */
  private renderStep3(): void {
    if (this.draft.kind === "apijson") {
      const source = apiJsonSource(this.draft.remoteConnectionId.trim(), this.draft.apijson ?? newApiJsonDraft());
      const r = this.data.resolveConnection(this.draft.remoteConnectionId);
      void renderApiJsonStep3(this.bodyEl, { config: r?.config ?? {}, token: r?.secret, source, setBlocked: this.setBlocked });
      return;
    }
    if (this.draft.kind === "jsonfile") {
      void renderJsonFileStep3(this.bodyEl, { app: this.app, source: jsonFileSource(this.draft.jsonfile ?? newJsonFileDraft()), setBlocked: this.setBlocked });
      return;
    }
    const head = this.bodyEl.createDiv("pd-sw-pvhead");
    head.createEl("b", { text: "Live preview" });
    const cnt = head.createSpan("pd-sw-cnt");
    const area = this.bodyEl.createDiv("pd-sw-pvarea");
    area.createDiv("pd-sw-loading").setText(vt("Đang tải xem trước…"));
    void this.runPreview(cnt, area);
  }

  private async runPreview(cnt: HTMLElement, area: HTMLElement): Promise<void> {
    const token = ++this.previewToken;
    const source = buildSource(this.draft);
    try {
      const items = await this.data.load(source, { limit: 5 }, { view: "list" });
      if (this.cancelled || token !== this.previewToken) return;
      this.renderPreviewResult(cnt, area, items);
    } catch (e) {
      if (this.cancelled || token !== this.previewToken) return;
      cnt.setText(vt("Lỗi"));
      cnt.addClass("is-err");
      area.empty();
      const st = area.createDiv("pd-sw-state err");
      setIcon(st.createSpan(), "alert-triangle");
      st.createEl("b", { text: vt("Không đọc được nguồn") });
      st.createSpan({ text: e instanceof Error ? e.message : String(e) });
    }
  }

  private renderPreviewResult(cnt: HTMLElement, area: HTMLElement, items: CollectionItem[]): void {
    area.empty();
    if (items.length === 0) {
      cnt.setText("0 item");
      const st = area.createDiv("pd-sw-state empty");
      setIcon(st.createSpan(), "inbox");
      st.createEl("b", { text: vt("Không có note nào khớp") });
      st.createSpan({ text: vt("Kiểm tra lại cấu hình hoặc bớt điều kiện lọc.") });
      return;
    }
    cnt.setText(items.length >= 5 ? vt("Xem trước 5 item đầu") : vt("{length} item khớp", { length: items.length }));
    const propKeys = Object.keys(items[0].properties).slice(0, 2);
    const tbl = area.createEl("table", { cls: "pd-sw-tbl" });
    const hr = tbl.createEl("tr");
    hr.createEl("th", { text: "Note" });
    propKeys.forEach((p) => hr.createEl("th", { text: p }));
    items.forEach((it) => {
      const tr = tbl.createEl("tr");
      tr.createEl("td", { text: it.title || vt("(không tên)") });
      propKeys.forEach((p) => tr.createEl("td", { text: formatVal(it.properties[p]) }));
    });
  }

  /** Footer điều hướng theo bước. */
  private renderFooter(): void {
    const back = this.footEl.createSpan("pd-sw-lnk");
    back.setText(this.step === 1 ? vt("Huỷ") : vt("← Quay lại"));
    back.addEventListener("click", () => {
      if (this.step === 1) this.close();
      else {
        this.step = (this.step - 1) as 1 | 2;
        this.renderStep();
      }
    });
    const primary = this.footEl.createEl("button", { cls: "mod-cta" });
    if (this.step === 1) primary.setText(vt("Tiếp tục →"));
    else if (this.step === 2) primary.setText(vt("Xem trước →"));
    else primary.setText(vt("Dùng nguồn này ✓"));
    primary.addEventListener("click", () => this.onPrimary());
    this.primaryEl = primary;
    primary.disabled = this.blocked;
  }

  private onPrimary(): void {
    if (this.blocked) return;
    if (this.step === 1) {
      this.step = 2;
      this.renderStep();
      return;
    }
    if (this.step === 2) {
      const err = this.validateStep2();
      if (err) {
        new Notice(err);
        return;
      }
      this.step = 3;
      this.renderStep();
      return;
    }
    const name = this.draft.name.trim() || autoName(this.draft);
    void this.onDone(buildSource(this.draft), name);
    this.close();
  }

  /** Kiểm tra tối thiểu cấu hình bước 2; trả message lỗi hoặc null. */
  private validateStep2(): string | null {
    const d = this.draft;
    const remoteType = CONNECTION_TYPES.find((t) => t.type === d.kind);
    if (remoteType) {
      if (!d.remoteConnectionId.trim()) return vt("Chọn một kết nối");
      if (d.kind === "apijson" && apiJsonBlocked(d.apijson ?? newApiJsonDraft())) return vt("Chọn Mảng dòng");
      return null;
    }
    if (d.kind === "folder" && !d.folder.trim()) return vt("Cần nhập đường dẫn thư mục");
    if (d.kind === "tag" && !d.tag.trim().replace(/^#/, "")) return vt("Cần nhập tag");
    if (d.kind === "property" && !d.property.trim()) return vt("Cần nhập tên property");
    if (d.kind === "bases" && !d.basesFile.trim()) return vt("Cần nhập đường dẫn file .base");
    if (d.kind === "csv" && !d.csvFile.trim()) return vt("Cần nhập đường dẫn file .csv");
    if (d.kind === "mdtable" && !d.mdtableFile.trim()) return vt("Cần nhập đường dẫn file .md");
    if (d.kind === "jsonfile" && !d.jsonfile?.file.trim()) return vt("Cần nhập đường dẫn file .json");
    if (d.kind === "jsonfile" && rowsBlocked(d.jsonfile ?? newJsonFileDraft())) return vt("Chọn Mảng dòng");
    if (d.kind === "dataview" && !d.dataviewQuery.trim()) return vt("Cần nhập truy vấn Dataview");
    return null;
  }

  /** Tạo 1 field label + input, trả input để gán giá trị/listener. */
  private field(label: string): { input: HTMLInputElement } {
    const wrap = this.bodyEl.createDiv("pd-sw-field");
    wrap.createEl("label", { text: label });
    const input = textInput(wrap, { value: "" });
    return { input };
  }

  /** Toggle 2 nút Có/Không (dùng cho recursive / includeChildren). */
  private segToggle(label: string, value: boolean, onChange: (v: boolean) => void): void {
    const wrap = this.bodyEl.createDiv("pd-sw-field");
    wrap.createEl("label", { text: label });
    const seg = wrap.createDiv("pd-sw-seg");
    const yes = seg.createEl("button", { cls: "pd-sw-seg-btn", text: vt("Có") });
    const no = seg.createEl("button", { cls: "pd-sw-seg-btn", text: vt("Không") });
    const sync = (v: boolean) => {
      yes.toggleClass("on", v);
      no.toggleClass("on", !v);
    };
    sync(value);
    yes.addEventListener("click", () => {
      onChange(true);
      sync(true);
    });
    no.addEventListener("click", () => {
      onChange(false);
      sync(false);
    });
  }

  private folderPaths(): string[] {
    return this.app.vault
      .getAllLoadedFiles()
      .filter((f): f is TFolder => f instanceof TFolder)
      .map((f) => f.path)
      .filter((p) => p && p !== "/");
  }

  private baseFilePaths(): string[] {
    return this.app.vault
      .getFiles()
      .filter((f: TFile) => f.extension === "base")
      .map((f) => f.path);
  }

  private csvFilePaths(): string[] {
    return this.app.vault
      .getFiles()
      .filter((f: TFile) => f.extension === "csv")
      .map((f) => f.path);
  }

  private filePathsByExt(ext: string): string[] {
    return this.app.vault
      .getFiles()
      .filter((f: TFile) => f.extension === ext)
      .map((f) => f.path);
  }

  private mdtableFilePaths(): string[] {
    return this.app.vault
      .getFiles()
      .filter((f: TFile) => f.extension === "md")
      .map((f) => f.path);
  }
}
