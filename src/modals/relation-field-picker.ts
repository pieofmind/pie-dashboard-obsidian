// #63 màn 11 — ngăn "Chọn Field" bên phải hộp cài đặt widget: Field nhóm theo Entity (của widget, qua Quan hệ,
// qua phía một chung), gợi ý "Nối qua cột …" có bước xác nhận + Hoàn tác, Entity không nối được thu gọn một dòng.
import { setIcon, type App, type Setting } from "obsidian";
import type { DataSpec } from "../data/source-types";
import { setDimension, setMeasure } from "../data/data-panel";
import type { DashboardStore } from "../store";
import type { CollectionService } from "../data/collection-service";
import type { CollectionDef } from "../types";
import type { CollectionItem } from "../data/source-types";
import { joinableMeasure, REL_SEP, relatedGroups, splitRelRef, suggestKeyColumn, type MatchStats, type RelationDef, type ResolveLink } from "../data/relations";
import { effectiveFields } from "../data/effective-schema";
import { vt } from "../i18n";

export interface PickerCtx {
  store: DashboardStore;
  data: CollectionService;
  entity: string;
  resolveLink: ResolveLink;
  /** Bấm một Field: `key` đã ở dạng lưu (`<id> › field` khi qua Quan hệ). */
  onPick: (key: string, numeric: boolean) => void;
  /** Phương diện đang chọn — Chỉ số qua Quan hệ chỉ chọn được khi nối được với nó (P2-2). */
  dim: () => string | undefined;
  onOpenModel: () => void;
  /** Quan hệ vừa tạo/hoàn tác → vẽ lại panel Dữ liệu (gợi ý "Đổi sang …"). */
  onRelationsChanged: () => void;
}

type FieldRow = { key: string; label: string; numeric: boolean; date?: boolean };

const fmt = (n: number) => n.toLocaleString("en-US");

function fieldsOf(data: CollectionService | undefined, c: CollectionDef | undefined, rows: CollectionItem[] | undefined, withTitle: boolean): FieldRow[] {
  const schema = effectiveFields(data, c);
  const keys = schema.length ? schema.map((f) => f.key) : [...new Set((rows ?? []).slice(0, 50).flatMap((r) => Object.keys(r.properties)))];
  const sample = (k: string) => (rows ?? []).map((r) => r.properties[k]).find((v) => v !== undefined && v !== null && v !== "");
  const list = keys.map((k) => {
    const f = schema.find((x) => x.key === k);
    const ty = f?.type;
    return { key: k, label: f?.label || k, numeric: ty ? ty === "number" : typeof sample(k) === "number", date: ty === "date" };
  });
  return c?.schema?.family === "document" || withTitle ? [{ key: "title", label: vt("Tên note"), numeric: false }, ...list] : list;
}

/** Vẽ (và vẽ lại tại chỗ) ngăn chọn Field. */
export function renderRelationFieldPicker(host: HTMLElement, ctx: PickerCtx): void {
  const state: { q: string; confirm?: string; done?: RelationDef; more: boolean } = { q: "", more: false };
  const rows = new Map<string, Promise<CollectionItem[]>>();
  const load = (id: string): Promise<CollectionItem[]> => {
    const c = ctx.store.getCollection(id);
    if (!rows.has(id)) rows.set(id, c ? ctx.data.load(c.source, undefined, { view: "list" }).catch(() => []) : Promise.resolve([]));
    return rows.get(id)!;
  };
  const suggestions = new Map<string, { field: string; stats: MatchStats } | null>();

  const paint = async (): Promise<void> => {
    const rels = ctx.store.getRelations();
    const own = ctx.store.getCollection(ctx.entity);
    const groups = relatedGroups(ctx.entity, rels);
    const linked = new Set([ctx.entity, ...groups.map((g) => g.entity)]);
    const others = ctx.store.getCollections().filter((c) => !linked.has(c.id));
    const ownRows = await load(ctx.entity);
    for (const c of others) {
      if (suggestions.has(c.id)) continue;
      suggestions.set(c.id, rels.some((r) => r.fromEntity === ctx.entity) ? null : suggestKeyColumn(ownRows, await load(c.id), ctx.resolveLink) ?? null);
    }
    const data = new Map(await Promise.all([...linked].map(async (id) => [id, await load(id)] as const)));
    const nameOf = (id: string) => ctx.store.getCollection(id)?.name ?? id;
    host.empty();
    host.createDiv({ cls: "pd-rp-h", text: vt("Chọn Field") });
    const q = host.createEl("input", { cls: "pd-cfg-in pd-rp-q", attr: { type: "text", placeholder: vt("Tìm Field…"), "aria-label": vt("Tìm Field") } });
    q.value = state.q;
    q.oninput = () => {
      state.q = q.value;
      host.querySelectorAll<HTMLElement>(".pd-rp-f").forEach((el) => el.toggle(el.dataset.l!.includes(state.q.toLowerCase())));
    };
    const group = (title: string, badge: string, icon: string, fields: FieldRow[], prefix: string | undefined, disabled = false) => {
      const g = host.createDiv({ cls: "pd-rp-g" + (disabled ? " is-dis" : "") });
      const h = g.createDiv({ cls: "pd-rp-gh" });
      setIcon(h.createSpan({ cls: "pd-rp-gi" }), icon);
      h.createSpan({ cls: "pd-rp-gn", text: title });
      if (badge) h.createSpan({ cls: "pd-rp-gb", text: badge });
      for (const f of fields) {
        const row = g.createDiv({ cls: "pd-rp-f", attr: { "data-l": f.label.toLowerCase() } });
        const ic = row.createSpan({ cls: "pd-rp-fi" });
        if (f.date) setIcon(ic, "calendar");
        else ic.setText(f.numeric ? "Σ" : "Aa");
        row.createSpan({ text: f.label });
        const one = relatedGroups(ctx.entity, rels).find((x) => x.kind === "one");
        const locked = f.numeric && !joinableMeasure(ctx.dim(), prefix ?? ctx.entity, ctx.entity, rels);
        if (locked) {
          row.addClass("is-lock");
          row.setAttribute("aria-disabled", "true");
          row.title = vt("Chọn Phương diện qua {v0} trước để dùng Chỉ số này", { v0: one ? nameOf(one.entity) : vt("Quan hệ") });
        }
        if (!disabled && !locked)
          row.onclick = () => {
            ctx.onPick(prefix ? `${prefix}${REL_SEP}${f.key}` : f.key, f.numeric);
            void paint();
          };
      }
    };
    group(own?.name ?? ctx.entity, vt("của widget"), "table", fieldsOf(ctx.data, own, ownRows, false), undefined);
    if (state.done) renderDone(state.done);
    for (const g of groups) {
      const c = ctx.store.getCollection(g.entity);
      if (g.kind === "one") group(`${nameOf(g.entity)}${REL_SEP}qua ${g.via.fromField}`, vt("qua Quan hệ"), "folder", fieldsOf(ctx.data, c, data.get(g.entity), false), g.entity);
      else group(nameOf(g.entity), `qua ${nameOf(g.via.toEntity)}`, "table", fieldsOf(ctx.data, c, data.get(g.entity), false).filter((f) => f.numeric), g.entity);
    }
    const sugg = others.filter((c) => suggestions.get(c.id));
    for (const c of sugg) {
      renderSuggestion(c, suggestions.get(c.id)!);
      group(c.name, vt("chưa nối"), "folder", fieldsOf(ctx.data, c, undefined, true).slice(0, 4), undefined, true);
    }
    const locked = others.filter((c) => !suggestions.get(c.id));
    if (locked.length) {
      const g = host.createDiv({ cls: "pd-rp-g is-dis" });
      const more = g.createEl("button", { cls: "pd-rp-more" });
      more.createSpan({ text: state.more ? "▾" : "▸" });
      more.createSpan({ text: vt("{length} Entity không nối được", { length: locked.length }) });
      more.onclick = () => {
        state.more = !state.more;
        void paint();
      };
      if (state.more)
        for (const c of locked) {
          const h = g.createDiv({ cls: "pd-rp-gh" });
          setIcon(h.createSpan({ cls: "pd-rp-gi" }), "target");
          h.createSpan({ cls: "pd-rp-gn", text: c.name });
          h.createSpan({ cls: "pd-rp-gb", text: vt("không có Quan hệ") });
        }
    }
  };

  const card = (done: boolean) => host.createDiv({ cls: "pd-rp-sug" + (done ? " is-done" : "") });
  const head = (el: HTMLElement, icon: string, text: string) => {
    const h = el.createDiv({ cls: "pd-rp-sugh" });
    setIcon(h.createSpan(), icon);
    h.createEl("b", { text });
  };
  const btn = (el: HTMLElement, text: string, primary: boolean, fn: () => void | Promise<void>) => {
    const b = el.createEl("button", { cls: "pd-cfgx-btn" + (primary ? " is-primary" : ""), text });
    b.onclick = fn;
  };

  const renderSuggestion = (c: CollectionDef, s: { field: string; stats: MatchStats }) => {
    const own = ctx.store.getCollection(ctx.entity)?.name ?? ctx.entity;
    const el = card(false);
    head(el, "link", vt("{own} chưa nối với {name}", { own, name: c.name }));
    const p = el.createEl("p");
    p.appendText(vt("Cột "));
    p.createEl("code", { text: s.field });
    p.appendText(vt(" khớp {v0}% với tên note của {name} ({v2} / {v3} dòng).", { v0: Math.round((s.stats.matched / Math.max(1, s.stats.total)) * 100), name: c.name, v2: fmt(s.stats.matched), v3: fmt(s.stats.total) }));
    const b = el.createDiv({ cls: "pd-rp-sugb" });
    if (state.confirm === c.id) {
      const msg = el.createDiv({ cls: "pd-rp-sugc" });
      msg.appendText(vt("Tạo Quan hệ "));
      msg.createEl("b", { text: `${own} → ${c.name}` });
      msg.appendText(" qua ");
      msg.createEl("code", { text: s.field });
      msg.appendText(vt(". Quan hệ "));
      msg.createEl("b", { text: vt("dùng chung mọi Dashboard") });
      msg.appendText(vt(" và lưu ngay, kể cả khi bấm Huỷ ở hộp này. Gỡ được ở Mô hình dữ liệu."));
      el.appendChild(b);
      btn(b, vt("Tạo Quan hệ"), true, async () => {
        const rel: RelationDef = { id: `rel-${Date.now().toString(36)}`, fromEntity: ctx.entity, fromField: s.field, toEntity: c.id, toField: "title" };
        const res = await ctx.store.addRelation(rel);
        state.confirm = undefined;
        state.done = res.ok ? rel : undefined;
        ctx.onRelationsChanged();
        void paint();
      });
      btn(b, vt("Thôi"), false, () => {
        state.confirm = undefined;
        void paint();
      });
      return;
    }
    btn(b, vt("Nối qua cột {field}…", { field: s.field }), true, () => {
      state.confirm = c.id;
      void paint();
    });
    btn(b, vt("Mở Mô hình dữ liệu"), false, ctx.onOpenModel);
  };

  const renderDone = (rel: RelationDef) => {
    const el = card(true);
    head(el, "check", vt("Đã tạo Quan hệ {v0} → {v1}", { v0: ctx.store.getCollection(rel.fromEntity)?.name ?? rel.fromEntity, v1: ctx.store.getCollection(rel.toEntity)?.name ?? rel.toEntity }));
    el.createEl("p", { text: vt("Dùng chung mọi Dashboard. Field của {v0} và Entity nối với {v1} giờ chọn được bên dưới.", { v0: ctx.store.getCollection(rel.toEntity)?.name ?? rel.toEntity, v1: ctx.store.getCollection(rel.toEntity)?.name ?? rel.toEntity }) });
    btn(el.createDiv({ cls: "pd-rp-sugb" }), vt("Hoàn tác"), false, async () => {
      await ctx.store.removeRelation(rel.id);
      state.done = undefined;
      ctx.onRelationsChanged();
      void paint();
    });
  };

  void paint();
}

/** `<id> › field` đã lưu → "Tên Entity › nhãn" để hiện; Field thường giữ nguyên. */
export function relFieldLabel(store: DashboardStore | undefined, prop: string | undefined): string {
  const ref = splitRelRef(prop);
  if (!ref) return prop ?? "";
  const c = store?.getCollection(ref.entity);
  const f = ref.field === "title" ? vt("Tên note") : effectiveFields(undefined, c).find((x) => x.key === ref.field)?.label || ref.field;
  return `${c?.name ?? ref.entity}${REL_SEP}${f}`;
}

/** Phương diện qua Quan hệ: nhãn "Lọc lan qua Quan hệ"; chưa dùng thì gợi ý "Đổi sang …" kèm nút Đổi (không tự đổi). */
export function renderRelationDimHint(setting: Setting, store: DashboardStore, entity: string, prop: string, onSwitch: (key: string) => void): void {
  const name = (id: string) => store.getCollection(id)?.name ?? id;
  const groups = relatedGroups(entity, store.getRelations());
  const ref = splitRelRef(prop);
  const sibs = (one: string) => groups.filter((g) => g.kind === "sibling" && g.via.toEntity === one).map((g) => name(g.entity));
  if (ref) {
    setting.nameEl.createSpan({ cls: "pd-wp-badge pd-rp-badge", text: vt("Lọc lan qua Quan hệ") });
    setting.setDesc(vt("Bấm cột sẽ lọc cả {v0}.", { v0: [...sibs(ref.entity), name(entity)].join(vt(" và ")) }));
    return;
  }
  const one = groups.find((g) => g.kind === "one");
  if (!one) return;
  setting.setDesc(vt("Bấm cột chỉ lọc widget đọc {v0}.", { v0: name(entity) }));
  const offer = createDiv({ cls: "pd-rp-offer" });
  setting.settingEl.after(offer);
  setIcon(offer.createSpan(), "link");
  const t = offer.createSpan();
  t.appendText(vt("Đổi sang "));
  t.createEl("b", { text: vt("{v0}{REL_SEP}Tên note", { v0: name(one.entity), REL_SEP }) });
  const s = sibs(one.entity);
  t.appendText(s.length ? vt(" để bấm cột lọc lan sang {v0}.", { v0: s.join(", ") }) : vt(" để bấm cột lọc lan qua Quan hệ."));
  offer.createEl("button", { cls: "pd-cfgx-btn", text: vt("Đổi") }).onclick = () => onSwitch(`${one.entity}${REL_SEP}title`);
}

export interface MountCtx {
  store?: DashboardStore;
  data?: CollectionService;
  entity: unknown;
  app: App;
  spec: () => DataSpec;
  apply: (next: DataSpec) => void;
  openModel: () => void;
  rerender: () => void;
}

/** Gắn ngăn vào cột thứ ba của hộp cài đặt; bấm Field số → Chỉ số đầu, còn lại → Phương diện. */
export function mountRelationPicker(split: HTMLElement, modalEl: HTMLElement, m: MountCtx): void {
  const entity = typeof m.entity === "string" ? m.entity : "";
  if (!m.store || !m.data || !m.store.getCollection(entity)) return;
  modalEl.addClass("is-relpick");
  renderRelationFieldPicker(split.createDiv({ cls: "pd-rp" }), {
    store: m.store,
    data: m.data,
    entity,
    resolveLink: (l) => m.app.metadataCache.getFirstLinkpathDest(l, "")?.path,
    // Chỉ số qua Quan hệ thêm vào cạnh Chỉ số đang có (ROAS cần cả hai); Field của widget thay Chỉ số đầu như trước.
    onPick: (key, numeric) => {
      const spec = m.spec();
      if (!numeric) return m.apply(setDimension(spec, key, undefined));
      if (!splitRelRef(key)) return m.apply(setMeasure(spec, 0, { prop: key }));
      if (!spec.measures.some((x) => x.prop === key)) m.apply({ ...spec, measures: [...spec.measures, { agg: "sum", prop: key }] });
    },
    dim: () => m.spec().dimension?.prop,
    onOpenModel: m.openModel,
    onRelationsChanged: m.rerender,
  });
}
export { renderAddExprMeasure, renderExprMeasure } from "./expr-measure-setting";
