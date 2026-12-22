// #55 (ADR-0012) — Thiết lập, mục Chỉ số: hai công tắc Chỉ số tuỳ chọn + Thanh trượt chỉ số.
import { Setting } from "obsidian";
import { vt } from "../i18n";

export interface MetricOptionsCtx {
  cfg: Record<string, unknown>;
  rerender(): void;
}

export function renderMetricOptionsSetting(container: HTMLElement, ctx: MetricOptionsCtx): void {
  const toggle = (name: string, desc: string, key: "optionalMetrics" | "metricSlider") =>
    new Setting(container)
      .setName(name)
      .setDesc(desc)
      .addToggle((t) =>
        t.setValue(ctx.cfg[key] === true || ctx.cfg[key] === "true").onChange((v) => {
          ctx.cfg[key] = v ? "true" : "false";
          ctx.rerender();
        })
      );
  toggle(vt("Chỉ số tuỳ chọn"), vt("Chỉ vẽ Chỉ số đầu; người xem bật/tắt các Chỉ số còn lại (dự phòng) trên Thanh công cụ."), "optionalMetrics");
  toggle(vt("Thanh trượt chỉ số"), vt("Người xem kéo khoảng giá trị của Chỉ số chính để lọc bớt nhóm."), "metricSlider");
}
