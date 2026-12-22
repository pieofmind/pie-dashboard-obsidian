// #41 (spec #30) — migration v19 → v20: recent-files / folder-list / vault-stats chuyển thành widget Bind qua
// Entity "tệp trong vault". THUẦN + bất biến + idempotent (widget đã chuyển không còn kiểu cũ). daily-note,
// bookmarks và mọi widget khác đi qua nguyên vẹn.
import type { CollectionDef } from "../types";
import type { DataSourceDef } from "./source-types";
import { canonicalStringify, entityIdOf } from "./entity-identity";
import { at, isObj, type JsonObj } from "./json-read";

type Config = Record<string, unknown>;
const SOURCE: DataSourceDef = { kind: "vaultfile" };
const KEY = canonicalStringify(SOURCE);
const OLD_TYPES = ["recent-files", "folder-list", "vault-stats"];

const num = (v: unknown, d: number) => (typeof v === "number" && v > 0 ? Math.floor(v) : d);
const filters = (...f: Array<{ property: string; op: string; value: unknown }>) => (f.length ? { filtersJson: JSON.stringify(f) } : {});

function convert(type: string, cfg: Config, collectionId: string): { type: string; config: Config } {
  const title = typeof cfg.title === "string" ? { title: cfg.title } : {};
  if (type === "recent-files") {
    return {
      type: "collection",
      config: { ...title, collectionId, view: "list", titleProp: "name", visibleProps: ["folder", "mtime"], limit: num(cfg.limit, 8), ...filters(...(cfg.notesOnly === true ? [{ property: "extension", op: "eq", value: "md" }] : [])) },
    };
  }
  if (type === "folder-list") {
    const root = typeof cfg.root === "string" ? cfg.root.trim() : "";
    // shortcut: "contains" khớp cả thư mục trùng đuôi tên (MyProjects); đổi sang tiền tố khi FilterClause có op đó.
    return { type: "collection", config: { ...title, collectionId, view: "board", groupProp: "folder", titleProp: "name", ...filters(...(root ? [{ property: "folder", op: "contains", value: root }] : [])) } };
  }
  return { type: "kpi", config: { ...title, collectionId, label: "Tệp", dataSpec: { measures: [{ agg: "count" }] } } }; // i18n-ignore: migration ghi vào data.json, giữ nguyên mọi ngôn ngữ
}

/** Chuyển một mảng widget; trả thêm registry Entity (có Entity mới khi cần). */
function migrateWidgets(widgets: unknown[], entities: CollectionDef[]): [unknown[], CollectionDef[]] {
  let list = entities;
  const out = widgets.map((w) => {
    if (!isObj(w) || typeof w.type !== "string" || !OLD_TYPES.includes(w.type)) return w;
    const type = w.type;
    const cfg: Config = w.config && typeof w.config === "object" ? (w.config as Config) : {};
    let ent = list.find((c) => c?.source && canonicalStringify(c.source) === KEY);
    if (!ent) {
      ent = { id: entityIdOf(SOURCE), name: "Tệp trong vault", entityType: "vaultfile", source: SOURCE }; // i18n-ignore: migration ghi vào data.json, giữ nguyên mọi ngôn ngữ
      list = [...list, ent];
    }
    const next = convert(type, cfg, ent.id);
    return { ...w, type: next.type, config: next.config };
  });
  return [out, list];
}

export function migrateVaultFileWidgets(d: unknown): unknown {
  const o = d as JsonObj | null | undefined;
  const cols = o?.collections;
  let collections: CollectionDef[] = Array.isArray(cols) ? (cols as CollectionDef[]) : [];
  const dashboards = Array.isArray(o?.dashboards)
    ? (o?.dashboards as unknown[]).map((dash) => {
        if (!isObj(dash) || !Array.isArray(dash.widgets)) return dash;
        const [widgets, next] = migrateWidgets(dash.widgets as unknown[], collections);
        collections = next;
        return { ...dash, widgets };
      })
    : o?.dashboards;
  const customTemplates = Array.isArray(o?.customTemplates)
    ? (o?.customTemplates as unknown[]).map((t) => {
        const b = at(t, "bundle");
        if (!isObj(b) || !Array.isArray(b.widgets)) return t;
        const [widgets, bundleCols] = migrateWidgets(b.widgets as unknown[], Array.isArray(b.collections) ? (b.collections as CollectionDef[]) : []);
        return { ...(t as JsonObj), bundle: { ...b, widgets, collections: bundleCols } };
      })
    : o?.customTemplates;
  return { ...o, dashboards, collections, ...(customTemplates !== undefined ? { customTemplates } : {}) };
}
