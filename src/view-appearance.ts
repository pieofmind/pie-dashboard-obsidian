import { COMPARE_MODES, COMPARE_MODE_LABEL, COMPARE_PERIODS, COMPARE_PERIOD_LABEL, type CompareMode, type ComparePeriod, type CompareSetting } from "./data/compare-period";
import { Notice, setIcon } from "obsidian";
import { renderBgControls } from "./bg-controls";
import { labelColorRows } from "./data/label-colors";
import { roleVar } from "./widgets/chart-models";
import { SidebarNavModal } from "./modals/sidebar-nav-modal";
import { DashboardDef, DashboardThemeConfig } from "./types";
import { CONTENT_WIDTH, contentMaxWidth } from "./data/content-width";
import { BUILTIN_THEMES, defaultVariant, findTheme, getUserThemes, normalizeLegacyTheme, resolveThemeRoles, withBuiltinTheme } from "./theme-roles";
import { DEFAULT_TARGET, ThemeManagerModal } from "./modals/theme-manager-modal";
import { DRAFT_ID, userThemes } from "./theme-store";
import { applyThemeSurface, FONT_CHOICES, getThemePreset, safeFontName } from "./themes";
import { sidebarHidden } from "./view-helpers";
import type { DashboardView } from "./view";
import { closeAllPopovers, positionPopoverNearAnchor } from "./view-switcher";
import { openAppearance, openSaveTemplate } from "./view-data-menu";
import { applyDashboardTheme, obsidianIsDark, renderBackground, resolveVaultImage } from "./view-chrome";
import { vt } from "./i18n";

/** Popover Giao diện (S1.5): theme preset + accent + card style + mật độ + bo góc. Neo cạnh nút rail. */
export function openAppearanceMenu(dv: DashboardView, e: MouseEvent): void {
  if (dv.appearanceEl) {
    closeAppearance(dv);
    return;
  }
  closeAllPopovers(dv);
  const anchor = e.currentTarget as HTMLElement;
  const host = dv.bodyEl ?? dv.contentEl;
  const pop = host.createDiv({ cls: "pd-pop pd-ap-pop" });
  positionPopoverNearAnchor(dv, pop, anchor);
  dv.appearanceEl = pop;
  renderAppearanceContent(dv, pop);
}

export function closeAppearance(dv: DashboardView): void {
  if (!dv.appearanceEl) return;
  dv.appearanceEl.remove();
  dv.appearanceEl = null;
}

/** Nội dung popover Giao diện — đọc dashboard.theme hiện tại (đã fallback theo applyDashboardTheme). */
export function renderAppearanceContent(dv: DashboardView, pop: HTMLElement): void {
  pop.empty();
  const active = dv.store.getActive();
  if (!active) {
    pop.createDiv({ cls: "pd-pop-empty", text: vt("Không có dashboard đang mở") });
    return;
  }
  const theme = active.theme || getThemePreset(undefined);

  pop.createDiv({ cls: "pd-pop-head", text: vt("Giao diện") });
  const body = pop.createDiv({ cls: "pd-ap-body" });

  // THEME (ADR-0011) — chọn Theme + Chế độ ngay đầu popover.
  renderThemeGroup(dv, body, active, theme, pop);
  // Màu tuỳ chỉnh kiểu cũ (nhấn + nền) còn dùng được cho dashboard đang ở "Tuỳ chỉnh", tới khi có bảng sửa Vai trò.
  if (theme.id === "custom") {
    const colorGrp = apGroup(dv, body, vt("Màu tuỳ chỉnh"));
    const row = colorGrp.createDiv({ cls: "pd-ap-row pd-ap-colors" });
    const picker = (label: string, value: string, key: "accent" | "surface") => {
      const lbl = row.createEl("label", { cls: "pd-ap-color" });
      const sw = lbl.createSpan({ cls: "pd-ap-color-sw" });
      sw.style.background = value;
      lbl.createSpan({ text: label });
      const input = lbl.createEl("input", { type: "color" });
      input.value = /^#[0-9a-f]{6}$/i.test(value) ? value : "#808080";
      input.onchange = () => void applyThemePatch(dv, active.id, { ...theme, [key]: input.value }, pop);
    };
    picker(vt("Màu nhấn"), theme.accent, "accent");
    picker(vt("Màu nền"), theme.surface, "surface");
  }

  // FONT — tiêu đề và nội dung tách riêng; chọn sẵn hoặc gõ tên font đã cài trên máy.
  const fontSec = apGroup(dv, body, vt("Chữ"));
  const legacyBody = theme.font === "serif" ? "serif" : theme.font === "mono" ? "mono" : "obsidian";
  renderFontRow(dv, fontSec, vt("Tiêu đề"), theme.headFont || "obsidian", (v) => void applyThemePatch(dv, active.id, { ...theme, headFont: v }, pop));
  renderThemeSeg(dv, 
    fontSec,
    vt("Kiểu chữ tiêu đề"),
    [
      ["", vt("Mặc định")],
      ["normal", "Aa"],
      ["upper", "AA"],
    ],
    theme.headCase ?? "",
    (v) => void applyThemePatch(dv, active.id, { ...theme, headCase: (v || undefined) as DashboardThemeConfig["headCase"] }, pop),
  );
  renderFontRow(dv, fontSec, vt("Nội dung"), theme.bodyFont || legacyBody, (v) => void applyThemePatch(dv, active.id, { ...theme, bodyFont: v }, pop));

  const cardGrp = apGroup(dv, body, vt("Thẻ"));

  // KIỂU CARD / MẬT ĐỘ / BO GÓC — enum sẵn có trong DashboardThemeConfig.
  renderThemeSeg(dv, 
    cardGrp,
    vt("Kiểu thẻ"),
    [
      ["solid", "Solid"],
      ["outlined", vt("Viền")],
      ["glass", vt("Kính")],
      ["flat", vt("Phẳng")],
    ],
    theme.cardStyle,
    (v) => void applyThemePatch(dv, active.id, { ...theme, cardStyle: v as DashboardThemeConfig["cardStyle"] }, pop)
  );
  renderThemeSeg(dv, 
    cardGrp,
    vt("Mật độ"),
    [
      ["compact", vt("Gọn")],
      ["cozy", vt("Vừa")],
      ["spacious", vt("Thoáng")],
    ],
    theme.density,
    (v) => void applyThemePatch(dv, active.id, { ...theme, density: v as DashboardThemeConfig["density"] }, pop)
  );
  // "Bo góc" mockup vẽ slider 0-20px, nhưng DashboardThemeConfig.radius là enum (soft/sharp/round),
  // không phải số — dùng segmented 3 nấc thay slider liên tục để tránh thêm field schema mới.
  renderThemeSeg(dv, 
    cardGrp,
    vt("Bo góc"),
    [
      ["sharp", vt("Sắc")],
      ["soft", vt("Mềm")],
      ["round", vt("Tròn")],
    ],
    theme.radius,
    (v) => void applyThemePatch(dv, active.id, { ...theme, radius: v as DashboardThemeConfig["radius"] }, pop)
  );

  // Bố cục đầu trang: Dữ liệu (ảnh bìa + lưới) · Tìm kiếm (tiêu đề + thanh tìm giữa trang).
  const pageGrp = apGroup(dv, body, "Trang");
  renderThemeSeg(dv, 
    pageGrp,
    vt("Bố cục"),
    [
      ["data", vt("Dữ liệu")],
      ["search", vt("Tìm kiếm")],
    ],
    active.layout === "search" ? "search" : "data",
    async (v) => {
      await dv.store.updateDashboardMeta(active.id, { layout: v === "search" ? "search" : "data" });
      closeAppearance(dv);
      dv.renderAll();
    }
  );

  // S14.2 — ẩn/hiện sidebar (thanh trang trí trái). Segment cho khớp các mục khác trong popover.
  renderThemeSeg(dv, 
    pageGrp,
    "Sidebar",
    [
      ["show", vt("Hiện")],
      ["hide", vt("Ẩn")],
    ],
    sidebarHidden(active) ? "hide" : "show",
    async (v) => {
      await dv.store.updateDashboardMeta(active.id, { hideSidebar: v === "hide" });
      closeAppearance(dv);
      dv.renderAll();
    }
  );

  // Độ rộng nội dung: Toàn màn (mặc định) hoặc Giới hạn = mức trần px, màn hẹp hơn vẫn co lại.
  const maxW = contentMaxWidth(theme.contentWidth);
  renderThemeSeg(dv, 
    pageGrp,
    vt("Độ rộng"),
    [
      ["full", vt("Toàn màn")],
      ["max", vt("Giới hạn")],
    ],
    maxW ? "max" : "full",
    (v) => void applyThemePatch(dv, active.id, { ...theme, contentWidth: v === "max" ? CONTENT_WIDTH.dflt : undefined }, pop)
  );
  if (maxW) {
    const line = pageGrp.createDiv({ cls: "pd-ap-row pd-ap-width" });
    const head = line.createDiv({ cls: "pd-bgc-head" });
    head.createSpan({ text: vt("Rộng tối đa") });
    const out = head.createSpan({ cls: "pd-bgc-val", text: `${maxW}px` });
    const { min, max, step } = CONTENT_WIDTH;
    const input = line.createEl("input", { cls: "pd-bgc-range", type: "range", attr: { min, max, step, "aria-label": vt("Rộng tối đa") } });
    input.value = String(maxW);
    const paint = () => { input.style.setProperty("--p", `${((Number(input.value) - min) / (max - min)) * 100}%`); out.setText(`${input.value}px`); };
    paint();
    input.oninput = paint;
    input.onchange = () => void applyThemePatch(dv, active.id, { ...theme, contentWidth: Number(input.value) }, pop);
  }

  renderBgControls(dv.app, body, theme.background, (src) => resolveVaultImage(dv, src), (background) =>
    void applyThemePatch(dv, active.id, { ...theme, background }, pop)
  );

  renderLabelColors(dv, body, active);
  renderCompareDefault(dv, body, active);

  const foot = pop.createDiv({ cls: "pd-pop-foot" });
  // S14.6 — trình sửa menu sidebar (trước chỉ sửa được bằng cách vá data.json tay).
  const navItem = foot.createDiv({ cls: "pd-pop-footitem" });
  setIcon(navItem.createSpan(), "list-tree");
  navItem.createSpan({ text: vt("Sửa menu sidebar…") });
  navItem.onclick = () => {
    closeAppearance(dv);
    new SidebarNavModal(
      dv.app,
      active.sidebarNav,
      dv.store.getAll().map((d) => ({ id: d.id, name: d.name })),
      async (cfg) => {
        await dv.store.updateDashboardMeta(active.id, { sidebarNav: cfg });
        dv.renderAll();
      }
    ).open();
  };
  const advItem = foot.createDiv({ cls: "pd-pop-footitem" });
  setIcon(advItem.createSpan(), "sliders-horizontal");
  advItem.createSpan({ text: vt("Cover & quyền truy cập…") });
  advItem.onclick = () => {
    closeAppearance(dv);
    openAppearance(dv);
  };
  const saveItem = foot.createDiv({ cls: "pd-pop-footitem" });
  setIcon(saveItem.createSpan(), "save");
  saveItem.createSpan({ text: vt("Lưu làm template…") });
  saveItem.onclick = () => {
    closeAppearance(dv);
    openSaveTemplate(dv);
  };
}

/** #59 — So sánh mặc định cho mọi widget của dashboard (widget ghi đè trong cài đặt widget). */
export function renderCompareDefault(dv: DashboardView, body: HTMLElement, active: DashboardDef): void {
  const cur = dv.tempCompare ?? active.compare ?? { mode: "off" as const, period: "month" as const };
  const grp = apGroup(dv, body, vt("So sánh"));
  const save = async (compare: CompareSetting) => {
    await dv.store.updateDashboardMeta(active.id, { compare });
    dv.tempCompare = undefined;
    closeAppearance(dv);
    dv.renderAll();
  };
  renderThemeSeg(dv, grp, vt("So sánh"), COMPARE_MODES.map((m) => [m, COMPARE_MODE_LABEL[m]] as [string, string]), cur.mode, (v) => void save({ ...cur, mode: v as CompareMode }));
  if (cur.mode !== "off")
    renderThemeSeg(dv, grp, vt("Kỳ"), COMPARE_PERIODS.map((p) => [p, COMPARE_PERIOD_LABEL[p]] as [string, string]), cur.period, (v) => void save({ ...cur, period: v as ComparePeriod }));
}

/** #45 — ô Phân loại của nhãn trên dashboard đang xem (ghi im lặng khi nhãn mới). */
export function labelSlot(dv: DashboardView, label: string): string | undefined {
  const id = dv.store.getActive()?.id;
  return id ? dv.store.labelSlot(id, label) : undefined;
}

/** #45 — mục "Màu theo nhãn" của popover Giao diện (chỉ xem): nhãn đang dùng + ô Phân loại; hết ô ghi "Khác". */
export function renderLabelColors(dv: DashboardView, body: HTMLElement, active: DashboardDef): void {
  const rows = labelColorRows(active.labelColors);
  const grp = apGroup(dv, body, vt("Màu theo nhãn"));
  if (!rows.length) {
    grp.createDiv({ cls: "pd-ap-hint pd-ap-lc-empty", text: vt("Chưa có nhãn nào được tô màu") });
    return;
  }
  for (const r of rows) {
    const row = grp.createDiv({ cls: "pd-ap-row pd-ap-lc-row", attr: { "data-slot": r.slot } });
    row.createSpan({ cls: "pd-ap-lc-dot" }).style.background = roleVar(r.slot);
    row.createSpan({ cls: "pd-ap-rowlbl pd-ap-lc-label", text: r.label });
    row.createSpan({ cls: "pd-ap-hint pd-ap-lc-slot", text: r.name });
  }
}

/** Nhóm THEME của popover Giao diện: Theme đang dùng, ô chọn 7 Theme có sẵn, Chế độ (khoá khi Theme chỉ có một bản). */
export function renderThemeGroup(dv: DashboardView, body: HTMLElement, active: DashboardDef, theme: DashboardThemeConfig, pop: HTMLElement): void {
  const shown = normalizeLegacyTheme(theme) ?? theme;
  const r = resolveThemeRoles(shown.id, shown.mode, obsidianIsDark(dv));
  const grp = apGroup(dv, body, "Theme");
  const cur = grp.createDiv({ cls: "pd-ap-themecur" });
  const dots = cur.createSpan({ cls: "pd-ap-themedots" });
  if (r) [r.roles.bg, r.roles.accent, r.roles.t3, r.roles.ok, r.roles.bad].forEach((c) => (dots.createSpan().style.background = c));
  cur.createSpan({ cls: "pd-ap-themename", text: findTheme(shown.id)?.label ?? (shown.label || shown.id) });
  cur.createSpan({ cls: "pd-ap-hint pd-ap-thememode", text: !r ? vt("màu tuỳ chỉnh") : r.mode === "dark" ? vt("tối") : vt("sáng") });
  grp.createDiv({ cls: "pd-ap-sublbl", text: vt("Có sẵn") });
  const tiles = grp.createDiv({ cls: "pd-ap-themes" });
  const want = r?.mode ?? (obsidianIsDark(dv) ? "dark" : "light");
  const pending = userThemes?.draftFor(active.id);
  if (pending) {
    const d = grp.createDiv({ cls: "pd-ap-draft" });
    d.createSpan({ text: vt("Đang xem bản nháp chưa lưu: {name}", { name: pending.data.name }) });
    const again = d.createEl("button", { cls: "pd-ap-draftbtn", text: vt("Sửa tiếp / Lưu") });
    again.onclick = () => { closeAppearance(dv); openThemeManager(dv, active.id, true); };
    const drop = d.createEl("button", { cls: "pd-ap-draftbtn", text: vt("Bỏ") });
    drop.onclick = () => { userThemes.setDraft(null); applyDashboardTheme(dv, dv.contentEl, dv.store.getActive()); renderAppearanceContent(dv, pop); };
  }
  [...BUILTIN_THEMES, ...getUserThemes().filter((t) => t.id !== DRAFT_ID)].forEach((def) => {
    // Ô màu theo Mode đang xem (Theme chỉ một bản thì lấy bản đó).
    const v = def.variants[want] ?? def.variants.auto ?? defaultVariant(def.id)!;
    const tile = tiles.createEl("button", { cls: "pd-ap-th" + (def.id === shown.id ? " is-on" : ""), attr: { title: def.label, "aria-label": def.label } });
    tile.createSpan({ cls: "pd-ap-th-sw" }).style.background = `linear-gradient(135deg, ${v.card} 50%, ${v.accent} 50%)`;
    tile.createSpan({ cls: "pd-ap-th-nm", text: def.label });
    tile.onclick = () => {
      if (userThemes?.draftFor(active.id)) userThemes.setDraft(null); // chọn Theme khác = bỏ bản nháp
      void applyThemePatch(dv, active.id, withBuiltinTheme(theme, def.id), pop);
    };
  });
  if (r) {
    renderThemeSeg(dv, 
      grp,
      vt("Chế độ"),
      [["light", vt("Sáng")], ["dark", vt("Tối")], ["auto", vt("Theo Obsidian")]],
      r.locked || shown.mode === "light" || shown.mode === "dark" ? r.mode : "auto",
      (v) => void applyThemePatch(dv, active.id, { ...theme, mode: v as DashboardThemeConfig["mode"] }, pop),
      r.locked
    );
    if (r.locked) grp.createDiv({ cls: "pd-ap-hint", text: vt("{label} chỉ có Mode {v1} — Chế độ khoá theo Theme.", { label: findTheme(shown.id)?.label ?? "", v1: r.mode === "dark" ? vt("tối") : vt("sáng") }) });
  }
  const acts = grp.createDiv({ cls: "pd-ap-themeacts" });
  const custom = acts.createEl("button", { cls: "pd-ap-custom", text: vt("Tuỳ chỉnh màu") });
  custom.onclick = () => {
    closeAppearance(dv);
    openThemeManager(dv, active.id, true);
  };
  const manage = acts.createEl("button", { cls: "pd-ap-manage mod-cta", text: vt("Quản lý Theme…") });
  manage.onclick = () => {
    closeAppearance(dv);
    openThemeManager(dv, active.id);
  };
}

/** Hộp thoại Quản lý Theme (#17): áp Theme có sẵn cho một dashboard hoặc làm Theme mặc định cho dashboard mới. */
export function openThemeManager(dv: DashboardView, initialId: string, editNow = false): void {
  const defaultBase = () => dv.store.getSettings().defaultTheme ?? getThemePreset("obsidian");
  new ThemeManagerModal(dv.app, {
    targets: () => [
      ...dv.store.getAll().map((d) => ({ key: d.id, label: d.name })),
      { key: DEFAULT_TARGET, label: vt("Dashboard mới (mặc định)") },
    ],
    initialTarget: initialId,
    editNow,
    themeOf: (key) =>
      normalizeLegacyTheme(key === DEFAULT_TARGET ? defaultBase() : dv.store.getAll().find((d) => d.id === key)?.theme) ?? getThemePreset("obsidian"),
    apply: async (key, themeId) => {
      if (key === DEFAULT_TARGET) {
        await dv.store.updateSettings({ defaultTheme: withBuiltinTheme(normalizeLegacyTheme(defaultBase())!, themeId) });
        return;
      }
      const base = normalizeLegacyTheme(dv.store.getAll().find((d) => d.id === key)?.theme) ?? getThemePreset("obsidian");
      await dv.store.updateDashboardMeta(key, { theme: withBuiltinTheme(base, themeId) });
      if (dv.store.getActive()?.id === key) {
        applyDashboardTheme(dv, dv.contentEl, dv.store.getActive());
        if (dv.bodyEl) {
          dv.bodyEl.querySelector(":scope > .pd-bg")?.remove();
          renderBackground(dv, dv.bodyEl, dv.store.getActive());
        }
      }
    },
    preview: (key, themeId, mode) => {
      const active = dv.store.getActive();
      if (!active || active.id !== key) return; // chỉ xem trước trên dashboard đang mở
      if (!themeId) return applyDashboardTheme(dv, dv.contentEl, active);
      const base = normalizeLegacyTheme(active.theme) ?? getThemePreset("obsidian");
      // accent rỗng: Nhấn của bản nháp, không phải Nhấn cũ của dashboard (không thành "ghi đè").
      applyThemeSurface(dv.contentEl, { ...base, id: themeId as DashboardThemeConfig["id"], accent: "", ...(mode ? { mode } : {}) }, obsidianIsDark(dv));
    },
    onDeleted: async (themeId) => {
      const s = dv.store.getSettings();
      const fb = s.defaultTheme && s.defaultTheme.id !== themeId && findTheme(s.defaultTheme.id) ? s.defaultTheme.id : "pie";
      for (const d of dv.store.getAll()) {
        if (d.theme?.id === themeId) await dv.store.updateDashboardMeta(d.id, { theme: withBuiltinTheme(d.theme, fb) });
      }
      if (s.defaultTheme?.id === themeId) await dv.store.updateSettings({ defaultTheme: withBuiltinTheme(s.defaultTheme, "pie") });
      applyDashboardTheme(dv, dv.contentEl, dv.store.getActive());
    },
    obsidianIsDark: () => obsidianIsDark(dv),
  }).open();
}

/** Segmented control tái dùng cho Kiểu card / Mật độ / Bo góc. */
/** Một hàng chọn font: danh sách sẵn + "Font khác…" (gõ tên font đã cài; tên lạ bị lọc). */
export function renderFontRow(dv: DashboardView, parent: HTMLElement, label: string, value: string, onSave: (v: string) => void): void {
  const row = parent.createDiv({ cls: "pd-ap-row pd-ap-fontrow" });
  row.createSpan({ cls: "pd-ap-rowlbl", text: label });
  const known = FONT_CHOICES.some(([v]) => v === value);
  const sel = row.createEl("select", { cls: "dropdown" });
  FONT_CHOICES.forEach(([v, l]) => sel.createEl("option", { value: v, text: l }));
  sel.createEl("option", { value: "__other", text: vt("Font khác…") });
  sel.value = known ? value : "__other";
  const input = parent.createEl("input", { type: "text", cls: "pd-ap-fontname", attr: { placeholder: vt("Tên font đã cài, vd Be Vietnam Pro") } });
  input.value = known ? "" : value;
  input.toggle(!known);
  sel.onchange = () => {
    if (sel.value === "__other") {
      input.toggle(true);
      input.focus();
    } else onSave(sel.value);
  };
  input.onchange = () => {
    const name = safeFontName(input.value);
    if (name) onSave(name);
    else new Notice(vt("Tên font chỉ gồm chữ, số, khoảng trắng hoặc gạch nối"));
  };
}

/** Một nhóm trong popover Giao diện: nhãn nhóm + khối chứa các hàng (nhãn trái, ô chỉnh phải). */
export function apGroup(dv: DashboardView, body: HTMLElement, title: string): HTMLElement {
  body.createDiv({ cls: "pd-ap-lbl", text: title });
  return body.createDiv({ cls: "pd-ap-grp" });
}

export function renderThemeSeg(dv: DashboardView, parent: HTMLElement,
  label: string,
  options: Array<[string, string]>,
  value: string,
  onChange: (v: string) => void | Promise<void>,
  disabled = false): void {
  const row = parent.createDiv({ cls: "pd-ap-row" });
  row.createSpan({ cls: "pd-ap-rowlbl", text: label });
  const seg = row.createDiv({ cls: "pd-ap-seg" });
  options.forEach(([v, lbl]) => {
    const btn = seg.createEl("button", { cls: "pd-ap-seg-btn", text: lbl });
    if (v === value) btn.addClass("on");
    if (disabled) btn.disabled = true;
    btn.onclick = () => onChange(v);
  });
}

/** Lưu patch theme cho 1 dashboard + áp ngay lên root (không renderAll để giữ popover mở). */
export async function applyThemePatch(dv: DashboardView, dashboardId: string, theme: DashboardThemeConfig, pop: HTMLElement): Promise<void> {
  await dv.store.updateDashboardMeta(dashboardId, { theme });
  applyDashboardTheme(dv, dv.contentEl, dv.store.getActive());
  if (dv.bodyEl) {
    dv.bodyEl.querySelector(":scope > .pd-bg")?.remove();
    renderBackground(dv, dv.bodyEl, dv.store.getActive());
  }
  if (dv.appearanceEl === pop) renderAppearanceContent(dv, pop);
}
