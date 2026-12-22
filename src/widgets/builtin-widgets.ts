// RS (#3) — mảng builtinWidgets (thứ tự đăng ký = thứ tự mảng, KHÔNG đổi) + re-export các WidgetDef/helper đã tách theo họ:
// builtin-basic / builtin-media / builtin-time / builtin-data. Hạ tầng chia sẻ import 1 chiều từ ../registry (runtime, y student-pack.ts).
// Đường import cũ ("./widgets/builtin-widgets") vẫn dùng được nhờ `export *` bên dưới.
import type { WidgetDef } from "../registry";
import { routineWidget } from "./routine-widget";
import { navCardWidget } from "./nav-card";
import { integrationPackWidgets } from "./integration-pack";
import { customWidget } from "./custom-widget";
import { quotePackWidgets } from "./quote-pack";
import { photoPackWidgets } from "./photo-pack";
import { timePackWidgets } from "./time-pack";
import { lifeToolsPackWidgets } from "./life-tools-pack";
import { searchBarWidget } from "./search-pack";
import { homePackWidgets } from "./home-pack";
import { homeToolWidgets } from "./home-tools";
import { lifeMediaPackWidgets } from "./life-media-pack";
import { lifeTrackerPackWidgets } from "./life-tracker-pack";
import { lifeMorePackWidgets } from "./life-more-pack";
import { dc3PackWidgets } from "./dc-3-pack";
import { metricChartWidgets } from "./metric-charts";
import { specialChartWidgets } from "./special-charts";
import { progressChartWidgets } from "./progress-charts";
import { hierarchyChartWidgets } from "./hierarchy-charts";
import { flowChartWidgets } from "./flow-charts";
import { restChartWidgets } from "./rest-charts";
import { statChartWidgets } from "./stat-charts";
import { dc6PackWidgets } from "./dc-6-pack";
import { chartPackWidgets } from "./chart-pack";
import { controlPack } from "./control-pack";
import { studentPackWidgets } from "./student-pack";
import { garminPackWidgets } from "./garmin-pack";
import { mergeStaticKinds } from "./kind-merge";
import { headingWidget, kpiWidget, markdownWidget, noteEmbedWidget, quoteWidget, heroWidget, quickActionWidget, placeholderWidget } from "./builtin-basic";
import { bannerWidget, imageWidget, collageWidget, stickerWidget, decorColumnWidget, linkListWidget, coverCardWidget } from "./builtin-media";
import { clockWidget, pomodoroWidget, calendarWidget, timetableWidget } from "./builtin-time";
import { radarWidget, listWidget, taskTableWidget, collectionWidget } from "./builtin-data";

export * from "./builtin-basic";
export * from "./builtin-media";
export * from "./builtin-time";
export * from "./builtin-data";

/** Tất cả widget mặc định. */
// #31 — Kiểu tĩnh trùng nhau gộp về một Kiểu mỗi nhóm (ô Kiểu dáng), xem widgets/kind-merge.ts.
export const builtinWidgets: WidgetDef[] = mergeStaticKinds([
  bannerWidget,
  navCardWidget,
  heroWidget,
  headingWidget,
  kpiWidget,
  imageWidget,
  collageWidget,
  stickerWidget,
  decorColumnWidget,
  linkListWidget,
  quoteWidget,
  routineWidget,
  clockWidget,
  coverCardWidget,
  quickActionWidget,
  radarWidget,
  listWidget,
  taskTableWidget,
  markdownWidget,
  customWidget,
  noteEmbedWidget,
  pomodoroWidget,
  timetableWidget,
  calendarWidget,
  collectionWidget,
  placeholderWidget,
  ...quotePackWidgets,
  ...photoPackWidgets,
  ...timePackWidgets,
  ...chartPackWidgets,
  ...controlPack,
  ...studentPackWidgets,
  ...lifeTrackerPackWidgets,
  ...lifeMorePackWidgets,
  ...dc3PackWidgets,
  ...metricChartWidgets,
  ...specialChartWidgets,
  ...progressChartWidgets,
  ...hierarchyChartWidgets,
  ...flowChartWidgets,
  ...restChartWidgets,
  ...statChartWidgets,
  ...dc6PackWidgets,
  ...lifeToolsPackWidgets, searchBarWidget, ...homePackWidgets, ...homeToolWidgets,
  ...lifeMediaPackWidgets,
  ...garminPackWidgets,
  ...integrationPackWidgets,
]);

