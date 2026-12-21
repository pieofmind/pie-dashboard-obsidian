import { App, TFile } from "obsidian";
import type { WidgetDef } from "../registry";
import { chip, h, icon, lifeCard, str } from "./life-kit";
import { str as toText } from "../data/json-read";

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
  title: "Trích dẫn tác giả",
  icon: "quote",
  desc: "Câu nói kèm chân dung & vai trò tác giả",
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: "Tiêu đề", type: "text" }, 
    { key: "text", label: "Câu trích dẫn", type: "textarea" },
    { key: "avatar", label: "Ảnh đại diện", type: "vault-image" },
    { key: "name", label: "Tên tác giả", type: "text" },
    { key: "role", label: "Vai trò", type: "text" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const sample = !c.text;
    const body = lifeCard(el, { title: str(c.title, "Trích dẫn tác giả"), icon: "quote", type: "Trích dẫn", sub: "Câu nói kèm chân dung & vai trò tác giả", cls: "pdw-lp-qa" });
    h(body, "div", `font-family:${HEAD_FONT};font-size:18px;line-height:1.5;font-weight:600`, sample ? '"Cách tốt nhất để dự đoán tương lai là tạo ra nó."' : String(c.text));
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
    const role = sample ? "Cha đẻ ngành quản trị hiện đại" : toText(c.role || "");
    if (role) h(meta, "div", "font-size:11px;color:var(--pd-muted)", role);
  },
};

/** Q2. Từ vựng hôm nay — từ + phiên âm + loại từ + định nghĩa + ví dụ. */
export const wordOfDayWidget: WidgetDef = {
  type: "word-of-day",
  title: "Từ vựng hôm nay",
  icon: "book-open",
  desc: "Học một từ mới mỗi ngày + ví dụ",
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: "Tiêu đề", type: "text" }, 
    { key: "word", label: "Từ", type: "text" },
    { key: "ipa", label: "Phiên âm", type: "text", placeholder: "/bìɲ jɜn/" },
    { key: "pos", label: "Loại từ", type: "text", placeholder: "danh từ" },
    { key: "definition", label: "Định nghĩa", type: "textarea" },
    { key: "example", label: "Ví dụ", type: "textarea" },
  ],
  render(el, inst) {
    const c = inst.config;
    const sample = !c.word;
    const v = (key: string, fallback: string) => (sample ? fallback : toText(c[key] || ""));
    const body = lifeCard(el, { title: str(c.title, "Từ vựng hôm nay"), icon: "book-open", type: "Từ vựng", sub: "Học một từ mới mỗi ngày + ví dụ", cls: "pdw-lp-wod" });
    const head = h(body, "div", "display:flex;align-items:baseline;gap:10px");
    h(head, "div", `font-family:${HEAD_FONT};font-size:26px;font-weight:800`, v("word", "Bình yên"));
    const ipa = v("ipa", "/bìɲ jɜn/");
    if (ipa) h(head, "span", "font-size:11px;color:var(--pd-muted);font-style:italic", ipa);
    const pos = v("pos", "danh từ / tính từ");
    // chip prototype là inline-flex trong luồng block → bọc div để margin-top có tác dụng như prototype.
    if (pos) chip(h(body, "div"), pos, "var(--pd-accent)", "margin-top:8px");
    const def = v("definition", "Trạng thái yên ổn, thanh thản trong lòng, không xáo trộn hay lo âu.");
    if (def) h(body, "div", "font-size:12.5px;color:var(--pd-text);line-height:1.55;margin-top:14px", def);
    const ex = v("example", '"Một buổi sáng bình yên bên tách trà nóng."');
    if (ex) h(body, "div", "font-size:11.5px;color:var(--pd-muted);line-height:1.5;margin-top:10px;padding-left:11px;border-left:2px solid var(--pd-hair);font-style:italic", ex);
  },
};

/** Q3. Lời khẳng định — icon sun + câu + 5 chấm tiến trình. */
export const affirmationWidget: WidgetDef = {
  type: "affirmation",
  title: "Lời khẳng định",
  icon: "sun",
  desc: "Câu khẳng định tích cực cho ngày mới",
  defaultSize: { w: 3, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: "Tiêu đề", type: "text" }, 
    { key: "text", label: "Câu khẳng định", type: "textarea" },
    { key: "dayIndex", label: "Chấm đang chủ động (1-5)", type: "number" },
  ],
  render(el, inst) {
    const c = inst.config;
    const body = lifeCard(el, { title: str(c.title, "Lời khẳng định"), icon: "heart", type: "Khẳng định", sub: "Câu khẳng định tích cực cho ngày mới", cls: "pdw-lp-affirm" });
    const wrap = h(body, "div", "display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px;padding:14px 6px");
    const badge = h(wrap, "div", "width:44px;height:44px;border-radius:99px;display:grid;place-items:center;background:color-mix(in srgb,var(--pd-accent) 15%,transparent);color:var(--pd-accent)");
    icon(badge, "sun");
    h(wrap, "div", `font-family:${HEAD_FONT};font-size:17px;font-weight:600;line-height:1.5`, toText(c.text || "Mình đang làm tốt hơn mình nghĩ."));
    const active = Math.min(5, Math.max(1, Number(c.dayIndex) || 1));
    const dots = h(wrap, "div", "display:flex;gap:5px");
    for (let i = 1; i <= 5; i++) h(dots, "span", `width:6px;height:6px;border-radius:99px;background:${i === active ? "var(--pd-accent)" : "var(--pd-hair)"}`);
  },
};

/** Q4. Câu nói nổi bật trên nền gradient accent → tím. */
export const quoteGradientWidget: WidgetDef = {
  type: "quote-gradient",
  title: "Câu nói (nền gradient)",
  icon: "quote",
  desc: "Trích dẫn nổi bật trên nền gradient",
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: "Tiêu đề", type: "text" }, 
    { key: "text", label: "Câu trích dẫn", type: "textarea" },
    { key: "by", label: "Nguồn", type: "text" },
  ],
  render(el, inst) {
    const c = inst.config;
    const sample = !c.text;
    const body = lifeCard(el, { title: str(c.title, "Câu nói trong ngày"), icon: "quote", type: "Trích dẫn", sub: "Trích dẫn nổi bật trên nền gradient", cls: "pdw-lp-qgrad" });
    const box = h(body, "div", "border-radius:var(--pd-radius-sm);padding:22px 20px;background:var(--pd-accent);color:var(--text-on-accent,#fff);position:relative;overflow:hidden");
    h(box, "div", "position:absolute;top:-10px;left:12px;font-size:80px;font-family:Georgia,serif;opacity:.18;line-height:1", '"');
    h(box, "div", `font-family:${HEAD_FONT};font-size:16px;font-weight:600;line-height:1.55;position:relative`, sample ? "Không phải mỗi ngày đều tốt, nhưng luôn có điều gì đó tốt trong mỗi ngày." : String(c.text));
    const by = sample ? "Alice Morse Earle" : toText(c.by || "");
    if (by) h(box, "div", "font-size:11px;opacity:.85;margin-top:14px;position:relative", "— " + by);
  },
};

/** Q5. Vần thơ — 4 dòng serif nghiêng + tên bài + tác giả. */
export const verseWidget: WidgetDef = {
  type: "verse",
  title: "Vần thơ",
  icon: "feather",
  desc: "Một khổ thơ hay để ngẫm mỗi ngày",
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [
    { key: "lines", label: "Các dòng thơ (mỗi dòng 1 hàng)", type: "textarea" },
    { key: "title", label: "Tên bài", type: "text" },
    { key: "author", label: "Tác giả", type: "text" },
  ],
  render(el, inst) {
    const c = inst.config;
    const raw = toText(c.lines || "").trim();
    const sample = !raw;
    const lines = sample
      ? ["Ta dại ta tìm nơi vắng vẻ,", "Người khôn người đến chốn lao xao.", "Thu ăn măng trúc, đông ăn giá,", "Xuân tắm hồ sen, hạ tắm ao."]
      : raw.split("\n").map((l: string) => l.trim()).filter(Boolean);
    // `title` của widget này là TÊN BÀI THƠ (field có sẵn) → không dùng làm tiêu đề card.
    const body = lifeCard(el, { title: str(c.title, "Vần thơ"), icon: "feather", type: "Thơ", sub: "Một khổ thơ hay để ngẫm mỗi ngày", cls: "pdw-lp-verse" });
    const box = h(body, "div", `font-family:${HEAD_FONT};font-size:14px;line-height:1.9;font-style:italic;color:var(--pd-text)`);
    lines.forEach((l: string) => h(box, "div", "", l));
    const credit = sample ? "Nhàn · Nguyễn Bỉnh Khiêm" : [c.title, c.author].map((x) => toText(x || "").trim()).filter(Boolean).join(" · ");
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
