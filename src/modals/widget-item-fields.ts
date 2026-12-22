// WCS #2b — 5 renderer field "list-item" tách khỏi modal cấu hình widget (đo tham chiếu instance cho
// thấy chỉ đọc/ghi cfg + app, không đụng fieldTypes/renderBody/watchedKeys — tách sạch, không seam giả).
// Hàm tự do nhận `ctx` nhỏ thay vì tham chiếu instance modal; xem scripts/verify-widget-config-split.mjs.
import { App, setIcon } from "obsidian";
import type { WidgetField } from "../registry";
import { type NavItemCfg } from "../widgets/sidebar-nav";
import { mediaItemsModel, mediaOps, type MediaItemRow } from "../widgets/media-items";
import { percentItemsModel, percentOps } from "../widgets/percent-items";
import { pairItemsModel, pairItemsToConfig, pairOps, type PairItemRow } from "../widgets/pair-items";
import { dateItemsModel, dateOps } from "../widgets/date-items";
import { renderIconPickerControl } from "./icon-picker";
import { renderLinkItemRow } from "./link-item-row";
import { ImageSuggestModal } from "./image-suggest-modal";
import { vt } from "../i18n";
export { renderRefLinesField } from "./ref-lines-field";
export { renderCondRulesField } from "./cond-rules-field";

/** Ngữ cảnh nhỏ mà 5 field "list-item" cần: cfg (draft config đang sửa, mutable) + app (mở modal con). */
export interface ItemFieldCtx {
  app: App;
  cfg: Record<string, unknown>;
}

/**
 * S14.12 — field danh sách link: trình sửa icon/nhãn/hành động, DÙNG CHUNG bộ dựng dòng với
 * trình sửa menu sidebar. Trước đây là ô JSON thô, người dùng phải tự gõ đúng cú pháp.
 */
export function renderLinkItemsField(container: HTMLElement, f: WidgetField, ctx: ItemFieldCtx): void {
  const { cfg, app } = ctx;
  container.createDiv({ cls: "pd-config-section-label", text: f.label });
  const host = container.createDiv({ cls: "pd-linkitems" });

  /** Đọc items từ config (mảng, hoặc chuỗi JSON của bản cũ). */
  const read = (): NavItemCfg[] => {
    const raw = cfg[f.key] ?? f.seed;
    if (Array.isArray(raw)) return raw as NavItemCfg[];
    if (typeof raw === "string") {
      try {
        const p: unknown = JSON.parse(raw);
        if (Array.isArray(p)) return p as NavItemCfg[];
      } catch {
        /* chuỗi hỏng → coi như rỗng */
      }
    }
    return [];
  };

  const paint = () => {
    host.empty();
    const items = read();
    if (!items.length) host.createDiv({ cls: "pd-config-hint", text: vt("Chưa có mục nào.") });
    items.forEach((it, i) =>
      renderLinkItemRow({
        host,
        app: app,
        item: it,
        index: i,
        total: items.length,
        // Widget không chuyển được dashboard → không hiện lựa chọn đó.
        onChange: (next, repaint) => {
          const arr = read().map((x, k) => (k === i ? next : x));
          cfg[f.key] = arr;
          if (repaint) paint();
        },
        onMove: (delta) => {
          const arr = read();
          const j = i + delta;
          if (j < 0 || j >= arr.length) return;
          const out = arr.slice();
          const [m] = out.splice(i, 1);
          out.splice(j, 0, m);
          cfg[f.key] = out;
          paint();
        },
        onDelete: () => {
          cfg[f.key] = read().filter((_, k) => k !== i);
          paint();
        },
      })
    );
    const add = host.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
    setIcon(add.createSpan(), "plus");
    add.createSpan({ text: vt("Thêm mục") });
    add.onclick = () => {
      cfg[f.key] = [...read(), { label: "", note: "" }];
      paint();
    };
  };
  paint();
}

/**
 * S14.17 — field danh sách "nhãn + ảnh/icon" dùng chung cho Collage/Decor column/Hàng ô ảnh/
 * Kỷ niệm/Album du lịch. Trước đây là ô JSON thô; tên field con (src/img, hue/tone…) do từng
 * widget khai báo qua `f.itemFields` — KHÔNG thống nhất lại (giữ đúng hợp đồng dữ liệu cũ).
 */
export function renderMediaItemsField(container: HTMLElement, f: WidgetField, ctx: ItemFieldCtx): void {
  const { cfg, app } = ctx;
  container.createDiv({ cls: "pd-config-section-label", text: f.label });
  const host = container.createDiv({ cls: "pd-mediaitems" });
  const itemFields = f.itemFields ?? [];
  // Số cột cố định trong CÙNG 1 field (itemFields không đổi giữa các hàng) → mọi hàng dùng
  // chung 1 lưới cột nên tự thẳng hàng, không cần kéo-thả/subgrid.
  host.style.setProperty("--pd-mi-cols", String(Math.max(1, itemFields.length)));

  const read = (): MediaItemRow[] => mediaItemsModel(cfg[f.key]);
  const write = (rows: MediaItemRow[]) => {
    cfg[f.key] = rows;
  };

  const paint = () => {
    host.empty();
    const rows = read();
    if (!rows.length) host.createDiv({ cls: "pd-config-hint", text: vt("Chưa có mục nào.") });
    rows.forEach((row, i) => {
      const rowEl = host.createDiv({ cls: "pd-mi-row" });
      itemFields.forEach((itf) => {
        const cell = rowEl.createDiv({ cls: "pd-mi-cell" });
        cell.createSpan({ cls: "pd-mi-cell-lbl", text: itf.label });
        const val = row[itf.key];
        const strVal = val === undefined || val === null ? "" : `${val as string}`;
        if (itf.type === "hue") {
          const sel = cell.createEl("select", { cls: "pd-mi-in" });
          const hues = ["blue", "amber", "green", "red", "slate", "teal", "pink"];
          hues.forEach((h) => sel.createEl("option", { text: h, value: h }));
          sel.value = hues.includes(strVal) ? strVal : hues[0];
          sel.addEventListener("change", () => {
            write(mediaOps.update(read(), i, { [itf.key]: sel.value }));
          });
        } else if (itf.type === "vault-image") {
          const wrap = cell.createDiv({ cls: "pd-mi-imgwrap" });
          const inp = wrap.createEl("input", { cls: "pd-mi-in", attr: { type: "text", placeholder: vt("tên-ảnh.png hoặc https://…") } });
          inp.value = strVal;
          inp.addEventListener("input", () => {
            write(mediaOps.update(read(), i, { [itf.key]: inp.value }));
          });
          const pick = wrap.createDiv({ cls: "pd-mi-imgbtn", attr: { "aria-label": vt("Chọn ảnh trong vault"), role: "button" } });
          setIcon(pick, "image");
          pick.onclick = () =>
            new ImageSuggestModal(app, (path) => {
              inp.value = path;
              write(mediaOps.update(read(), i, { [itf.key]: path }));
            }).open();
        } else if (itf.type === "icon") {
          // S14.19 — bộ chọn icon dùng chung (renderIconPickerControl), thay input text trần.
          renderIconPickerControl({
            host: cell,
            value: strVal,
            onChange: (icon) => {
              write(mediaOps.update(read(), i, { [itf.key]: icon }));
            },
          });
        } else {
          // "text" — input thường.
          const inp = cell.createEl("input", { cls: "pd-mi-in", attr: { type: "text" } });
          inp.value = strVal;
          inp.addEventListener("input", () => {
            write(mediaOps.update(read(), i, { [itf.key]: inp.value }));
          });
        }
      });
      const tools = rowEl.createDiv({ cls: "pd-mi-tools" });
      const btn = (icon: string, aria: string, fn: () => void, cls = "") => {
        const b = tools.createDiv({ cls: "pd-navbtn " + cls, attr: { "aria-label": aria, role: "button" } });
        setIcon(b, icon);
        b.onclick = fn;
      };
      btn("chevron-up", vt("Lên"), () => {
        write(mediaOps.move(read(), i, -1));
        paint();
      }, i === 0 ? "is-off" : "");
      btn("chevron-down", vt("Xuống"), () => {
        write(mediaOps.move(read(), i, 1));
        paint();
      }, i === rows.length - 1 ? "is-off" : "");
      btn("x", vt("Xoá mục"), () => {
        write(mediaOps.remove(read(), i));
        paint();
      }, "is-danger");
    });
    const add = host.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
    setIcon(add.createSpan(), "plus");
    add.createSpan({ text: vt("Thêm mục") });
    add.onclick = () => {
      write(mediaOps.add(read(), {}));
      paint();
    };
  };
  paint();
}

/**
 * S14.18 — trình sửa "danh sách nhãn + phần trăm" (Rings, Goal Tracker), thay ô JSON thô.
 * Ô percent là input số ĐI KÈM thanh trượt, đồng bộ 2 chiều — người không biết JSON vẫn kéo
 * được. Bắt chước khuôn renderMediaItemsField() ở trên (S14.17), tái dùng percentOps
 * (= mediaOps, xem src/widgets/percent-items.ts).
 */
export function renderPercentItemsField(container: HTMLElement, f: WidgetField, ctx: ItemFieldCtx): void {
  const { cfg } = ctx;
  container.createDiv({ cls: "pd-config-section-label", text: f.label });
  const host = container.createDiv({ cls: "pd-percentitems" });
  const itemFields = f.itemFields ?? [];
  host.style.setProperty("--pd-pi-cols", String(Math.max(1, itemFields.length)));

  // percentOps = mediaOps thao tác trên MediaItemRow (Record<string, unknown>) — ép kiểu ở đây
  // 1 chỗ duy nhất thay vì rải rác, vì percentItemsModel() cố tình trả kiểu chặt {label,percent}.
  const read = (): MediaItemRow[] => percentItemsModel(cfg[f.key]) as unknown as MediaItemRow[];
  const write = (rows: MediaItemRow[]) => {
    cfg[f.key] = rows;
  };

  const paint = () => {
    host.empty();
    const rows = read();
    if (!rows.length) host.createDiv({ cls: "pd-config-hint", text: vt("Chưa có mục nào.") });
    rows.forEach((row, i) => {
      const rowEl = host.createDiv({ cls: "pd-pi-row" });
      itemFields.forEach((itf) => {
        const cell = rowEl.createDiv({ cls: "pd-pi-cell" });
        cell.createSpan({ cls: "pd-pi-cell-lbl", text: itf.label });
        const val = row[itf.key];
        if (itf.type === "percent") {
          const pct = typeof val === "number" ? val : Number(val) || 0;
          const wrap = cell.createDiv({ cls: "pd-pi-pctwrap" });
          const num = wrap.createEl("input", {
            cls: "pd-pi-in pd-pi-num",
            attr: { type: "number", min: "0", max: "100" },
          });
          num.value = String(pct);
          const range = wrap.createEl("input", {
            cls: "pd-pi-range",
            attr: { type: "range", min: "0", max: "100" },
          });
          range.value = String(pct);
          num.addEventListener("input", () => {
            const n = Math.max(0, Math.min(100, Number(num.value) || 0));
            range.value = String(n);
            write(percentOps.update(read(), i, { [itf.key]: n }));
          });
          range.addEventListener("input", () => {
            const n = Number(range.value) || 0;
            num.value = String(n);
            write(percentOps.update(read(), i, { [itf.key]: n }));
          });
        } else {
          const strVal = val === undefined || val === null ? "" : `${val as string}`;
          const inp = cell.createEl("input", { cls: "pd-pi-in", attr: { type: "text" } });
          inp.value = strVal;
          inp.addEventListener("input", () => {
            write(percentOps.update(read(), i, { [itf.key]: inp.value }));
          });
        }
      });
      const tools = rowEl.createDiv({ cls: "pd-pi-tools" });
      const btn = (icon: string, aria: string, fn: () => void, cls = "") => {
        const b = tools.createDiv({ cls: "pd-navbtn " + cls, attr: { "aria-label": aria, role: "button" } });
        setIcon(b, icon);
        b.onclick = fn;
      };
      btn("chevron-up", vt("Lên"), () => {
        write(percentOps.move(read(), i, -1));
        paint();
      }, i === 0 ? "is-off" : "");
      btn("chevron-down", vt("Xuống"), () => {
        write(percentOps.move(read(), i, 1));
        paint();
      }, i === rows.length - 1 ? "is-off" : "");
      btn("x", vt("Xoá mục"), () => {
        write(percentOps.remove(read(), i));
        paint();
      }, "is-danger");
    });
    const add = host.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
    setIcon(add.createSpan(), "plus");
    add.createSpan({ text: vt("Thêm mục") });
    add.onclick = () => {
      write(percentOps.add(read(), { label: "", percent: 0 }));
      paint();
    };
  };
  paint();
}

/**
 * S14.20 — trình sửa "danh sách cặp (trục, giá trị)" (Radar), thay HAI ô JSON `axes`/`values`
 * phải khớp độ dài THỦ CÔNG (gõ lệch một phần tử là chart vẽ sai lặng lẽ). Bắt chước khuôn
 * renderMediaItemsField()/renderPercentItemsField() ở trên, nhưng field này KHÔNG map 1-1 với
 * 1 key config — nó đọc/ghi thẳng 2 key `axes`/`values` (đúng 2 key mà render() của Radar đang
 * đọc, xem src/registry.ts) qua pairItemsModel/pairItemsToConfig, bỏ qua `f.key` (chỉ dùng để
 * định danh field trên form).
 */
export function renderPairItemsField(container: HTMLElement, f: WidgetField, ctx: ItemFieldCtx): void {
  const { cfg } = ctx;
  container.createDiv({ cls: "pd-config-section-label", text: f.label });
  const host = container.createDiv({ cls: "pd-pairitems" });
  const itemFields = f.itemFields ?? [];
  host.style.setProperty("--pd-pa-cols", String(Math.max(1, itemFields.length)));

  // pairOps = mediaOps thao tác trên MediaItemRow (Record<string, unknown>) — ép kiểu ở đây 1
  // chỗ duy nhất, giống renderPercentItemsField(), vì pairItemsModel() cố tình trả kiểu chặt
  // {axis, value}.
  const read = (): MediaItemRow[] => pairItemsModel(cfg.axes, cfg.values) as unknown as MediaItemRow[];
  const write = (rows: MediaItemRow[]) => {
    const { axes, values } = pairItemsToConfig(rows as unknown as PairItemRow[]);
    cfg.axes = axes;
    cfg.values = values;
  };

  const paint = () => {
    host.empty();
    const rows = read();
    if (!rows.length) host.createDiv({ cls: "pd-config-hint", text: vt("Chưa có trục nào.") });
    rows.forEach((row, i) => {
      const rowEl = host.createDiv({ cls: "pd-pa-row" });
      itemFields.forEach((itf) => {
        const cell = rowEl.createDiv({ cls: "pd-pa-cell" });
        cell.createSpan({ cls: "pd-pa-cell-lbl", text: itf.label });
        const val = row[itf.key];
        if (itf.type === "number") {
          const num = cell.createEl("input", { cls: "pd-pa-in", attr: { type: "number" } });
          num.value = String(typeof val === "number" ? val : Number(val) || 0);
          num.addEventListener("input", () => {
            write(pairOps.update(read(), i, { [itf.key]: Number(num.value) || 0 }));
          });
        } else {
          const strVal = val === undefined || val === null ? "" : `${val as string}`;
          const inp = cell.createEl("input", { cls: "pd-pa-in", attr: { type: "text" } });
          inp.value = strVal;
          inp.addEventListener("input", () => {
            write(pairOps.update(read(), i, { [itf.key]: inp.value }));
          });
        }
      });
      const tools = rowEl.createDiv({ cls: "pd-pa-tools" });
      const btn = (icon: string, aria: string, fn: () => void, cls = "") => {
        const b = tools.createDiv({ cls: "pd-navbtn " + cls, attr: { "aria-label": aria, role: "button" } });
        setIcon(b, icon);
        b.onclick = fn;
      };
      btn("chevron-up", vt("Lên"), () => {
        write(pairOps.move(read(), i, -1));
        paint();
      }, i === 0 ? "is-off" : "");
      btn("chevron-down", vt("Xuống"), () => {
        write(pairOps.move(read(), i, 1));
        paint();
      }, i === rows.length - 1 ? "is-off" : "");
      btn("x", vt("Xoá trục"), () => {
        write(pairOps.remove(read(), i));
        paint();
      }, "is-danger");
    });
    const add = host.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
    setIcon(add.createSpan(), "plus");
    add.createSpan({ text: vt("Thêm trục") });
    add.onclick = () => {
      write(pairOps.add(read(), { axis: "", value: 0 }));
      paint();
    };
  };
  paint();
}

/**
 * S14.21 — trình sửa "danh sách nội dung + ngày" (Reminder/Events), thay ô JSON thô
 * `eventsJson`. Bắt chước khuôn renderMediaItemsField()/renderPairItemsField() ở trên, tái
 * dùng dateOps (= mediaOps, xem src/widgets/date-items.ts). Khác các field trước ở ô "date":
 * dùng <input type="date"> để bấm ra lịch thay vì gõ tay — nhưng input đó CHỈ hiển thị được
 * đúng chuỗi "YYYY-MM-DD", giá trị khác nó âm thầm bỏ trống (mất quyền sửa dữ liệu cũ). Đường
 * thoát: chuỗi rỗng/đã chuẩn "YYYY-MM-DD" (dateItemsModel đã tự chuẩn hoá DD/MM/YYYY) → input
 * lịch; chuỗi khác (vd "thứ 5 tuần sau" người dùng ghi tay) → input văn bản thường kèm chú
 * thích, vẫn thấy & sửa được, không mất dữ liệu.
 */
export function renderDateItemsField(container: HTMLElement, f: WidgetField, ctx: ItemFieldCtx): void {
  const { cfg } = ctx;
  container.createDiv({ cls: "pd-config-section-label", text: f.label });
  const host = container.createDiv({ cls: "pd-dateitems" });
  const itemFields = f.itemFields ?? [];
  host.style.setProperty("--pd-di-cols", String(Math.max(1, itemFields.length)));

  const read = (): MediaItemRow[] => dateItemsModel(cfg[f.key]) as unknown as MediaItemRow[];
  const write = (rows: MediaItemRow[]) => {
    cfg[f.key] = rows;
  };

  const paint = () => {
    host.empty();
    const rows = read();
    if (!rows.length) host.createDiv({ cls: "pd-config-hint", text: vt("Chưa có mục nào.") });
    rows.forEach((row, i) => {
      const rowEl = host.createDiv({ cls: "pd-di-row" });
      itemFields.forEach((itf) => {
        const cell = rowEl.createDiv({ cls: "pd-di-cell" });
        cell.createSpan({ cls: "pd-di-cell-lbl", text: itf.label });
        const val = row[itf.key];
        const strVal = val === undefined || val === null ? "" : `${val as string}`;
        if (itf.type === "date") {
          if (strVal === "" || /^\d{4}-\d{2}-\d{2}$/.test(strVal)) {
            const inp = cell.createEl("input", { cls: "pd-di-in", attr: { type: "date" } });
            inp.value = strVal;
            inp.addEventListener("input", () => {
              write(dateOps.update(read(), i, { [itf.key]: inp.value || undefined }));
            });
          } else {
            // Chuỗi ngày không chuẩn hoá được (không phải YYYY-MM-DD/DD/MM/YYYY) — input lịch
            // sẽ hiện trống và xoá mất giá trị nếu dùng ở đây, nên rơi về input văn bản thường.
            const wrap = cell.createDiv({ cls: "pd-di-datewrap" });
            const inp = wrap.createEl("input", { cls: "pd-di-in", attr: { type: "text", placeholder: vt("vd: \"thứ 5 tuần sau\"") } });
            inp.value = strVal;
            wrap.createSpan({ cls: "pd-di-datehint", text: vt("Không đúng dạng ngày — giữ nguyên chuỗi") });
            inp.addEventListener("input", () => {
              write(dateOps.update(read(), i, { [itf.key]: inp.value }));
            });
          }
        } else {
          const inp = cell.createEl("input", { cls: "pd-di-in", attr: { type: "text" } });
          inp.value = strVal;
          inp.addEventListener("input", () => {
            write(dateOps.update(read(), i, { [itf.key]: inp.value }));
          });
        }
      });
      const tools = rowEl.createDiv({ cls: "pd-di-tools" });
      const btn = (icon: string, aria: string, fn: () => void, cls = "") => {
        const b = tools.createDiv({ cls: "pd-navbtn " + cls, attr: { "aria-label": aria, role: "button" } });
        setIcon(b, icon);
        b.onclick = fn;
      };
      btn("chevron-up", vt("Lên"), () => {
        write(dateOps.move(read(), i, -1));
        paint();
      }, i === 0 ? "is-off" : "");
      btn("chevron-down", vt("Xuống"), () => {
        write(dateOps.move(read(), i, 1));
        paint();
      }, i === rows.length - 1 ? "is-off" : "");
      btn("x", vt("Xoá mục"), () => {
        write(dateOps.remove(read(), i));
        paint();
      }, "is-danger");
    });
    const add = host.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
    setIcon(add.createSpan(), "plus");
    add.createSpan({ text: vt("Thêm mục") });
    add.onclick = () => {
      write(dateOps.add(read(), { text: "", date: undefined }));
      paint();
    };
  };
  paint();
}
