// #63 (màn 14) — xoá Entity: có Quan hệ / widget / trường tính toán dùng thì hỏi xác nhận liệt kê chúng (Q15);
// đồng ý thì xoá (widget hiện khối lỗi), thông báo "Đã xoá Entity … và N Quan hệ" kèm Hoàn tác.
import { Notice } from "obsidian";
import type { DashboardStore } from "../store";
import { getDataModelHost } from "./data-model-host";
import { EntityDeleteConfirmModal } from "./entity-delete-confirm-modal";
import { vt } from "../i18n";

export interface EntityDeleteResult {
  ok: boolean;
  reason?: string;
  /** Người dùng bấm Huỷ ở hộp xác nhận. */
  cancelled?: boolean;
  /** Đã hiện thông báo kèm Hoàn tác — caller khỏi báo thêm. */
  notified?: boolean;
}

/** Xoá Entity theo luồng màn 14; trả kết quả cho Quản lý dữ liệu. */
export async function removeEntityWithUndo(store: DashboardStore, id: string, onChange: () => void): Promise<EntityDeleteResult> {
  const entity = store.getCollection(id);
  const impact = store.deleteImpact(id);
  const host = getDataModelHost();
  const needsConfirm = impact.relations.length + impact.widgets.length + impact.calculated.length + impact.dashboards.length > 0;
  if (!entity || !needsConfirm || !host) return remove(store, id, false, onChange);
  const nameOf = (eid: string) => store.getCollection(eid)?.name ?? eid;
  let confirmed = false;
  await new Promise<void>((resolve) => {
    const modal = new EntityDeleteConfirmModal(host.app, entity, impact, nameOf, () => (confirmed = true));
    modal.onClose = () => {
      EntityDeleteConfirmModal.prototype.onClose.call(modal);
      resolve();
    };
    modal.open();
  });
  if (!confirmed) return { ok: false, cancelled: true };
  return remove(store, id, true, onChange);
}

async function remove(store: DashboardStore, id: string, force: boolean, onChange: () => void): Promise<EntityDeleteResult> {
  const res = await store.removeCollection(id, { force });
  // #78 — bỏ số đã lưu của nguồn Entity vừa xoá; Hoàn tác không cần khôi phục (lần nạp sau tải lại).
  if (res.ok && res.removed) void getDataModelHost()?.data.forgetSource(res.removed.source);
  const rels = res.removedRelations ?? [];
  const detachedFrom = res.detachedFrom ?? [];
  // #72 — Entity đang gắn vào Dashboard: cũng cho Hoàn tác, để gắn lại.
  if (!res.ok || !res.removed || (!rels.length && !detachedFrom.length && !force)) return res;
  const removed = res.removed;
  const frag = createFragment((f) => {
    f.createSpan({ text: rels.length ? vt("Đã xoá Entity {name} và {length} Quan hệ ", { name: removed.name, length: rels.length }) : vt("Đã xoá Entity {name} ", { name: removed.name }) });
    const undo = f.createEl("button", { text: vt("Hoàn tác") });
    undo.onclick = async () => {
      notice.hide();
      await store.restoreCollection(removed, rels, detachedFrom);
      onChange();
    };
  });
  const notice = new Notice(frag, 10000);
  return { ok: true, notified: true };
}
