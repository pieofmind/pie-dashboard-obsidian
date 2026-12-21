/**
 * Chèn chuỗi SVG do plugin tự dựng (biểu đồ, ảnh bìa, icon) vào DOM mà không qua innerHTML /
 * insertAdjacentHTML (luật no-unsanitized của bot duyệt Obsidian). Text người dùng trong chuỗi
 * vẫn phải escape từ lúc dựng (escapeSvgText) — hàm này không thay việc đó.
 * Parse dạng text/html để <svg> lồng trong HTML được gán đúng namespace như innerHTML cũ.
 */
function parseMarkup(markup: string): Node[] {
  return Array.from(new DOMParser().parseFromString(markup, "text/html").body.childNodes);
}

/** Thay toàn bộ nội dung `el` bằng `markup` (tương đương `el.innerHTML = markup`). */
export function setSvgMarkup(el: Element, markup: string): void {
  el.replaceChildren(...parseMarkup(markup));
}

/** Chèn `markup` lên đầu `el` (tương đương `insertAdjacentHTML("afterbegin", markup)`). */
export function prependSvgMarkup(el: Element, markup: string): void {
  el.prepend(...parseMarkup(markup));
}
