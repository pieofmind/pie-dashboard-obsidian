import { h as lh, lifeCard } from "./life-kit";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/* Danh sách checkbox theo wTodo (gallery Personal Life) — tách khỏi builtin-widgets.ts
   (ngân sách 1350 dòng của gate verify:registry-split); chỉ listWidget dùng. */

/** 6 việc mẫu của prototype (wTodo) — hiện khi danh sách checkbox chưa có mục nào. */
const SAMPLE_TODO = [
  { text: vt("Viết báo cáo tuần"), done: true },
  { text: vt("Gọi cho khách hàng A"), done: true },
  { text: vt("Tập gym 45 phút"), done: true },
  { text: vt("Đọc 20 trang sách"), done: false },
  { text: vt("Chuẩn bị slide họp"), done: false },
  { text: vt("Dọn hộp thư đến"), done: false },
];

/** Danh sách checkbox theo wTodo (gallery Personal Life): thanh tiến độ + hàng tick; tick là state transient (AD-2). */
export function renderTodo(el: HTMLElement, c: Record<string, unknown>): void {
  const items: Array<{ text: string; done: boolean }> = (Array.isArray(c.items) && c.items.length ? c.items : SAMPLE_TODO).map((it: { text?: unknown; done?: unknown }) => ({ text: toText(it.text || ""), done: !!it.done }));
  const body = lifeCard(el, { title: c.title ? toText(c.title) : vt("Việc cần làm hôm nay"), icon: "list-ordered", type: vt("Danh sách việc"), sub: vt("Tiến độ + danh sách công việc"), cls: "pdw-lp-todo" });
  const top = lh(body, "div", "display:flex;align-items:center;gap:10px;margin-bottom:10px");
  const count = lh(top, "span", "font-size:20px;font-weight:800", "", "pdw-lp-mono");
  const track = lh(top, "span", "flex:1;height:8px;border-radius:99px;background:var(--pd-hair);overflow:hidden");
  const fill = lh(track, "span", "display:block;height:100%;background:var(--pd-accent);border-radius:99px");
  const progress = () => {
    const done = items.filter((t) => t.done).length;
    count.setText(`${done}/${items.length}`);
    fill.style.width = `${items.length ? (done / items.length) * 100 : 0}%`;
  };
  items.forEach((it) => {
    const row = lh(body, "div", "display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--pd-hair)");
    const box = lh(row, "span", "");
    const label = lh(row, "span", "");
    const paint = () => {
      box.setAttribute("style", `width:18px;height:18px;border-radius:calc(6 * var(--pd-ru));border:1.5px solid ${it.done ? "var(--pd-accent)" : "var(--pd-hair)"};background:${it.done ? "var(--pd-accent)" : "transparent"};display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:11px;flex:0 0 auto;cursor:pointer`);
      box.setText(it.done ? "✓" : "");
      label.setAttribute("style", `font-size:12.5px;${it.done ? "color:var(--pd-faint);text-decoration:line-through" : ""}`);
      label.setText(it.text);
    };
    box.setAttribute("role", "checkbox");
    box.onclick = () => {
      it.done = !it.done;
      paint();
      progress();
    };
    paint();
  });
  progress();
}
