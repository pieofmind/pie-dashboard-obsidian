import { vt } from "./i18n";
// Nhãn tiếng Việt cho option của ô chọn (`type: "select"`) trong cài đặt widget — option lưu mã kỹ thuật,
// người dùng thấy nhãn. Field khai `optionLabels` riêng khi cùng mã mang nghĩa khác (vd "full", "value").
// Gate `verify:select-labels` buộc mọi option dạng mã đều có nhãn ở đây hoặc trên Field.
export const OPTION_LABEL: Record<string, string> = {
  // Nguồn & trạng thái việc
  property: vt("Thuộc tính"), folder: vt("Thư mục"), tag: "Tag", task: vt("Việc (task)"), bases: "Bases", dataview: "Dataview",
  dataviewjs: "DataviewJS", tasks: "Tasks", nocodb: "NocoDB", airtable: "Airtable", supabase: "Supabase", notion: "Notion",
  google: "Google", googlesheets: "Google Sheets", googlecalendar: "Google Calendar", googletasks: "Google Tasks", garmin: "Garmin",
  any: vt("Tất cả"), open: vt("Chưa xong"), done: vt("Đã xong"),
  // Màu & vai trò
  blue: vt("Xanh dương"), amber: vt("Hổ phách"), green: vt("Xanh lá"), red: vt("Đỏ"), slate: vt("Xám"), teal: vt("Xanh ngọc"), pink: vt("Hồng"),
  accent: vt("Màu nhấn"), c1: vt("Vai trò 1"), c2: vt("Vai trò 2"), c3: vt("Vai trò 3"), c4: vt("Vai trò 4"), c5: vt("Vai trò 5"), bad: vt("Xấu (đỏ)"),
  // Ảnh, nền, vị trí
  gradient: vt("Dải màu"), image: vt("Ảnh trong vault"), url: vt("Ảnh từ link"), icon: "Icon", none: vt("Không"),
  center: vt("Giữa"), top: vt("Trên"), bottom: vt("Dưới"), above: vt("Phía trên"), below: vt("Phía dưới"),
  outside: vt("Bên ngoài"), "inside-top": vt("Trong, sát đỉnh"), "inside-bottom": vt("Trong, sát đáy"),
  auto: vt("Tự động"), contrast: vt("Tương phản"),
  // Phép gộp & dữ liệu
  count: vt("Đếm"), sum: vt("Tổng"), avg: vt("Trung bình"), min: vt("Nhỏ nhất"), max: vt("Lớn nhất"), last: vt("Gần nhất"),
  "count-distinct": vt("Đếm khác nhau"), median: vt("Trung vị"), "percent-of-total": vt("% trên tổng"),
  static: vt("Số nhập tay"), "percent-done": vt("% đã xong"), "count-target": vt("Đếm so mục tiêu"),
  day: vt("Ngày"), week: vt("Tuần"), month: vt("Tháng"), quarter: vt("Quý"), year: vt("Năm"), list: vt("Danh sách"), date: vt("Ngày"), category: vt("Phân loại"),
  // Định dạng số
  "theo-field": vt("Theo Field"), compact: vt("Gọn"), full: vt("Đầy đủ"), percent: vt("Phần trăm"), currency: vt("Tiền"),
  decimal: vt("Thập phân"), duration: vt("Thời lượng"), vnd: vt("Tiền (₫)"),
  // Sắp xếp
  desc: vt("Giảm dần"), asc: vt("Tăng dần"), label: vt("Theo nhãn"), value: vt("Theo giá trị"),
  "bar-desc": vt("Giá trị giảm dần"), "bar-asc": vt("Giá trị tăng dần"),
  // Kiểu dáng
  cozy: vt("Vừa"), large: vt("Lớn"), true: vt("Có"), false: vt("Không"),
  classic: vt("Cổ điển"), vong: vt("Vòng"), "nua-vong": vt("Nửa vòng"), "trong-tam": vt("Rỗng tâm"), "nhan-ngoai": vt("Nhãn ngoài"),
  "dong-tam": vt("Đồng tâm"), "tach-cung": vt("Tách cung"), activity: vt("Vòng hoạt động"), course: vt("Tiến độ khoá học"),
  // Tìm kiếm & plugin
  "tu-tim": vt("Tự tìm (mặc định)"), "quick-switcher": vt("Như Quick switcher"), omnisearch: "Omnisearch",
  "note-moi": vt("Tạo note mới"), "tim-web": vt("Tìm trên web"),
  "hang-nut": vt("Hàng nút"), "cot-trai": vt("Cột trái"), "trong-o-tim": vt("Trong ô tìm"), an: vt("Ẩn"),
  duckduckgo: "DuckDuckGo", bing: "Bing", brave: "Brave", perplexity: "Perplexity",
  "pie-tasks": "Pie Tasks", "vault-pet": "Vault Pet", "periodic-notes": "Periodic Notes",
  "templater-obsidian": "Templater", "daily-notes": "Daily notes",
};

/** Nhãn hiển thị của một option: nhãn riêng của Field → bảng chung → giữ nguyên (đã là chữ người đọc). */
export function optionLabel(opt: string, own?: Record<string, string>): string {
  return own?.[opt] ?? OPTION_LABEL[opt] ?? opt;
}
