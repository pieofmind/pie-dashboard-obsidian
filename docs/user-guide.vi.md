# Hướng dẫn sử dụng Pie Dashboard

[English](user-guide.md)

Muốn xem ngay trong app: mở Command Palette, chạy **Pie Dashboard: Xem hướng dẫn nhanh**.

## 1. Bắt đầu

Mở dashboard bằng biểu tượng trên ribbon, hoặc lệnh **Pie Dashboard: Mở trang chính**. Có ba cách dựng dashboard đầu tiên:

| Cách | Khi nào dùng | Mở ở đâu |
|---|---|---|
| **Cài Gói** | Muốn có sẵn dashboard cùng thư mục dữ liệu và note hướng dẫn. Ba Gói đi kèm: Học tập, Life OS, TaskNotes. | Lệnh **Cài Gói dashboard…** |
| **Trả lời 3 câu** | Muốn plugin gợi ý widget theo mục đích. | Nút **Thêm…** › **Dashboard mới** |
| **Tự thêm widget** | Đã biết mình cần gì. | Nút **Thêm widget** |

Gói không có số mẫu. Widget hiện dữ liệu khi trong thư mục của Gói có note.

## 2. Các nút trên dashboard

Thanh bên trái (màn hẹp thì nằm dưới đáy):

- **Đổi dashboard**: tìm, ghim hoặc chuyển sang dashboard khác.
- **Thêm widget**: mở danh sách widget.
- **Dữ liệu**: nối nguồn, thêm Entity (một loại bản ghi dùng chung) và View (cách xem đã lưu).
- **Giao diện**: theme, màu, kiểu chữ, kiểu thẻ, mật độ, nền, bố cục.
- **Khoá layout**: khoá để khỏi sửa nhầm.
- **Thêm…**: dashboard mới, import, export, xoá.

Nút **Sửa** ở góc dưới bên phải chuyển sang chế độ sửa. Bấm **Xong** để quay lại chế độ xem.

## 3. Sửa dashboard

Trong chế độ sửa:

- Kéo widget để đổi chỗ, kéo cạnh hoặc góc để đổi cỡ.
- Bấm biểu tượng cài đặt trên widget để chọn nguồn dữ liệu và kiểu hiển thị.
- Bấm × để xoá widget. Thông báo hiện ra có nút **Hoàn tác**.
- **Cmd/Ctrl+Z** lùi một bước, **Cmd/Ctrl+Shift+Z** làm lại. Lịch sử này mất khi bấm **Xong**.

## 4. Nối dữ liệu

Bấm **Dữ liệu** › **Kết nối nguồn dữ liệu**, hoặc chọn nguồn ngay trong cài đặt của widget.

**Trong vault:** thư mục, tag, property, task, file `.base`, file CSV. Nguồn Dataview cần cài và bật plugin Dataview.

**Dịch vụ ngoài:** NocoDB, Airtable, Supabase, Notion, Google Sheets, Google Calendar, Google Tasks, Garmin Connect, API JSON.

1. Vào **Cài đặt** › **Pie Dashboard** › **Kết nối** › **Thêm kết nối**.
2. Chọn dịch vụ, điền thông tin rồi lưu.
3. Quay lại dashboard, chọn kết nối đó làm nguồn cho widget.

> **Lưu ý về token:** token được lưu trong `data.json` của plugin, nằm trong vault. Nếu vault được đồng bộ hoặc đưa lên Git thì token đi theo. Nên dùng token chỉ có quyền đọc.

Đăng nhập Google cần bản desktop.

## 5. Lọc chéo

Bấm vào một giá trị trong biểu đồ hoặc danh sách, các widget dùng dữ liệu liên quan sẽ lọc theo. Đổi dashboard thì bộ lọc tự xoá.

## 6. Lưu trữ và khôi phục

- Mỗi dashboard là một file Markdown trong thư mục `Pie Dashboard/`. Đổi thư mục ở **Cài đặt** › **Chung**.
- **Xoá nhầm dashboard:** file bị xoá theo cài đặt "Deleted files" của Obsidian, mặc định là thùng rác của máy. Đưa file đó về thư mục dashboard là có lại. Nếu Obsidian đặt "Permanently delete" thì không lấy lại được theo cách này.
- **Sao lưu tất cả:** **Cài đặt** › **Riêng tư** › **Sao lưu** › **Xuất**. Bản sao lưu không gồm token.
- **Chuyển một dashboard sang vault khác:** **Thêm…** › **Export dashboard**, rồi **Import dashboard…** ở vault kia.

Plugin tự ghi note `Kiểm dashboard.md` trong thư mục dashboard, liệt kê widget đang lỗi. Có thể bỏ qua note này; sửa tay sẽ bị ghi đè.

## 7. Khi widget báo lỗi hoặc trống

| Widget hiện | Cách xử lý |
|---|---|
| Chưa có dòng nào | Bấm **Sửa widget**, kiểm tra thư mục, tag hoặc bộ lọc. |
| Mọi giá trị đều trống | Bấm **Sửa widget**, chọn Field khác cho Chỉ số. |
| Lý do có số 401 hoặc 403 | Token sai, hết hạn hoặc thiếu quyền. Sửa ở **Cài đặt** › **Kết nối**. |
| Lý do có số 404 | Sai tên bảng hoặc ID. Chọn lại nguồn trong widget. |
| Cần cài và bật plugin Dataview | Cài Dataview, hoặc đổi sang nguồn thư mục hay tag. |
| Chưa tải được nguồn | Đọc lý do bên dưới, kiểm tra mạng rồi bấm **Thử lại**. |

Vẫn chưa được: [báo lỗi trên GitHub](https://github.com/pieofmind/pie-dashboard-obsidian/issues). Kèm ảnh chụp, và che token trước khi gửi.
