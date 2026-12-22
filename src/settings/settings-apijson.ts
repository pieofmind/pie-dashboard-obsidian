import { Setting } from "obsidian";
import { DashboardStore } from "../store";
import { ApiJsonError, apiJsonHeaders, fetchApiJson, isHttpUrl, type ApiJsonConfig } from "../data/apijson";
import { getToken, setToken, type SecretHost } from "./api-json-secret";
import { vt } from "../i18n";

/**
 * #79 — form Thêm/Sửa kết nối API JSON ở Settings › Kết nối (màn 20 prototype). Token đọc/ghi chỉ qua
 * api-json-secret.ts (hiện là settings.secrets như các kết nối khác).
 */

/** Phần FormState của settings-tab mà form này dùng. */
export interface ApiJsonFormState {
  editingId?: string;
  label: string;
  config: Record<string, unknown>;
  secret: Record<string, unknown>;
}

export interface ApiJsonFormCtx {
  /** connections + secrets hiện tại của plugin. */
  host(): SecretHost;
  /** Ghi bản connections + secrets mới. */
  save(next: Required<SecretHost>): Promise<void>;
  cancel(): void;
}

/** Vẽ form; Lưu gọi `ctx.save` với connections + secrets mới. */
export function renderApiJsonForm(container: HTMLElement, f: ApiJsonFormState, ctx: ApiJsonFormCtx): void {
  const cfg = f.config as ApiJsonConfig;
  const hasToken = !!(f.editingId && getToken(ctx.host(), f.editingId));
  const wrap = container.createDiv("pd-settings-form");
  wrap.createEl("h4", { text: "API JSON" });

  new Setting(wrap)
    .setName(vt("Tên kết nối"))
    .setDesc(vt("Tên hiện trong ô Kết nối khi tạo Entity."))
    .addText((t) => t.setValue(f.label).onChange((v) => (f.label = v)));

  let saveBtn: HTMLButtonElement | undefined;
  let urlIn: HTMLInputElement | undefined;
  new Setting(wrap)
    .setName(vt("URL gốc"))
    .setDesc(vt("Chỉ http(s). Đường dẫn từng bảng khai ở bước tạo Entity."))
    .addText((t) => {
      urlIn = t.inputEl;
      t.setValue(String(cfg.baseUrl ?? "")).setPlaceholder("https://api.example.vn").onChange((v) => {
        f.config.baseUrl = v;
        syncUrl();
      });
    });
  // Chỗ lỗi URL ngay dưới hàng URL gốc.
  const urlSlot = wrap.createDiv();
  const syncUrl = (): void => {
    const v = `${(f.config.baseUrl ?? "") as string}`.trim();
    const bad = v !== "" && !isHttpUrl(v);
    urlIn?.toggleClass("pd-aj-bad", bad);
    urlSlot.empty();
    if (bad) urlSlot.createDiv({ cls: "pd-sw-hint is-err pd-aj-url-err", text: vt("URL phải bắt đầu bằng http:// hoặc https://") });
    if (saveBtn) saveBtn.disabled = !isHttpUrl(v);
  };

  new Setting(wrap)
    .setName(vt("Tên header"))
    .setDesc(vt("Header mang token khi gọi API."))
    .addText((t) => {
      t.inputEl.addClass("pd-aj-mono");
      t.setValue(String(cfg.headerName ?? "")).setPlaceholder("X-Internal-Token").onChange((v) => (f.config.headerName = v));
    });

  const tokenRow = new Setting(wrap).setName("Token");
  tokenRow.setDesc("");
  tokenRow.descEl.appendText(vt("Lưu trong "));
  tokenRow.descEl.createEl("b", { text: vt("kho bí mật") });
  tokenRow.descEl.appendText(vt(" của plugin (như các kết nối khác). Nên dùng token chỉ-đọc."));
  tokenRow.addText((t) => {
    t.inputEl.type = "password";
    t.inputEl.setAttribute("type", "password");
    t.setValue("").onChange((v) => (f.secret.token = v));
    if (hasToken) t.setPlaceholder(vt("Đã lưu — để trống để giữ"));
  });

  const testRow = new Setting(wrap).setName(vt("Thử kết nối")).setDesc(vt("Gọi URL gốc với token để kiểm."));
  testRow.addButton((b) =>
    b.setButtonText(vt("Thử")).onClick(() => void runTest(ctx, f, testRow.descEl))
  );

  const actions = new Setting(wrap);
  actions.addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => ctx.cancel()));
  actions.addButton((b) => {
    saveBtn = b.buttonEl;
    b.setButtonText(vt("Lưu kết nối")).setCta().onClick(() => void save(ctx, f));
  });
  syncUrl();
}

/** Token đang nhập, không thì token đã lưu. */
function tokenFor(ctx: ApiJsonFormCtx, f: ApiJsonFormState): string | undefined {
  const typed = `${(f.secret.token ?? "") as string}`.trim();
  return typed || (f.editingId ? getToken(ctx.host(), f.editingId) : undefined);
}

/** Thử kết nối: GET URL gốc kèm header; in mã + thời gian (không cần phản hồi là JSON). */
async function runTest(ctx: ApiJsonFormCtx, f: ApiJsonFormState, out: HTMLElement): Promise<void> {
  const url = `${(f.config.baseUrl ?? "") as string}`.trim();
  out.empty();
  try {
    const r = await fetchApiJson(url, apiJsonHeaders(`${(f.config.headerName ?? "") as string}`, tokenFor(ctx, f)));
    out.createSpan({ cls: "pd-aj-ok", text: vt("Gọi thử URL gốc · {status} · {ms} ms", { status: r.status, ms: r.ms }) });
  } catch (e) {
    const msg = e instanceof ApiJsonError ? `${e.title}. ${e.detail}` : e instanceof Error ? e.message : String(e);
    out.createSpan({ cls: "pd-aj-err", text: msg });
  }
}

async function save(ctx: ApiJsonFormCtx, f: ApiJsonFormState): Promise<void> {
  const baseUrl = `${(f.config.baseUrl ?? "") as string}`.trim();
  if (!isHttpUrl(baseUrl)) return;
  const ttl = Number(f.config.ttlSec);
  const config: ApiJsonConfig = {
    baseUrl,
    headerName: `${(f.config.headerName ?? "") as string}`.trim(),
    ttlSec: Number.isFinite(ttl) && ttl > 0 ? ttl : 300,
  };
  const conn = { id: f.editingId ?? DashboardStore.newMetaId("conn_"), type: "apijson", label: f.label.trim() || "API JSON", config: { ...config } };
  await ctx.save(setToken(ctx.host(), conn, `${(f.secret.token ?? "") as string}`.trim()));
}
