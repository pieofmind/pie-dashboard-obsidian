import type { ConnectionType } from "./connection-types";
import { GOOGLE_ALL_SCOPES, makeAuthorize } from "./google-auth";
import { vt } from "../i18n";

/**
 * Kết nối 'google' = MỘT tài khoản Google: Client ID riêng của kết nối + đăng nhập một lần xin đủ ba quyền chỉ đọc.
 * Không chọn bảng/lịch ở đây — Sheets, Calendar, Tasks là ba loại NGUỒN (accountType "google") gắn vào kết nối
 * này, widget chọn bảng tính / lịch / danh sách việc. Token nằm ở secretRef của kết nối.
 */
export const googleConnectionType: ConnectionType = {
  type: "google",
  label: "Google",
  icon: "sheet",
  configFields: [
    { key: "clientId", label: vt("OAuth Client ID (loại Desktop app)"), type: "text" },
    { key: "clientSecret", label: "OAuth Client Secret", type: "password" },
    { key: "ttlSec", label: vt("TTL cache (giây)"), type: "number", default: 300 },
  ],
  secretFields: [],
  resourceFields: [],
  oauth: { scopes: GOOGLE_ALL_SCOPES, authorize: makeAuthorize(GOOGLE_ALL_SCOPES) },
};

export { migrateGoogleConnectionTypes } from "./google-connection-migrate";
