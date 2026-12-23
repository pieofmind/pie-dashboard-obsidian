import { HERO_ICON } from "./settings/settings-search";
import { TFile, setIcon } from "obsidian";
import { openNote, animPaused } from "./prefs";
import { bgStyle } from "./data/dashboard-bg";
import { guardUrl } from "./data/net-gate";
import { renderSafely } from "./widgets/widget-error";
import { periodProgress, sidebarNavModel } from "./widgets/sidebar-nav";
import { DashboardDef } from "./types";
import { contentMaxWidth } from "./data/content-width";
import { bgPatternSvg } from "./data/bg-patterns";
import { findTheme, normalizeLegacyTheme, withBuiltinTheme } from "./theme-roles";
import { DRAFT_ID, userThemes } from "./theme-store";
import { applyThemeSurface, getThemePreset } from "./themes";
import type { DashboardView } from "./view";
import { openDashboardSwitcher } from "./view-switcher";
import { locale, vt, lang } from "./i18n";

/** Obsidian đang ở theme tối? (class do chính Obsidian gắn lên body). */
export function obsidianIsDark(dv: DashboardView): boolean {
  return activeDocument.body.classList.contains("theme-dark");
}

export function applyDashboardTheme(dv: DashboardView, root: HTMLElement, dashboard: DashboardDef | null): void {
  // Root-cause fix (S1.5): dùng thẳng dashboard.theme (đã full field) thay vì re-derive từ
  // getThemePreset(id) — cách cũ luôn nạp lại preset gốc, xoá mất mọi override accent/card/
  // density/radius mà popover Giao diện lưu qua updateDashboardMeta().
  // Theme cũ (cozy, academia…) đọc ra thành Theme mới gần nhất, Kiểu dáng giữ nguyên; dữ liệu không bị ghi đè.
  let theme = normalizeLegacyTheme(dashboard?.theme) ?? normalizeLegacyTheme(getThemePreset(undefined))!;
  // Theme của bạn đã bị xoá/mất file: hiện Pie (chỉ hiển thị, không ghi đè dữ liệu).
  if (theme.id.startsWith("user-") && !findTheme(theme.id)) theme = withBuiltinTheme(theme, "pie");
  // Bản nháp Tuỳ chỉnh màu chưa lưu của dashboard này: vẫn hiện để xem (không ghi vào dữ liệu).
  if (dashboard && userThemes?.draftFor(dashboard.id)) theme = { ...theme, id: DRAFT_ID };
  // Bề mặt theme (attr + biến inline) bơm qua MỘT spec chung với PdModal — xem themes.ts.
  applyThemeSurface(root, theme, obsidianIsDark(dv));
  // Độ rộng nội dung: gắn ở root để đổi từ popover (không vẽ lại .pd-main) vẫn ăn ngay.
  const maxW = contentMaxWidth(theme.contentWidth);
  if (maxW) root.style.setProperty("--pd-content-max", `${maxW}px`);
  else root.style.removeProperty("--pd-content-max");
  // E5e — đổi density (data-density ở trên) đổi luôn --pd-gap; grid đã tồn tại (vd đổi từ popover
  // Giao diện, không renderAll) thì bơm margin mới ngay để khe GIỮA widget đổi theo, không cần reload.
  if (dv.grid && dv.gridEl) {
    dv.grid.margin(readGapPx(dv, dv.gridEl));
  }
}

/** Đọc token --pd-gap (đổi theo density qua CSS) để dùng làm margin gridstack (E5e).
 *  el phải đã attach DOM (data-density/data-theme đã set) để computed style đúng; fallback contentEl rồi 8px. */
export function readGapPx(dv: DashboardView, el: HTMLElement): number {
  const fromEl = parseInt(getComputedStyle(el).getPropertyValue("--pd-gap"), 10);
  if (!Number.isNaN(fromEl)) return fromEl;
  const fromRoot = parseInt(getComputedStyle(dv.contentEl).getPropertyValue("--pd-gap"), 10);
  return Number.isNaN(fromRoot) ? 8 : fromRoot;
}

/** Khối đầu trang của bố cục tìm kiếm: icon + tên dashboard + widget Thanh tìm kiếm (có nút Note mới, hàng lọc loại file). */
export function renderSearchHero(dv: DashboardView, root: HTMLElement, dashboard: DashboardDef): void {
  const hero = root.createDiv({ cls: "pd-hero" });
  const title = hero.createDiv({ cls: "pd-hero-title" });
  setIcon(title.createDiv({ cls: "pd-hero-ic" }), `${(dv.store.getSettings().searchBar?.heroIcon || HERO_ICON) as string}`);
  title.createEl("h1", { text: dashboard.name });
  const def = dv.registry.get("search-bar");
  if (!def || !dv.renderCmp) return;
  const host = hero.createDiv({ cls: "pd-hero-search" });
  const inst = { id: `pd-hero-${dashboard.id}`, type: "search-bar", x: 0, y: 0, w: 8, h: 3, config: { ...(dv.store.getSettings().searchBar ?? {}) } };
  const cleanup = renderSafely("search-bar", host, () => def.render(host, inst, { app: dv.app, editMode: false, component: dv.renderCmp!, data: dv.data }));
  if (typeof cleanup === "function") dv.renderCmp.register(cleanup);
}

export function renderDashboardCover(dv: DashboardView, root: HTMLElement, dashboard: DashboardDef | null): void {
  const cover = dashboard?.cover;
  if (!cover || cover.kind === "none") return;
  const el = root.createDiv({ cls: "pd-dashboard-cover" });
  el.style.height = `${cover.height || 150}px`;
  const hasImg = (cover.kind === "image" || cover.kind === "url") && !!cover.src;
  if (hasImg) {
    const img = el.createEl("img");
    img.onerror = () => img.remove(); // ảnh hỏng → lộ nền cover, không hiện biểu tượng ảnh vỡ
    img.src = resolveVaultImage(dv, cover.src!);
    img.style.objectPosition = cover.position || "center";
  }
  // Title block: avatar 44px + H1 đè lên đáy cover (khớp mockup pd-titlewrap).
  const first = dashboard?.widgets?.[0];
  if (dashboard && first?.type !== "banner") {
    const copy = root.createDiv({ cls: "pd-dashboard-cover-copy" });
    const avatar = copy.createDiv({ cls: "pd-dashboard-cover-avatar" });
    if (cover.avatar || hasImg) {
      const aimg = avatar.createEl("img");
      aimg.onerror = () => aimg.remove();
      aimg.src = resolveVaultImage(dv, cover.avatar || cover.src!);
    }
    copy.createEl("h1", { cls: "pd-dashboard-cover-title", text: dashboard.name });
  }
}

/** Ảnh nền nằm sau vùng cuộn (không trôi khi cuộn); thẻ trong suốt nhờ data-bg + --pd-card-alpha. */
export function renderBackground(dv: DashboardView, body: HTMLElement, dashboard: DashboardDef | null): void {
  const bg = bgStyle(dashboard?.theme?.background);
  if (!bg) return;
  const el = createDiv({ cls: "pd-bg" + (bg.placement === "banner" ? " is-banner" : "") });
  if (bg.pattern) {
    // Nền SVG tự vẽ (chuỗi tĩnh trong data/bg-patterns.ts, không lấy từ người dùng) → parse thành nút SVG.
    const svg = new DOMParser().parseFromString(bgPatternSvg(bg.pattern), "image/svg+xml").documentElement;
    el.addClass("is-pattern");
    el.appendChild(activeDocument.importNode(svg, true));
  } else {
    const url = guardUrl(resolveVaultImage(dv, bg.src));
    if (!url) return;
    el.style.backgroundImage = `url("${url.replace(/"/g, "%22")}")`;
  }
  body.prepend(el);
  el.style.opacity = String(bg.opacity);
  if (bg.blur) el.style.filter = `blur(${bg.blur}px)`;
}

export function resolveVaultImage(dv: DashboardView, src: string): string {
  if (/^https?:\/\//.test(src)) return src;
  const clean = src.replace(/^\[\[|\]\]$/g, "").trim();
  const linked = dv.app.metadataCache.getFirstLinkpathDest(clean, "");
  if (linked) return dv.app.vault.getResourcePath(linked);
  const byPath = dv.app.vault.getAbstractFileByPath(clean);
  if (byPath instanceof TFile) return dv.app.vault.getResourcePath(byPath);
  return src;
}

export function renderSidebar(dv: DashboardView, root: HTMLElement): void {
  const sb = root.createDiv({ cls: "pd-sidebar" });

  // Khối "Bàn chỉ huy": giờ + ngày + 3 vòng tiến độ Năm/Quý/Tuần (số thật, tính lại mỗi lần cập nhật).
  const hero = sb.createDiv({ cls: "pd-sb-hero" });
  const time = hero.createDiv({ cls: "pd-sb-time" });
  const date = hero.createDiv({ cls: "pd-sb-date" });
  const svg = hero.createSvg("svg", { cls: "pd-sb-rings", attr: { viewBox: "0 0 88 88", width: "62", height: "62" } });
  const legend = hero.createDiv({ cls: "pd-sb-legend" });
  const RINGS: Array<[string, number]> = [[vt("Năm"), 38], [vt("Quý"), 27], [vt("Tuần"), 16]];
  const arcs = RINGS.map(([, r], i) => {
    svg.createSvg("circle", { cls: "pd-sb-ring-track", attr: { r: String(r), cx: "44", cy: "44" } });
    return svg.createSvg("circle", { cls: ["pd-sb-ring-arc", `pd-sb-ring-${i}`], attr: { r: String(r), cx: "44", cy: "44", transform: "rotate(-90 44 44)" } });
  });
  const legendEls = RINGS.map((_ring, i) => {
    const li = legend.createSpan();
    li.createEl("i", { cls: `pd-sb-ring-${i}` });
    return li.createSpan();
  });
  const upd = () => {
    const d = new Date();
    time.setText(String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"));
    date.setText(d.toLocaleDateString(locale(), { weekday: "long", day: "2-digit", month: lang() === "en" ? "short" : "2-digit" }));
    periodProgress(d).forEach((pct, i) => {
      const C = 2 * Math.PI * RINGS[i][1];
      arcs[i].setAttr("stroke-dasharray", `${(C * pct) / 100} ${C}`);
      legendEls[i].setText(`${RINGS[i][0]} ${pct}%`);
    });
  };
  upd();
  const iv = window.setInterval(() => animPaused(sb) || upd(), 15000);
  dv.cleanups.push(() => window.clearInterval(iv));

  // Ô tìm = mở bảng chọn dashboard có sẵn (không dựng tìm kiếm thứ hai).
  const find = sb.createDiv({ cls: "pd-sb-find", attr: { role: "button" } });
  setIcon(find.createSpan({ cls: "pd-sb-find-ic" }), "search");
  find.createSpan({ text: vt("Tìm dashboard…") });
  find.onclick = (e) => openDashboardSwitcher(dv, e);

  // S14.4 — nav HOẠT ĐỘNG: mặc định liệt kê dashboard (bấm = chuyển); cấu hình được qua
  // active.sidebarNav (nhóm + mục note/command/url/dashboard). Logic thuần ở widgets/sidebar-nav.
  const active = dv.store.getActive();
  const dashRefs = dv.store.getAll().map((d) => ({ id: d.id, name: d.name }));
  const model = sidebarNavModel(active?.sidebarNav, dashRefs, active?.id ?? "");
  const byId = new Map(dv.store.getAll().map((d) => [d.id, d]));
  model.forEach((g) => {
    const grp = sb.createDiv({ cls: "pd-sb-group" });
    if (g.label) grp.createDiv({ cls: "pd-sb-eyebrow", text: g.label });
    g.items.forEach((it) => {
      const clickable = it.action.kind !== "none";
      const nav = grp.createDiv({
        cls: "pd-sb-nav" + (it.active ? " active" : "") + (clickable ? " is-clickable" : ""),
        attr: clickable ? { role: "button" } : {},
      });
      const dash = it.action.kind === "dashboard" ? byId.get(it.action.value) : undefined;
      const sq = nav.createSpan({ cls: "pd-sb-navic" });
      if (dash?.theme?.accent) sq.style.setProperty("--pd-sb-sq", dash.theme.accent);
      setIcon(sq, it.icon ?? (dash ? "layout-grid" : "circle"));
      nav.createSpan({ cls: "pd-sb-navlabel", text: it.label });
      if (dash) nav.createSpan({ cls: "pd-sb-navcount", text: String(dash.widgets.length) });
      if (clickable) nav.onclick = () => runNavAction(dv, it.action);
    });
  });
}

/** Thực thi hành động nav — chuyển dashboard / mở note / lệnh / URL. Nơi DUY NHẤT chạm API. */
export function runNavAction(dv: DashboardView, action: import("./widgets/sidebar-nav").NavAction): void {
  if (action.kind === "dashboard") {
    void dv.store.setActive(action.value).then(() => dv.renderAll());
  } else if (action.kind === "note") {
    openNote(dv.app, action.value);
  } else if (action.kind === "command") {
    (dv.app as unknown as { commands: { executeCommandById(id: string): boolean } }).commands.executeCommandById(action.value);
  } else if (action.kind === "url") {
    window.open(action.value, "_blank");
  }
}
