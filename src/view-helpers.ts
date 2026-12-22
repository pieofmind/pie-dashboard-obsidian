/** Hàng trống ngay dưới widget thấp nhất — widget mới vào cuối board, không đẩy board xuống. */
export function bottomRow(widgets: Array<{ y: number; h: number }>): number {
  return widgets.reduce((m, w) => Math.max(m, w.y + w.h), 0);
}

/** Sidebar mặc định ẨN: chỉ hiện khi dashboard đặt rõ hideSidebar=false (bấm "Hiện"). */
export function sidebarHidden(d: { hideSidebar?: boolean }): boolean {
  return d.hideSidebar !== false;
}
