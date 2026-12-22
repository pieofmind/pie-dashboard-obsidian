// Widget "Thanh tìm kiếm" (thiết kế v3): ô tìm lớn, bộ lọc loại (hàng nút / cột trái / trong ô tìm),
// kết quả theo nhóm, khung xem trước khi widget rộng, chân có hành động và phím tắt.
import { Menu, Notice, setIcon } from "obsidian";
import { getPrefs } from "../prefs";
import type { WidgetCtx, WidgetDef } from "../registry";
import { VIEW_TYPE_DASHBOARD } from "../types";
import { splitFrontmatter } from "./home-models";
import { FILTER_STYLES, filterStyleOf, formatNumber, matchRange, parseQuery, pushHistory } from "./search-models";
import { WEB_ENGINES, dateAnswer, randomAnswer, remoteAsk, webSearchUrl, worldTimeAnswer } from "./search-answers";
import { askGroup, createNote, fxWikiGroup, netMsg } from "./search-actions";
import {
  CHIPS, ICON, MORE_STEP, browseGroup, commandGroup, countByChip, fmtCount, historyGroup, nameGroups, omniGroup, propGroup, scanContent, switcherGroup,
  tagGroup, tipsGroup, type Chip, type Group, type Hist, type How, type Item, type Openers,
} from "./search-sources";
import { str } from "./life-kit";
import { vt } from "../i18n";

const HIST_KEY = "pie-dashboard-search-history";
const DEBOUNCE = 140;
const on = (v: unknown) => v !== false && v !== "false";
function leafFor(ctx: WidgetCtx, how: How) {
  const m = getPrefs().openNotesIn;
  if (how === "tab") return ctx.app.workspace.getLeaf("tab");
  if (how === "split") return ctx.app.workspace.getLeaf("split");
  return ctx.app.workspace.getLeaf(m === "same" ? false : m === "split" ? "split" : "tab");
}

function openers(ctx: WidgetCtx): Openers {
  const app = ctx.app;
  return {
    file: (f, how) => void leafFor(ctx, how).openFile(f, { active: true }),
    at: async (f, text, index, how) => {
      const line = text.slice(0, index).split("\n").length - 1;
      const leaf = leafFor(ctx, how);
      await leaf.openFile(f, { active: true, eState: { line } });
      const ed = (leaf.view as { editor?: { setCursor: (p: { line: number; ch: number }) => void; scrollIntoView: (r: unknown, c?: boolean) => void } }).editor;
      if (!ed) return;
      const pos = { line, ch: index - text.lastIndexOf("\n", index - 1) - 1 };
      ed.setCursor(pos);
      ed.scrollIntoView({ from: pos, to: pos }, true);
    },
    folder: (f) => (app as unknown as { internalPlugins?: { getPluginById?: (id: string) => { instance?: { revealInFolder?: (f: unknown) => void } } | undefined } }).internalPlugins?.getPluginById?.("file-explorer")?.instance?.revealInFolder?.(f),
    dash: async (id) => {
      await ctx.store?.setActive(id);
      for (const leaf of app.workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD)) (leaf.view as unknown as { refreshFromCommand?: () => void }).refreshFromCommand?.();
    },
  };
}

/** Viết chữ vào `el`, bọc đoạn khớp `mark` bằng thẻ `tag`. */
function marked(el: HTMLElement, text: string, mark: string | undefined, tag: "b" | "mark"): void {
  const r = mark ? matchRange(text, mark) : null;
  if (!r) { el.setText(text); return; }
  el.appendText(text.slice(0, r[0]));
  el.createEl(tag, { text: text.slice(r[0], r[1]) });
  el.appendText(text.slice(r[1]));
}

function iconTile(parent: HTMLElement, k: string, cls = "pdw-sx-ic"): HTMLElement {
  const s = parent.createSpan({ cls, attr: { "data-k": k } });
  setIcon(s, ICON[k as keyof typeof ICON] ?? "file");
  return s;
}

const PREVIEW_LINES = 14;
async function fillDetail(ctx: WidgetCtx, det: HTMLElement, it: Item, alive: () => boolean): Promise<boolean> {
  const f = it.file;
  if (!f) return false;
  const kind = it.icon === "text" ? "note" : it.icon;
  if (kind === "img") {
    det.empty();
    det.createEl("h2", { text: it.title });
    det.createDiv({ cls: "pdw-sx-path", text: f.parent?.path || "/" });
    const img = det.createEl("img", { cls: "pdw-sx-img", attr: { src: ctx.app.vault.getResourcePath(f), alt: it.title } });
    img.onerror = () => img.replaceWith(createDiv({ cls: "pdw-sx-path", text: vt("Không mở được ảnh") }));
    return true;
  }
  if (kind !== "note" || f.extension !== "md") return false;
  const text = await ctx.app.vault.cachedRead(f);
  if (!alive()) return false;
  det.empty();
  det.createEl("h2", { text: f.basename });
  det.createDiv({ cls: "pdw-sx-path", text: f.parent?.isRoot() ? "/" : f.parent?.path });
  const fm = ctx.app.metadataCache.getFileCache(f)?.frontmatter ?? {};
  const props = Object.entries(fm).filter(([k]) => !["position", "uid", "id", "title", "aliases", "cssclasses"].includes(k)).slice(0, 4);
  if (props.length) {
    const pr = det.createDiv({ cls: "pdw-sx-props" });
    for (const [k, v] of props) pr.createSpan({ text: `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`.slice(0, 40) });
  }
  if (it.snippet) marked(det.createEl("p", { cls: "pdw-sx-hit" }), it.snippet, it.mark, "mark");
  const lines = splitFrontmatter(text).body.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, PREVIEW_LINES);
  for (const l of lines) {
    const h = /^#{1,6}\s+(.*)$/.exec(l);
    if (h) det.createEl("h3", { text: h[1] });
    else det.createEl("p", { text: l.replace(/^[-*+]\s+(\[.\]\s+)?/, "").replace(/[*_`]|\[\[|\]\]/g, "") });
  }
  return true;
}

const ENGINES = ["tu-tim", "quick-switcher", "omnisearch"] as const;
const TYPE_FIELDS = CHIPS.filter(([k]) => k !== "all").map(([k, l]) => ({ key: `type_${k}`, label: vt("Hiện loại: {l}", { l }), type: "toggle" as const }));
/** Ô cũ `showWeb: false` tắt mọi trả lời ra mạng. */
const answerOn = (cfg: Record<string, unknown>, key: string, net: boolean) => on(cfg[key]) && !(net && cfg[key] === undefined && cfg.showWeb === false);

export const searchBarWidget: WidgetDef = {
  type: "search-bar",
  title: vt("Thanh tìm kiếm"),
  icon: "search",
  desc: vt("Tìm note, mở dashboard, chạy lệnh (>), tính nhẩm, tỷ giá (100 usd vnd), Wikipedia (wiki …)"),
  defaultSize: { w: 8, h: 3 },
  category: "personal",
  shell: "bare",
  fields: [
    { key: "placeholder", label: vt("Chữ gợi ý"), type: "text", placeholder: vt("Tìm note, lệnh, phép tính…") },
    { key: "filterStyle", label: vt("Kiểu bộ lọc loại file"), type: "select", options: [...FILTER_STYLES] },
    { key: "engine", label: vt("Bộ máy tìm (tu-tim / quick-switcher / omnisearch)"), type: "select", options: [...ENGINES] },
    { key: "showNotes", label: vt("Tìm note"), type: "toggle" },
    { key: "showDashboards", label: vt("Tìm dashboard"), type: "toggle" },
    { key: "searchContent", label: vt("Tìm cả trong nội dung note"), type: "toggle" },
    { key: "showCalc", label: vt("Trả lời nhanh: tính nhẩm"), type: "toggle" },
    { key: "showFx", label: vt("Trả lời nhanh: đổi tiền (ra mạng)"), type: "toggle" },
    { key: "showStock", label: vt("Trả lời nhanh: cổ phiếu, crypto (ra mạng)"), type: "toggle" },
    { key: "showWeather", label: vt("Trả lời nhanh: thời tiết (ra mạng)"), type: "toggle" },
    { key: "showWiki", label: vt("Trả lời nhanh: Wikipedia (ra mạng)"), type: "toggle" },
    { key: "wikiLang", label: vt("Ngôn ngữ Wikipedia"), type: "text", placeholder: "vi" },
    { key: "showRandom", label: vt("Trả lời nhanh: đồng xu, xúc xắc, số ngẫu nhiên"), type: "toggle" },
    { key: "showDates", label: vt("Trả lời nhanh: ngày tháng"), type: "toggle" },
    { key: "showWorldTime", label: vt("Trả lời nhanh: giờ ở nơi khác"), type: "toggle" },
    { key: "showNewNote", label: vt("Hiện nút cạnh ô tìm"), type: "toggle" },
    { key: "buttonAction", label: vt("Nút cạnh ô tìm làm gì (note-moi / tim-web)"), type: "select", options: ["note-moi", "tim-web"] },
    { key: "webEngine", label: vt("Trang tìm trên web"), type: "select", options: Object.keys(WEB_ENGINES) },
    { key: "newNoteText", label: vt("Chữ trên nút Note mới"), type: "text", placeholder: vt("Note mới") },
    { key: "newNoteTemplate", label: vt("Mẫu cho note mới (để trống = note trống)"), type: "file-suggest" },
    { key: "newNoteFolder", label: vt("Thư mục note mới (để trống = nơi Obsidian đặt note mới)"), type: "folder-suggest" },
    { key: "newNoteName", label: vt("Tên note mới: {{query}} chữ đang gõ, {{date}}, {{date:DD-MM}}, {{time}}"), type: "text", placeholder: "{{query}}" },
    { key: "onlyShownTypes", label: vt("Chỉ tìm các loại file đang hiện"), type: "toggle" },
    ...TYPE_FIELDS,
  ],
  render(el, inst, ctx) {
    const cfg = inst.config;
    const app = ctx.app;
    const style = filterStyleOf(cfg);
    const op = openers(ctx);
    const basePh = str(cfg.placeholder, vt("Tìm note, lệnh, phép tính…"));
    el.addClass("pdw", "pdw-sx", `is-${style}`);

    const head = el.createDiv({ cls: "pdw-sx-head" });
    const top = head.createDiv({ cls: "pdw-sx-top" });
    const pill = top.createDiv({ cls: "pdw-sx-pill" });
    const scopeB = style === "trong-o-tim" ? pill.createEl("button", { cls: "pdw-sx-scope", attr: { "aria-haspopup": "true" } }) : null;
    if (!scopeB) setIcon(pill.createSpan({ cls: "pdw-sx-glass" }), "search");
    const input = pill.createEl("input", { cls: "pdw-sx-in", type: "text", attr: { "aria-label": vt("Tìm kiếm"), autocomplete: "off", spellcheck: "false" } });
    pill.onclick = (e) => { if (e.target === pill) input.focus(); };
    if (on(cfg.showNewNote)) {
      const web = cfg.buttonAction === "tim-web";
      const nb = top.createEl("button", { cls: "pdw-sx-new" });
      setIcon(nb.createSpan(), web ? "globe" : "plus");
      nb.appendText(web ? vt("Tìm trên web") : str(cfg.newNoteText, vt("Note mới")));
      nb.onclick = async () => {
        if (web) { if (input.value.trim()) window.open(webSearchUrl(cfg.webEngine, input.value)); else input.focus(); return; }
        const f = await createNote(app, { folder: cfg.newNoteFolder, template: cfg.newNoteTemplate, name: cfg.newNoteName }, input.value);
        if (f) op.file(f, "open");
      };
    }
    const chipsEl = style === "hang-nut" ? head.createDiv({ cls: "pdw-sx-chips", attr: { role: "radiogroup", "aria-label": vt("Lọc loại") } }) : null;
    const menu = scopeB ? head.createDiv({ cls: "pdw-sx-menu" }) : null;
    // Lớp nổi dưới ô tìm (như Hearth): không chiếm chỗ trong thẻ, đè lên dashboard bên dưới.
    const panel = head.createDiv({ cls: "pdw-sx-panel", attr: { role: "listbox" } });
    const grid = panel.createDiv({ cls: "pdw-sx-grid" });
    const rail = style === "cot-trai" ? grid.createDiv({ cls: "pdw-sx-rail", attr: { role: "radiogroup", "aria-label": vt("Lọc loại") } }) : null;
    const list = grid.createDiv({ cls: "pdw-sx-list" });
    const det = grid.createDiv({ cls: "pdw-sx-det" });
    const foot = panel.createDiv({ cls: "pdw-sx-foot" });

    let chip: Chip = "all";
    let groups: Group[] = [];
    let flat: Item[] = [];
    let sel = 0;
    let seq = 0;
    let detSeq = 0;
    let counts: Record<Chip, number> | null = null;
    const count = () => (counts ??= countByChip(app));
    const label = (c: Chip) => CHIPS.find(([k]) => k === c)![1];
    // Nút lọc tự dò theo loại file có trong vault, bỏ loại người dùng tắt.
    const shown = (): Chip[] => CHIPS.map(([k]) => k).filter((k) => k === "all" || (count()[k] > 0 && cfg[`type_${k}`] !== false));
    const allowed = (): Set<Chip> | null => (on(cfg.onlyShownTypes) && cfg.onlyShownTypes !== undefined ? new Set(shown()) : null);
    const hist = (): Hist[] => { const v: unknown = app.loadLocalStorage(HIST_KEY); return Array.isArray(v) ? (v as Hist[]) : []; };
    const remember = () => app.saveLocalStorage(HIST_KEY, pushHistory(hist(), input.value, Date.now()));

    const filterButton = (parent: HTMLElement, k: Chip, cls: string, withText: boolean) => {
      const b = parent.createEl("button", { cls, attr: { role: "radio", "aria-checked": String(k === chip), "aria-label": label(k) } });
      b.toggleClass("is-on", k === chip);
      setIcon(b.createSpan({ cls: "pdw-sx-fic" }), ICON[k]);
      const n = count()[k];
      if (withText) { b.createSpan({ cls: "pdw-sx-fl", text: label(k) }); b.createEl("small", { text: fmtCount(n) }); }
      else {
        if (k === chip && k !== "all") b.createSpan({ cls: "pdw-sx-n", text: fmtCount(n) });
        b.createSpan({ cls: "pdw-sx-tip", text: k === "all" ? label(k) : `${label(k)} · ${fmtCount(n)}` });
      }
      b.onclick = (e) => { e.preventDefault(); pick(k === chip && k !== "all" ? "all" : k); };
    };
    const paintFilters = () => {
      input.placeholder = chip === "all" ? basePh : vt("Tìm trong {v0}…", { v0: label(chip).toLowerCase() });
      if (chipsEl) { chipsEl.empty(); for (const k of shown()) filterButton(chipsEl, k, "pdw-sx-chip", false); }
      if (rail) { rail.empty(); for (const k of shown()) filterButton(rail, k, "pdw-sx-rit", true); }
      if (scopeB) {
        scopeB.empty();
        setIcon(scopeB.createSpan({ cls: "pdw-sx-fic" }), ICON[chip]);
        scopeB.appendText(label(chip));
        setIcon(scopeB.createSpan({ cls: "pdw-sx-caret" }), "chevron-down");
      }
      if (menu) { menu.empty(); for (const k of shown()) filterButton(menu, k, "pdw-sx-rit", true); }
    };
    const pick = (k: Chip) => { chip = k; menu?.removeClass("is-open"); paintFilters(); update(); input.focus(); };
    if (scopeB && menu) {
      scopeB.onclick = (e) => { e.preventDefault(); menu.toggleClass("is-open", !menu.hasClass("is-open")); };
      ctx.component.registerDomEvent(activeDocument, "mousedown", (e) => {
        if (!menu.contains(e.target as Node) && !scopeB.contains(e.target as Node)) menu.removeClass("is-open");
      });
    }

    const act = (it: Item | undefined, how: How = "open") => {
      if (!it) return;
      const g = groups.find((x) => x.calc);
      if (!it.run && !it.fill && g?.calc) { void navigator.clipboard?.writeText(Number.isFinite(g.calc.raw) ? String(g.calc.raw) : g.calc.value); new Notice(vt("Đã chép {value}", { value: g.calc.value })); return; }
      if (it.fill !== undefined) { input.value = it.fill; update(); input.focus(); return; }
      if (it.file || it.icon === "dash") remember();
      it.run?.(how);
    };

    const actionMenu = (e: MouseEvent | KeyboardEvent) => {
      const it = flat[sel];
      if (!it?.run) return;
      const m = new Menu();
      m.addItem((i) => i.setTitle(vt("Mở")).setIcon("file").onClick(() => act(it)));
      if (it.file) {
        const f = it.file;
        m.addItem((i) => i.setTitle(vt("Mở trong tab mới")).setIcon("file-plus").onClick(() => act(it, "tab")));
        m.addItem((i) => i.setTitle(vt("Mở cạnh bên")).setIcon("columns-2").onClick(() => act(it, "split")));
        m.addItem((i) => i.setTitle(vt("Chép link")).setIcon("link").onClick(() => {
          void navigator.clipboard?.writeText(app.fileManager.generateMarkdownLink(f, ""));
          new Notice(vt("Đã chép link"));
        }));
        m.addItem((i) => i.setTitle(vt("Hiện trong cây thư mục")).setIcon("folder-open").onClick(() => op.folder(f)));
      }
      if (e instanceof MouseEvent) m.showAtMouseEvent(e);
      else { const r = input.getBoundingClientRect(); m.showAtPosition({ x: r.left, y: r.bottom }); }
    };

    const kb = (parent: HTMLElement, t: string) => parent.createSpan({ cls: "pdw-sx-k", text: t });
    const drawFoot = () => {
      foot.empty();
      const it = flat[sel];
      const q = input.value.trim();
      const total = groups.reduce((n, g) => n + (g.count ? Number(g.count.replace(/\D/g, "")) || g.items.length : g.items.length), 0);
      const status = groups.some((g) => g.calc) ? ""
        : groups[0]?.title === vt("Tìm gần đây") ? vt("Tìm gần đây")
        : !q && chip === "all" ? ""
        : vt("{v0}{v1} kết quả", { v0: chip !== "all" ? label(chip) + ": " : "", v1: fmtCount(total) });
      if (status) foot.createSpan({ cls: "pdw-sx-st", text: status });
      const btn = (text: string, keys: string, pri: boolean, fn: (e: MouseEvent) => void) => {
        const b = foot.createEl("button", { cls: "pdw-sx-act" + (pri ? " is-pri" : ""), text });
        kb(b, keys);
        b.onclick = fn;
      };
      if (!flat.length && !groups.some((g) => g.calc)) {
        if (q) btn(vt("Tìm trên web"), "↵", true, () => window.open(webSearchUrl(cfg.webEngine, q)));
        return;
      }
      if (it?.file) btn(vt("Tab mới"), "⌘↵", false, () => act(it, "tab"));
      if (it?.run) btn(vt("Hành động"), "⌘K", false, (e) => actionMenu(e));
      const calc = groups.find((g) => g.calc);
      btn(it?.verb ?? (calc && !it ? vt("Chép") : vt("Mở")), "↵", true, () => act(it ?? { icon: "calc", title: "" }));
    };

    const showDetail = () => {
      const my = ++detSeq;
      const it = flat[sel];
      panel.removeClass("has-det");
      if (!it || (input.value.trim() === "" && chip === "all") || input.value.trim() === "?") return;
      void fillDetail(ctx, det, it, () => my === detSeq).then((ok) => { if (ok && my === detSeq) panel.addClass("has-det"); });
    };

    const setSel = (i: number) => {
      sel = i;
      list.querySelectorAll(".pdw-sx-it").forEach((r) => r.toggleClass("is-on", Number((r as HTMLElement).dataset.i) === i));
      list.querySelector(".pdw-sx-it.is-on")?.scrollIntoView({ block: "nearest" });
      drawFoot();
      showDetail();
    };

    const draw = () => {
      list.empty();
      flat = [];
      const q = input.value.trim();
      if (!groups.length) {
        panel.removeClass("has-det");
        const none = list.createDiv({ cls: "pdw-sx-none" });
        iconTile(none, "search");
        if (q) { none.createEl("b", { text: vt("Không thấy \"{q}\"", { q }) }); none.appendText(vt("Thử bớt chữ, hoặc chọn loại khác.")); }
        else { none.createEl("b", { text: vt("Gõ để tìm") }); none.appendText(vt("Tên note, nội dung, #tag, thuộc tính:giá trị, >lệnh, phép tính.")); }
        drawFoot();
        return;
      }
      for (const g of groups) {
        const sec = list.createDiv({ cls: "pdw-sx-sec" });
        sec.createSpan({ text: g.title });
        sec.createSpan({ text: g.count ?? "" });
        if (g.calc) {
          const a = list.createDiv({ cls: "pdw-sx-ans" });
          const v = a.createDiv();
          v.createDiv({ cls: "pdw-sx-q", text: g.calc.expr });
          v.createDiv({ cls: "pdw-sx-v" + (g.calc.value.length > 14 ? " is-long" : ""), text: g.calc.value });
          a.createSpan({ cls: "pdw-sx-sp" });
          const cp = a.createEl("button", { cls: "pdw-sx-cp", text: vt("Chép") });
          kb(cp, "↵");
          cp.onclick = () => act({ icon: "calc", title: "" });
        }
        for (const it of g.items) {
          const i = flat.push(it) - 1;
          const r = list.createDiv({ cls: "pdw-sx-it" + (i === sel ? " is-on" : ""), attr: { "data-i": String(i), role: "option" } });
          iconTile(r, it.icon);
          const tx = r.createDiv({ cls: "pdw-sx-tx" });
          marked(tx.createDiv({ cls: "pdw-sx-t" }), it.title, it.mark, "b");
          if (it.path) tx.createDiv({ cls: "pdw-sx-p", text: it.path });
          if (it.snippet) marked(tx.createDiv({ cls: "pdw-sx-sn" }), it.snippet, it.mark, "mark");
          if (it.acc) r.createSpan({ cls: "pdw-sx-acc" + (/^#|:/.test(it.acc) || it.icon !== "hist" ? " is-tag" : ""), text: it.acc });
          r.onmouseenter = () => { if (sel !== i) setSel(i); };
          r.onclick = () => act(it);
        }
        const rest = g.more?.length ?? 0;
        if (rest) {
          const b = list.createEl("button", { cls: "pdw-sx-more" });
          setIcon(b.createSpan({ cls: "pdw-sx-mi" }), "chevron-down");
          b.createSpan({ text: vt("Hiện thêm {v0} kết quả", { v0: fmtCount(Math.min(rest, MORE_STEP)) }) });
          b.createEl("small", { text: vt("còn {v0}", { v0: fmtCount(rest) }) });
          b.onclick = () => { g.items.push(...g.more!.splice(0, MORE_STEP)); const keep = list.scrollTop; draw(); list.scrollTop = keep; };
        }
      }
      if (!q && chip === "all") {
        const h = list.createDiv({ cls: "pdw-sx-hint" });
        h.appendText(vt("Gõ "));
        h.createEl("code", { text: "?" });
        h.appendText(vt(" để xem mẹo tìm"));
      }
      if (sel >= flat.length) sel = 0;
      drawFoot();
      showDetail();
    };

    const textSearch = (text: string, alive: () => boolean) => {
      const engine = ENGINES.includes(cfg.engine as typeof ENGINES[number]) ? cfg.engine : "tu-tim";
      const lim = chip === "all" ? allowed() : null;
      if (engine === "quick-switcher") { groups.push(...switcherGroup(app, text, op, chip === "all" ? lim : new Set([chip]))); return; }
      if (engine === "omnisearch") {
        void omniGroup(app, text, op).then((g) => {
          if (!alive()) return;
          if (g === null) groups.push({ title: "Omnisearch", items: [{ icon: "search", title: vt("Chưa bật plugin Omnisearch"), path: vt("Cài và bật Omnisearch, hoặc đổi Bộ máy tìm về tu-tim") }] });
          else groups.push(...g);
          draw();
        });
        return;
      }
      if (on(cfg.showNotes)) groups.push(...nameGroups(ctx, text, chip, on(cfg.showDashboards), op, label(chip), lim));
      if (on(cfg.searchContent) && (chip === "all" || chip === "note") && (!lim || lim.has("note"))) {
        const named = new Set(groups.flatMap((g) => [...g.items, ...(g.more ?? [])]).map((i) => i.file?.path).filter(Boolean) as string[]);
        let content: Group | null = null;
        void scanContent(app, text, named, alive, op, (h) => {
          if (!content) { content = { title: vt("Trong nội dung"), items: [] }; groups.push(content); }
          content.items.push(h);
          content.count = String(content.items.length);
          const keep = sel;
          draw();
          if (keep < flat.length && keep !== sel) setSel(keep);
        });
      }
    };

    const update = () => {
      const my = ++seq;
      const alive = () => my === seq;
      let q = parseQuery(input.value);
      if (q.kind === "calc" && !answerOn(cfg, "showCalc", false)) q = { kind: "text", text: q.text };
      if ((q.kind === "fx" && !answerOn(cfg, "showFx", true)) || (q.kind === "wiki" && !answerOn(cfg, "showWiki", true))) q = { kind: "text", text: input.value.trim() };
      sel = 0;
      groups = [];
      // Nhóm "Đang tra…" giữ chỗ ở đầu danh sách; xong thì thay đúng nhóm đó, không xoá kết quả note bên dưới.
      const pending = (p: Promise<Group>) => {
        const ph: Group = { title: vt("Đang tra…"), items: [] };
        groups.unshift(ph);
        const put = (g: Group) => { if (!alive()) return; const i = groups.indexOf(ph); if (i >= 0) groups.splice(i, 1, g); draw(); };
        p.then(put).catch((e) => put({ title: vt("Ra mạng"), items: [{ icon: "web", title: netMsg(e) }] }));
      };
      if (q.kind === "empty") {
        if (chip === "all") { const h = historyGroup(hist()); groups = h ? [h] : []; }
        else groups = [browseGroup(app, chip, count()[chip], label(chip), op)];
      } else if (q.kind === "tips") groups = [tipsGroup()];
      else if (q.kind === "command") groups = [commandGroup(app, q.text)];
      else if (q.kind === "tag") groups = [tagGroup(app, q.text, op)];
      else if (q.kind === "prop") groups = [propGroup(app, q.key, q.value, op)];
      else if (q.kind === "calc") groups = [{ title: vt("Tính nhẩm"), items: [], calc: { expr: `${q.text} =`, value: formatNumber(q.value), raw: q.value } }];
      else if (q.kind === "fx" || q.kind === "wiki") pending(fxWikiGroup(q, str(cfg.wikiLang, "vi")));
      else {
        const now = new Date();
        const ans = (answerOn(cfg, "showRandom", false) ? randomAnswer(q.text, Math.random) : null)
          ?? (answerOn(cfg, "showDates", false) ? dateAnswer(q.text, now) : null)
          ?? (answerOn(cfg, "showWorldTime", false) ? worldTimeAnswer(q.text, now) : null);
        const ask = remoteAsk(q.text);
        const askOn = ask && answerOn(cfg, ask.kind === "weather" ? "showWeather" : "showStock", true);
        if (ans) groups.push({ title: ans.kind === "random" ? vt("Ngẫu nhiên") : ans.kind === "date" ? vt("Ngày tháng") : vt("Giờ"), items: [], calc: { expr: ans.expr, value: ans.value, raw: Number.NaN } });
        else if (ask && askOn) pending(askGroup(ask));
        textSearch(q.text, alive);
      }
      groups = groups.filter((g) => g.items.length || g.calc || g.title === vt("Đang tra…"));
      draw();
    };

    let t = 0;
    let pending = false;
    const flush = () => { window.clearTimeout(t); if (pending) { pending = false; update(); } };
    const PANEL_MIN = 320;
    const setIdle = (v: boolean) => {
      el.toggleClass("is-idle", v);
      el.closest(".grid-stack-item")?.toggleClass("pd-sx-raise", !v);
      if (v) return;
      // Lật lên trên khi phía dưới (trong vùng cuộn dashboard) không đủ chỗ mà phía trên rộng hơn.
      const box = (el.closest(".pd-scroll") ?? activeDocument.body).getBoundingClientRect();
      const h = head.getBoundingClientRect();
      panel.toggleClass("is-above", box.bottom - h.bottom < PANEL_MIN && h.top - box.top > box.bottom - h.bottom);
    };
    input.onfocus = () => { pill.addClass("is-focus"); setIdle(false); };
    ctx.component.registerDomEvent(activeDocument, "mousedown", (e) => {
      // Bấm ra ngoài thì ẩn kết quả, giữ chữ đã gõ; focus lại ô thì hiện lại. Menu Hành động nằm ngoài `el` nên bỏ qua.
      const t = e.target as HTMLElement;
      if (!el.contains(t) && !t.closest?.(".menu")) setIdle(true);
    });
    input.onblur = () => pill.removeClass("is-focus");
    input.oninput = () => { setIdle(false); window.clearTimeout(t); pending = true; t = window.setTimeout(() => { pending = false; update(); }, DEBOUNCE); };
    input.onkeydown = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        flush();
        if (flat.length) setSel((sel + (e.key === "ArrowDown" ? 1 : flat.length - 1)) % flat.length);
      } else if (e.key === "Enter") {
        e.preventDefault();
        flush();
        if (!flat.length && !groups.some((g) => g.calc)) { const q = input.value.trim(); if (q) window.open(webSearchUrl(cfg.webEngine, q)); return; }
        act(flat[sel] ?? { icon: "calc", title: "" }, mod ? "tab" : "open");
      } else if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        flush();
        actionMenu(e);
      } else if (e.key === "Escape") {
        input.value = "";
        update();
        input.blur();
        if (chip === "all") setIdle(true);
      }
    };
    paintFilters();
    update();
    setIdle(true);
    return () => window.clearTimeout(t);
  },
};
