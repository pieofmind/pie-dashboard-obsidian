import { vt } from "../i18n";
// Hướng dẫn tạo Client ID cho kết nối Google (mỗi kết nối Google tự mang Client ID của nó).
export function renderGoogleGuide(host: HTMLElement): void {
  const guide = host.createEl("details", { cls: "pds-hint" });
  guide.createEl("summary", { text: vt("Cách tạo Client ID") });
  const ol = guide.createEl("ol");
  [
    vt("Vào Google Cloud Console (console.cloud.google.com), tạo hoặc chọn một project."),
    vt("APIs & Services › Library: bật Google Sheets API, Google Calendar API và Google Tasks API (chỉ bật cái anh cần dùng)."),
    vt("APIs & Services › OAuth consent screen: chọn External, điền tên ứng dụng, thêm email của anh vào Test users."),
    vt("APIs & Services › Credentials › Create credentials › OAuth client ID › loại \"Desktop app\"."),
    vt("Dán Client ID và Client Secret vừa tạo vào hai ô trên, bấm Connect với Google."),
  ].forEach((t) => ol.createEl("li", { text: t }));
  guide.createEl("p", { text: vt("Nên tạo Client ID riêng cho Pie Dashboard: dùng lại Client ID của công cụ khác có thể làm token mang thêm quyền cũ. Bản chưa được Google xác minh sẽ hiện cảnh báo khi đăng nhập — bấm Nâng cao rồi tiếp tục. Chỉ tài khoản trong Test users đăng nhập được.") });
}
