// Giao diện HẸP mà WidgetConfigModal đưa cho các renderer đã tách ra (widget-data-panel.ts, widget-property-fields.ts).
// Class giữ toàn bộ state; hàm tách chỉ chạm các thành viên liệt kê ở đây.
import type { App, Setting } from "obsidian";
import type { DashboardStore } from "../store";
import type { DataSpec, MeasureAgg } from "../data/source-types";
import type { PropType } from "../data/field-types";
import type { FieldMeta } from "../widgets/prop-roles";
import type { WidgetDef } from "../registry";

export interface WidgetConfigHost {
  app: App;
  cfg: Record<string, unknown>;
  def: WidgetDef;
  store?: DashboardStore;
  watchedKeys: Set<string>;
  fieldTypes?: Record<string, PropType>;
  fieldUnits?: Record<string, string | undefined>;
  fieldMeta?: Record<string, FieldMeta>;
  fieldAggs?: Record<string, MeasureAgg | undefined>;
  fieldTypesError?: string;
  ensureFieldTypes(): void;
  renderBody(): void;
  changed(): void;
  currentSpec(): DataSpec;
  applySpec(next: DataSpec, rerender?: boolean): void;
  addPropertyInput(setting: Setting, value: string, placeholder: string, onPick: (v: string) => void): HTMLInputElement;
  measureUnitConflict(): string[];
}
