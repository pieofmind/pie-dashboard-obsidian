import { vt } from "../i18n";
// Máy tính bỏ túi (wCalc/pdCalc của prototype) — prototype tính bằng `Function()`, bị gate
// verify:no-eval cấm. Ở đây là bộ phân tích đệ quy nhỏ: + − × ÷ %, số thập phân, dấu âm đơn ngôi,
// ngoặc. File THUẦN (không Obsidian/DOM) để test trong Node.

/** Tính biểu thức hiển thị (dùng ký hiệu × ÷ −). Sai cú pháp / chia 0 → null. */
export function evalCalc(display: string): number | null {
  const src = display.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\s+/g, "");
  if (!/^[-+*/%.()0-9]+$/.test(src)) return null;
  let i = 0;
  const peek = () => src[i];
  function number(): number | null {
    const m = /^\d*\.?\d+|^\d+\./.exec(src.slice(i));
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  }
  function factor(): number | null {
    if (peek() === "-") {
      i++;
      const v = factor();
      return v === null ? null : -v;
    }
    if (peek() === "+") {
      i++;
      return factor();
    }
    if (peek() === "(") {
      i++;
      const v = expr();
      if (peek() !== ")") return null;
      i++;
      return v;
    }
    return number();
  }
  function term(): number | null {
    let v = factor();
    while (v !== null && (peek() === "*" || peek() === "/" || peek() === "%")) {
      const op = src[i++];
      const r = factor();
      if (r === null) return null;
      if ((op === "/" || op === "%") && r === 0) return null;
      v = op === "*" ? v * r : op === "/" ? v / r : v % r;
    }
    return v;
  }
  function expr(): number | null {
    let v = term();
    while (v !== null && (peek() === "+" || peek() === "-")) {
      const op = src[i++];
      const r = term();
      if (r === null) return null;
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }
  const result = expr();
  return result === null || i !== src.length || !Number.isFinite(result) ? null : result;
}

/** Màn hình máy tính khi phép tính lỗi; so sánh và sinh cùng một hằng để khớp ở mọi ngôn ngữ. */
const ERR = vt("Lỗi");

/** Một lần bấm phím (y pdCalc): trả về chuỗi hiển thị mới. */
export function calcPress(display: string, key: string): string {
  if (key === "C") return "0";
  if (key === "⌫") return display.length > 1 && display !== ERR ? display.slice(0, -1) : "0";
  if (key === "=") {
    const r = evalCalc(display);
    return r === null ? ERR : String(Math.round(r * 1e6) / 1e6);
  }
  if (display === ERR || display === "0") return /[0-9.]/.test(key) ? key : "0" + key;
  return display + key;
}
