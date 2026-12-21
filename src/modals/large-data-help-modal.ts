// #81 — hộp "Cách tạo bảng tổng hợp ở nguồn": mở từ khối "Entity quá lớn để tải về" (màn 21 thẻ a6) và từ gợi ý
// "Nhanh hơn: tạo bảng tổng hợp ở nguồn" của ghi chú bảng tổng hợp (thẻ a5). Q7: lời khuyên, plugin không tự làm.
// Cùng nội dung với mục "Dữ liệu lớn" của skill dashboard-builder.
import { App } from "obsidian";
import { PdModal } from "../pd-modal";
import { formatEn } from "../data/format-number";
import { RAW_ROWS_MAX, ROLLUP_ROWS_MAX } from "../data/large-data";

const SQL = `CREATE VIEW sale_theo_ngay AS
SELECT date(created_at) AS ngay,
       nhan_vien,
       count(*)        AS so_don,
       sum(doanh_thu)  AS doanh_thu
FROM don_hang
GROUP BY date(created_at), nhan_vien;`;

const N8N = [
  "Webhook (GET) nhận yêu cầu của plugin.",
  "Node đọc nguồn (Postgres / NocoDB / Google Sheets) chạy câu GROUP BY như trên, hoặc đọc view đã tạo.",
  "Respond to Webhook trả JSON, mảng dòng nằm ở một khoá (vd data).",
];

export class LargeDataHelpModal extends PdModal {
  constructor(app: App) {
    super(app);
  }

  onOpen(): void {
    this.modalEl.addClass("pd-ldh-modal");
    this.titleEl.setText("Cách tạo bảng tổng hợp ở nguồn");
    const C = this.contentEl;
    C.empty();
    C.addClass("pd-ldh");
    const p = (text: string) => C.createEl("p", { cls: "pd-ldh-p", text });
    p("Plugin chọn cách nạp theo số dòng thô của Entity:");
    const tiers = C.createEl("ul", { cls: "pd-ldh-list" });
    tiers.createEl("li", { text: `Dưới ${formatEn(RAW_ROWS_MAX)} dòng: gộp thẳng trên máy.` });
    tiers.createEl("li", { text: `${formatEn(RAW_ROWS_MAX)}–${formatEn(ROLLUP_ROWS_MAX)} dòng: plugin tự dựng bảng tổng hợp, widget có ghi chú.` });
    tiers.createEl("li", { text: `Trên ${formatEn(ROLLUP_ROWS_MAX)} dòng: plugin không kéo dữ liệu thô về máy.` });
    p("Bảng tổng hợp ở nguồn nhanh hơn cả hai: gộp sẵn theo ngày × các cột Phương diện (vd ngày × nhân viên), chỉ vài nghìn dòng.");
    C.createEl("b", { cls: "pd-ldh-h", text: "Cách 1 · View SQL" });
    C.createEl("pre", { cls: "pd-ldh-code" }).createEl("code", { text: SQL });
    C.createEl("b", { cls: "pd-ldh-h", text: "Cách 2 · Luồng n8n" });
    const steps = C.createEl("ol", { cls: "pd-ldh-list" });
    for (const s of N8N) steps.createEl("li", { text: s });
    p("Rồi tạo Entity mới trỏ vào view (cùng kết nối) hoặc nguồn API JSON trỏ vào webhook, và bấm Đổi Entity… trên widget.");
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
