import { parseDashboardFile } from "../dashboard-file";
import type { PackBundle } from "./pack-install";

export interface PreviewBox {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  /** Vì sao widget có mặt: mô tả của Kiểu widget đó. */
  why: string;
}

/** Bản thu nhỏ dashboard của Gói: vị trí từng widget + tên + lý do, theo thứ tự đọc. */
export function packPreview(pack: PackBundle, describe: (type: string) => { title: string; desc: string } | undefined): PreviewBox[] {
  const text = pack.files["dashboard.md"];
  const bundle = text ? parseDashboardFile(text) : null;
  if (!bundle) return [];
  return [...bundle.dashboard.widgets]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((w) => {
      const def = describe(w.type);
      const c = w.config ?? {};
      const name = [c.title, c.label].find((v): v is string => typeof v === "string" && v.trim() !== "");
      return { x: w.x, y: w.y, w: w.w, h: w.h, title: name ?? def?.title ?? w.type, why: def?.desc ?? "" };
    });
}
