import { vt } from "../i18n";
/**
 * Nhóm ngữ nghĩa của từng ô "Property …" ở widget dc-*: CHỈ SỐ (số đo, gộp được), PHƯƠNG DIỆN (nhãn/nhóm) hay NGÀY.
 * ADR-0003: ngữ nghĩa field thuộc Entity; ô của widget chỉ cần nói "tôi cần loại nào" để picker xếp cột đúng loại lên đầu.
 * KHÔNG ép — mọi cột vẫn chọn được. Khoá không ép nhóm: xProp (có thể số hoặc nhãn), unitProp (chuỗi đơn vị).
 */
export type SlotRole = "measure" | "dimension" | "date";

const MEASURE = ["valueProp", "targetProp", "yProp", "startProp", "endProp", "maxProp", "deltaProp", "compareProp", "barProp", "lineProp", "sizeProp", "beforeProp", "afterProp", "amountProp"];
const DIMENSION = ["labelProp", "groupProp", "colProp", "subProp", "stageProp", "regionProp", "statusProp", "parentProp", "childProp", "splitProp", "typeProp", "outcomeProp", "chipProp", "checkProp", "fromProp", "toProp", "categoryProp"];
const DATE = ["dateProp", "rangeDateProp", "timeProp"];
const ANY = ["xProp", "unitProp"];

/** Mọi khoá đã được quyết định nhóm — gate buộc khoá propField mới phải xuất hiện ở đây. */
export const KNOWN_SLOT_KEYS: readonly string[] = [...MEASURE, ...DIMENSION, ...DATE, ...ANY];

export function slotRoleOf(key: string): SlotRole | undefined {
  if (MEASURE.includes(key)) return "measure";
  if (DIMENSION.includes(key)) return "dimension";
  if (DATE.includes(key)) return "date";
  return undefined;
}

export interface FieldMeta {
  type: string;
  role: "dimension" | "measure";
}

/** Nhóm của một cột theo Entity: ngày theo kiểu; chỉ số nếu role=measure (người dùng khai) hoặc kiểu số; còn lại phương diện. */
export function fieldGroup(meta: FieldMeta): SlotRole {
  if (meta.type === "date") return "date";
  if (meta.role === "measure" || meta.type === "number") return "measure";
  return "dimension";
}

export const GROUP_LABEL: Record<SlotRole, string> = { measure: vt("chỉ số"), dimension: vt("phương diện"), date: vt("ngày") };
