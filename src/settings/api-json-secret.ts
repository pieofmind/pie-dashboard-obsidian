import type { Connection } from "../types";
import { DashboardStore } from "../store";

/**
 * #79 — NƠI DUY NHẤT đọc/ghi token của kết nối API JSON. Hiện lưu như mọi kết nối khác: `settings.secrets[secretRef]`
 * (cùng đường NocoDB). Đổi kho (vd kho bí mật của Obsidian khi chốt được chuyện điện thoại) thì chỉ sửa file này.
 * Adapter nhận token qua ConnResolver của CollectionService — resolver đọc đúng chỗ `getToken` đọc.
 */

/** Phần settings chứa kết nối + bí mật. */
export interface SecretHost {
  connections?: Connection[];
  secrets?: Record<string, string>;
}

/** Token đã lưu của kết nối; chưa có → undefined. */
export function getToken(host: SecretHost, connectionId: string): string | undefined {
  const ref = host.connections?.find((c) => c.id === connectionId)?.secretRef;
  return (ref && host.secrets?.[ref]) || undefined;
}

/**
 * Ghi kết nối (thêm/thay theo id) kèm token. `token` rỗng = giữ token cũ. Trả bản settings MỚI (không sửa `host`).
 */
export function setToken(host: SecretHost, conn: Connection, token: string): Required<SecretHost> {
  const prevRef = host.connections?.find((c) => c.id === conn.id)?.secretRef;
  const secretRef = conn.secretRef ?? prevRef ?? DashboardStore.newMetaId("sec_");
  const secrets = { ...(host.secrets ?? {}) };
  if (token) secrets[secretRef] = token;
  const connections = [...(host.connections ?? []).filter((c) => c.id !== conn.id), { ...conn, secretRef }];
  return { connections, secrets };
}
