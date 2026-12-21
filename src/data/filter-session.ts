// S11.5 (AD-6) — Phiên lọc của một dashboard. THUẦN (không DOM/Obsidian) để test được.
//
// Hai nguồn filter có ngữ nghĩa KHÁC nhau, trước đây trộn chung nên sinh bug:
//  - lọc chéo (bấm vào chart): TOGGLE từng clause;
//  - control (dropdown/phạm vi ngày): THAY THẾ trọn nhóm của chính nó. Dùng toggle thì chọn
//    giá trị thứ hai sẽ AND với giá trị cũ ⇒ luôn 0 dòng.
//
// Và khái niệm "đã tự áp mặc định chưa": control lưu lựa chọn vào config nên khi mở dashboard
// phải tự áp lại. Nhưng nếu áp ở MỌI lần render thì bấm "Xoá hết" xong control áp lại ngay,
// thanh filter không bao giờ biến mất (bug Nguyên gặp 2026-07-23).
import type { FilterClause } from "./source-types";

const sameClause = (a: FilterClause, b: FilterClause): boolean =>
  a.property === b.property && a.op === b.op && String(a.value) === String(b.value);

export interface AppliedEntry {
  clause: FilterClause;
  kind: "cross" | "control";
  owner?: string;
}

export class FilterSession {
  /** Clause từ lọc chéo — toggle. */
  private cross: FilterClause[] = [];
  /** Widget đã phát từng Cross-filter (cùng thứ tự `cross`) — để Đặt lại thao tác chỉ gỡ lọc của nó. */
  private crossOwners: Array<string | undefined> = [];
  /** Clause theo nhóm control (khoá = widget id) — thay thế cả nhóm. */
  private groups = new Map<string, FilterClause[]>();
  /** Control đã tự áp mặc định trong phiên này (hoặc người dùng đã chủ động xoá). */
  private applied = new Set<string>();

  /** Toàn bộ clause để broadcast xuống widget. */
  all(): FilterClause[] {
    return [...this.cross, ...[...this.groups.values()].flat()];
  }

  /** Mọi clause kèm nguồn (Cross-filter hay Bộ lọc trên Dashboard) và Widget đã phát — cho bảng "Bộ lọc đang áp dụng". */
  entries(): AppliedEntry[] {
    return [
      ...this.cross.map((clause, i): AppliedEntry => ({ clause, kind: "cross", owner: this.crossOwners[i] })),
      ...[...this.groups].flatMap(([owner, cs]) => cs.map((clause): AppliedEntry => ({ clause, kind: "control", owner }))),
    ];
  }

  /** Clause do CHÍNH control này đặt — để nó vẽ đúng trạng thái sau rerender. */
  own(ownerId: string): FilterClause[] {
    return this.groups.get(ownerId) ?? [];
  }

  /** Lọc chéo: trùng property+value thì gỡ, khác thì thêm (AND). */
  toggleCross(clause: FilterClause, ownerId?: string): void {
    const i = this.cross.findIndex((c) => c.property === clause.property && String(c.value) === String(clause.value));
    this.cross = i >= 0 ? this.cross.filter((_, idx) => idx !== i) : [...this.cross, clause];
    this.crossOwners = i >= 0 ? this.crossOwners.filter((_, idx) => idx !== i) : [...this.crossOwners, ownerId];
  }

  /** Gỡ mọi Cross-filter do Widget `ownerId` phát. */
  clearCrossFrom(ownerId: string): void {
    const keep = this.crossOwners.map((o) => o !== ownerId);
    this.cross = this.cross.filter((_, i) => keep[i]);
    this.crossOwners = this.crossOwners.filter((_, i) => keep[i]);
  }

  /** Control đặt trọn nhóm của nó. Mảng rỗng = gỡ nhóm. Luôn đánh dấu "đã áp" cho phiên này. */
  setGroup(ownerId: string, clauses: FilterClause[]): void {
    this.applied.add(ownerId);
    if (clauses.length) this.groups.set(ownerId, [...clauses]);
    else this.groups.delete(ownerId);
  }

  /**
   * Control có được tự áp lựa chọn đã lưu không? Chỉ đúng MỘT lần mỗi phiên: mở dashboard thì có,
   * sau khi đã áp (hoặc người dùng vừa xoá) thì không — nếu không sẽ ghi đè thao tác người dùng.
   */
  shouldAutoApply(ownerId: string): boolean {
    return !this.applied.has(ownerId);
  }

  /**
   * Gỡ 1 chip. Chip của control → gỡ CẢ nhóm: khoảng ngày còn trơ một vế (chỉ "từ" mà không "đến")
   * là vô nghĩa và gây hiểu nhầm. Gỡ xong không cho tự áp lại.
   */
  remove(clause: FilterClause): void {
    const keep = this.cross.map((c) => !sameClause(c, clause));
    this.cross = this.cross.filter((_, i) => keep[i]);
    this.crossOwners = this.crossOwners.filter((_, i) => keep[i]);
    for (const [id, cs] of [...this.groups]) {
      if (cs.some((c) => sameClause(c, clause))) this.groups.delete(id);
    }
  }

  /** "Xoá hết": sạch mọi clause; control KHÔNG được tự áp lại trong phiên này. */
  clearAll(): void {
    this.cross = [];
    this.crossOwners = [];
    for (const id of this.groups.keys()) this.applied.add(id);
    this.groups.clear();
  }

  /** Phiên mới (đổi dashboard) — AD-2: filter là transient, không mang sang dashboard khác. */
  reset(): void {
    this.cross = [];
    this.crossOwners = [];
    this.groups.clear();
    this.applied.clear();
  }
}
