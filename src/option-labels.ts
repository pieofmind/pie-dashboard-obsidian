// Nhãn tiếng Việt cho option của ô chọn (`type: "select"`) trong cài đặt widget — option lưu mã kỹ thuật,
// người dùng thấy nhãn. Field khai `optionLabels` riêng khi cùng mã mang nghĩa khác (vd "full", "value").
// Gate `verify:select-labels` buộc mọi option dạng mã đều có nhãn ở đây hoặc trên Field.
export const OPTION_LABEL: Record<string, string> = {
  // Nguồn & trạng thái việc
  property: "Thuộc tính", folder: "Thư mục", tag: "Tag", task: "Việc (task)", bases: "Bases", dataview: "Dataview",
  dataviewjs: "DataviewJS", tasks: "Tasks", nocodb: "NocoDB", airtable: "Airtable", supabase: "Supabase", notion: "Notion",
  google: "Google", googlesheets: "Google Sheets", googlecalendar: "Google Calendar", googletasks: "Google Tasks", garmin: "Garmin",
  any: "Tất cả", open: "Chưa xong", done: "Đã xong",
  // Màu & vai trò
  blue: "Xanh dương", amber: "Hổ phách", green: "Xanh lá", red: "Đỏ", slate: "Xám", teal: "Xanh ngọc", pink: "Hồng",
  accent: "Màu nhấn", c1: "Vai trò 1", c2: "Vai trò 2", c3: "Vai trò 3", c4: "Vai trò 4", c5: "Vai trò 5", bad: "Xấu (đỏ)",
  // Ảnh, nền, vị trí
  gradient: "Dải màu", image: "Ảnh trong vault", url: "Ảnh từ link", icon: "Icon", none: "Không",
  center: "Giữa", top: "Trên", bottom: "Dưới", above: "Phía trên", below: "Phía dưới",
  outside: "Bên ngoài", "inside-top": "Trong, sát đỉnh", "inside-bottom": "Trong, sát đáy",
  auto: "Tự động", contrast: "Tương phản",
  // Phép gộp & dữ liệu
  count: "Đếm", sum: "Tổng", avg: "Trung bình", min: "Nhỏ nhất", max: "Lớn nhất", last: "Gần nhất",
  "count-distinct": "Đếm khác nhau", median: "Trung vị", "percent-of-total": "% trên tổng",
  static: "Số nhập tay", "percent-done": "% đã xong", "count-target": "Đếm so mục tiêu",
  day: "Ngày", week: "Tuần", month: "Tháng", quarter: "Quý", year: "Năm", list: "Danh sách", date: "Ngày", category: "Phân loại",
  // Định dạng số
  "theo-field": "Theo Field", compact: "Gọn", full: "Đầy đủ", percent: "Phần trăm", currency: "Tiền",
  decimal: "Thập phân", duration: "Thời lượng", vnd: "Tiền (₫)",
  // Sắp xếp
  desc: "Giảm dần", asc: "Tăng dần", label: "Theo nhãn", value: "Theo giá trị",
  "bar-desc": "Giá trị giảm dần", "bar-asc": "Giá trị tăng dần",
  // Kiểu dáng
  cozy: "Vừa", large: "Lớn", true: "Có", false: "Không",
  classic: "Cổ điển", vong: "Vòng", "nua-vong": "Nửa vòng", "trong-tam": "Rỗng tâm", "nhan-ngoai": "Nhãn ngoài",
  "dong-tam": "Đồng tâm", "tach-cung": "Tách cung", activity: "Vòng hoạt động", course: "Tiến độ khoá học",
  // Tìm kiếm & plugin
  "tu-tim": "Tự tìm (mặc định)", "quick-switcher": "Như Quick switcher", omnisearch: "Omnisearch",
  "note-moi": "Tạo note mới", "tim-web": "Tìm trên web",
  "hang-nut": "Hàng nút", "cot-trai": "Cột trái", "trong-o-tim": "Trong ô tìm", an: "Ẩn",
  duckduckgo: "DuckDuckGo", bing: "Bing", brave: "Brave", perplexity: "Perplexity",
  "pie-tasks": "Pie Tasks", "vault-pet": "Vault Pet", "periodic-notes": "Periodic Notes",
  "templater-obsidian": "Templater", "daily-notes": "Daily notes",
};

/** Nhãn hiển thị của một option: nhãn riêng của Field → bảng chung → giữ nguyên (đã là chữ người đọc). */
export function optionLabel(opt: string, own?: Record<string, string>): string {
  return own?.[opt] ?? OPTION_LABEL[opt] ?? opt;
}
