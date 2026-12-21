/** Đọc property, hiểu thêm `<mảng>.length` = số phần tử (vd `learn_understood.length`).
 *  Property thật tên có đuôi `.length` vẫn thắng. */
export function readProp(props: Record<string, unknown>, key: string): unknown {
  if (key in props || !key.endsWith(".length")) return props[key];
  const base = props[key.slice(0, -".length".length)];
  return Array.isArray(base) ? base.length : undefined;
}
