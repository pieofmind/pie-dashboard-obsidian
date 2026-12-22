import type { WidgetDef } from "../registry";
import { garminBodyBatteryWidget, garminHypnogramWidget, garminReadinessWidget, garminTrainingStatusWidget } from "./garmin-pack-sleep";
import { garminCaloriesWidget, garminStepsFlowWidget, garminStressWidget } from "./garmin-pack-activity";
import { garminFitnessAgeWidget, garminVo2MaxWidget, garminIntensityMinutesWidget, garminFloorsWidget, garminHrvWidget } from "./garmin-pack-trend";

/* ============================================================
   Garmin Pack — 4 Widget chuyên sâu phong cách Garmin Connect
   Thiết kế chuẩn hóa theo Design Tokens của Pie Dashboard.
   
   1. garmin-body-battery: 24h timeline Body Battery (chuỗi thật khi gắn) + Stress bars + Event pins (chỉ ở hình mẫu)
   2. garmin-hypnogram: Biểu đồ bậc thang giấc ngủ 4 tầng (Thức, REM, Nông, Sâu)
   3. garmin-readiness: Sẵn sàng luyện tập (Vòng tròn điểm số + 6 yếu tố)
   4. garmin-training-status: Trạng thái tập luyện (Thanh 4 tuần đa phân đoạn + 3 chỉ số)
   ============================================================ */


export * from "./garmin-pack-types";
export * from "./garmin-pack-models";
export * from "./garmin-pack-sleep";
export * from "./garmin-pack-activity";
export * from "./garmin-pack-trend";

export const garminPackWidgets: WidgetDef[] = [
  garminBodyBatteryWidget,
  garminHypnogramWidget,
  garminReadinessWidget,
  garminTrainingStatusWidget,
  garminCaloriesWidget,
  garminStepsFlowWidget,
  garminStressWidget,
  garminFitnessAgeWidget,
  garminVo2MaxWidget,
  garminIntensityMinutesWidget,
  garminFloorsWidget,
  garminHrvWidget,
];
