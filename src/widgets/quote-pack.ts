import { App, TFile } from "obsidian";
import type { WidgetDef } from "../registry";
import { chip, h, icon, lifeCard, str } from "./life-kit";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/* ============================================================
   S2.1 — Quote pack (5 widget hiển thị, config tĩnh)
   Nguồn thiết kế: docs/design-handoff/Pie Dashboard - Widget
   Gallery (Personal Life).html — wQuoteAuthor/wWordOfDay/
   wAffirmation/wQuoteGradient/wVerse. Port y hệt: khung card()
   (life-kit) + style inline chép nguyên từ prototype. Chưa cấu
   hình nội dung chính → hiện đúng chữ mẫu của prototype.
   ============================================================ */

/** Font tiêu đề theo theme prototype; plugin chưa có token này → kế thừa font dashboard. */
const HEAD_FONT = "var(--pd-head-font,inherit)";

/** Resolve ảnh vault (giống pattern resolveVaultImage trong registry.ts) — dùng riêng cho avatar tròn. */
function resolveAvatarSrc(app: App, src: string): string {
  if (/^https?:\/\//.test(src)) return src;
  const clean = src.replace(/^\[\[|\]\]$/g, "").trim();
  const linked = app.metadataCache.getFirstLinkpathDest(clean, "");
  if (linked) return app.vault.getResourcePath(linked);
  const byPath = app.vault.getAbstractFileByPath(clean);
  if (byPath instanceof TFile) return app.vault.getResourcePath(byPath);
  return src;
}

/** Q1. Trích dẫn kèm chân dung tác giả. */
export const quoteAuthorWidget: WidgetDef = {
  type: "quote-author",
  title: vt("Trích dẫn tác giả"),
  icon: "quote",
  desc: vt("Câu nói kèm chân dung & vai trò tác giả"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "text", label: vt("Câu trích dẫn"), type: "textarea" },
    { key: "avatar", label: vt("Ảnh đại diện"), type: "vault-image" },
    { key: "name", label: vt("Tên tác giả"), type: "text" },
    { key: "role", label: vt("Vai trò"), type: "text" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const sample = !c.text;
    const body = lifeCard(el, { title: str(c.title, vt("Trích dẫn tác giả")), icon: "quote", type: vt("Trích dẫn"), sub: vt("Câu nói kèm chân dung & vai trò tác giả"), cls: "pdw-lp-qa" });
    h(body, "div", `font-family:${HEAD_FONT};font-size:18px;line-height:1.5;font-weight:600`, sample ? vt("\"Cách tốt nhất để dự đoán tương lai là tạo ra nó.\"") : String(c.text));
    const foot = h(body, "div", "display:flex;align-items:center;gap:11px;margin-top:16px;padding-top:14px;border-top:1px solid var(--pd-hair)");
    const src = toText(c.avatar || "").trim();
    const avatarStyle = "width:38px;height:38px;border-radius:99px;object-fit:cover;filter:var(--pd-img-filter);flex:0 0 auto";
    const placeholder = () => {
      const ph = h(foot, "div", `${avatarStyle};display:grid;place-items:center;background:var(--pd-hair);color:var(--pd-muted)`);
      foot.prepend(ph);
      icon(ph, "user");
      return ph;
    };
    if (src) {
      const img = h(foot, "img", avatarStyle);
      img.setAttribute("alt", "");
      img.onerror = () => {
        img.remove();
        placeholder();
      };
      img.src = resolveAvatarSrc(ctx.app, src);
    } else {
      placeholder();
    }
    const meta = h(foot, "div");
    h(meta, "div", "font-size:13px;font-weight:700", sample ? "Peter Drucker" : toText(c.name || ""));
    const role = sample ? vt("Cha đẻ ngành quản trị hiện đại") : toText(c.role || "");
    if (role) h(meta, "div", "font-size:11px;color:var(--pd-muted)", role);
  },
};

/** Q2. Từ vựng hôm nay — từ + phiên âm + loại từ + định nghĩa + ví dụ. */
export const wordOfDayWidget: WidgetDef = {
  type: "word-of-day",
  title: vt("Từ vựng hôm nay"),
  icon: "book-open",
  desc: vt("Học một từ mới mỗi ngày + ví dụ"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "word", label: vt("Từ"), type: "text" },
    { key: "ipa", label: vt("Phiên âm"), type: "text", placeholder: vt("/bìɲ jɜn/") },
    { key: "pos", label: vt("Loại từ"), type: "text", placeholder: vt("danh từ") },
    { key: "definition", label: vt("Định nghĩa"), type: "textarea" },
    { key: "example", label: vt("Ví dụ"), type: "textarea" },
  ],
  render(el, inst) {
    const c = inst.config;
    const sample = !c.word;
    const v = (key: string, fallback: string) => (sample ? fallback : toText(c[key] || ""));
    const body = lifeCard(el, { title: str(c.title, vt("Từ vựng hôm nay")), icon: "book-open", type: vt("Từ vựng"), sub: vt("Học một từ mới mỗi ngày + ví dụ"), cls: "pdw-lp-wod" });
    const head = h(body, "div", "display:flex;align-items:baseline;gap:10px");
    h(head, "div", `font-family:${HEAD_FONT};font-size:26px;font-weight:800`, v("word", vt("Bình yên")));
    const ipa = v("ipa", vt("/bìɲ jɜn/"));
    if (ipa) h(head, "span", "font-size:11px;color:var(--pd-muted);font-style:italic", ipa);
    const pos = v("pos", vt("danh từ / tính từ"));
    // chip prototype là inline-flex trong luồng block → bọc div để margin-top có tác dụng như prototype.
    if (pos) chip(h(body, "div"), pos, "var(--pd-accent)", "margin-top:8px");
    const def = v("definition", vt("Trạng thái yên ổn, thanh thản trong lòng, không xáo trộn hay lo âu."));
    if (def) h(body, "div", "font-size:12.5px;color:var(--pd-text);line-height:1.55;margin-top:14px", def);
    const ex = v("example", vt("\"Một buổi sáng bình yên bên tách trà nóng.\""));
    if (ex) h(body, "div", "font-size:11.5px;color:var(--pd-muted);line-height:1.5;margin-top:10px;padding-left:11px;border-left:2px solid var(--pd-hair);font-style:italic", ex);
  },
};

/** Q3. Lời khẳng định — icon sun + câu + 5 chấm tiến trình. */
export const affirmationWidget: WidgetDef = {
  type: "affirmation",
  title: vt("Lời khẳng định"),
  icon: "sun",
  desc: vt("Câu khẳng định tích cực cho ngày mới"),
  defaultSize: { w: 3, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "text", label: vt("Câu khẳng định"), type: "textarea" },
    { key: "dayIndex", label: vt("Chấm đang chủ động (1-5)"), type: "number" },
  ],
  render(el, inst) {
    const c = inst.config;
    const body = lifeCard(el, { title: str(c.title, vt("Lời khẳng định")), icon: "heart", type: vt("Khẳng định"), sub: vt("Câu khẳng định tích cực cho ngày mới"), cls: "pdw-lp-affirm" });
    const wrap = h(body, "div", "display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px;padding:14px 6px");
    const badge = h(wrap, "div", "width:44px;height:44px;border-radius:99px;display:grid;place-items:center;background:color-mix(in srgb,var(--pd-accent) 15%,transparent);color:var(--pd-accent)");
    icon(badge, "sun");
    h(wrap, "div", `font-family:${HEAD_FONT};font-size:17px;font-weight:600;line-height:1.5`, toText(c.text || vt("Mình đang làm tốt hơn mình nghĩ.")));
    const active = Math.min(5, Math.max(1, Number(c.dayIndex) || 1));
    const dots = h(wrap, "div", "display:flex;gap:5px");
    for (let i = 1; i <= 5; i++) h(dots, "span", `width:6px;height:6px;border-radius:99px;background:${i === active ? "var(--pd-accent)" : "var(--pd-hair)"}`);
  },
};

/** Q4. Câu nói nổi bật trên nền gradient accent → tím. */
export const quoteGradientWidget: WidgetDef = {
  type: "quote-gradient",
  title: vt("Câu nói (nền gradient)"),
  icon: "quote",
  desc: vt("Trích dẫn nổi bật trên nền gradient"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "text", label: vt("Câu trích dẫn"), type: "textarea" },
    { key: "by", label: vt("Nguồn"), type: "text" },
  ],
  render(el, inst) {
    const c = inst.config;
    const sample = !c.text;
    const body = lifeCard(el, { title: str(c.title, vt("Câu nói trong ngày")), icon: "quote", type: vt("Trích dẫn"), sub: vt("Trích dẫn nổi bật trên nền gradient"), cls: "pdw-lp-qgrad" });
    const box = h(body, "div", "border-radius:var(--pd-radius-sm);padding:22px 20px;background:var(--pd-accent);color:var(--text-on-accent,#fff);position:relative;overflow:hidden");
    h(box, "div", "position:absolute;top:-10px;left:12px;font-size:80px;font-family:Georgia,serif;opacity:.18;line-height:1", '"');
    h(box, "div", `font-family:${HEAD_FONT};font-size:16px;font-weight:600;line-height:1.55;position:relative`, sample ? vt("Không phải mỗi ngày đều tốt, nhưng luôn có điều gì đó tốt trong mỗi ngày.") : String(c.text));
    const by = sample ? "Alice Morse Earle" : toText(c.by || "");
    if (by) h(box, "div", "font-size:11px;opacity:.85;margin-top:14px;position:relative", "— " + by);
  },
};

/** Q5. Vần thơ — 4 dòng serif nghiêng + tên bài + tác giả. */
export const verseWidget: WidgetDef = {
  type: "verse",
  title: vt("Vần thơ"),
  icon: "feather",
  desc: vt("Một khổ thơ hay để ngẫm mỗi ngày"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [
    { key: "lines", label: vt("Các dòng thơ (mỗi dòng 1 hàng)"), type: "textarea" },
    { key: "title", label: vt("Tên bài"), type: "text" },
    { key: "author", label: vt("Tác giả"), type: "text" },
  ],
  render(el, inst) {
    const c = inst.config;
    const raw = toText(c.lines || "").trim();
    const sample = !raw;
    const lines = sample
      ? [vt("Ta dại ta tìm nơi vắng vẻ,"), vt("Người khôn người đến chốn lao xao."), vt("Thu ăn măng trúc, đông ăn giá,"), vt("Xuân tắm hồ sen, hạ tắm ao.")]
      : raw.split("\n").map((l: string) => l.trim()).filter(Boolean);
    // `title` của widget này là TÊN BÀI THƠ (field có sẵn) → không dùng làm tiêu đề card.
    const body = lifeCard(el, { title: str(c.title, vt("Vần thơ")), icon: "feather", type: vt("Thơ"), sub: vt("Một khổ thơ hay để ngẫm mỗi ngày"), cls: "pdw-lp-verse" });
    const box = h(body, "div", `font-family:${HEAD_FONT};font-size:14px;line-height:1.9;font-style:italic;color:var(--pd-text)`);
    lines.forEach((l: string) => h(box, "div", "", l));
    const credit = sample ? vt("Nhàn · Nguyễn Bỉnh Khiêm") : [c.title, c.author].map((x) => toText(x || "").trim()).filter(Boolean).join(" · ");
    if (!credit) return;
    const foot = h(body, "div", "display:flex;align-items:center;gap:6px;font-size:11px;color:var(--pd-muted);margin-top:14px;padding-top:12px;border-top:1px solid var(--pd-hair)");
    icon(foot, "feather");
    foot.appendText(credit);
  },
};

export const quotePackWidgets: WidgetDef[] = [
  quoteAuthorWidget,
  wordOfDayWidget,
  affirmationWidget,
  quoteGradientWidget,
  verseWidget,
];
