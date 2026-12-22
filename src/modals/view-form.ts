// MS — helper form dùng chung cho Add/Edit View (render field + build/draft config).
import { CollectionDef, SavedViewDef } from "../types";
import { CollectionQuery, CollectionViewConfig, CollectionViewType, FilterClause, SortClause } from "../data/source-types";
import { propertyDropdownOptions } from "../config-fields";
import { fieldHint, fieldShell, selectField, selectInput, textareaInput, textField, textInput } from "../config-field-kit";
import { nonEmpty } from "../config-fields";
import { effectiveFields } from "../data/effective-schema";
import { isObj } from "../data/json-read";
import { vt } from "../i18n";

function splitProps(value: string | undefined): string[] | undefined {
  const raw = nonEmpty(value || "");
  return raw ? raw.split(",").map((p) => p.trim()).filter(Boolean) : undefined;
}

function parsePropTypes(value: string | undefined): CollectionViewConfig["propTypes"] {
  const raw = nonEmpty(value || "");
  if (!raw) return undefined;
  const parsed: unknown = JSON.parse(raw);
  return isObj(parsed) ? (parsed as CollectionViewConfig["propTypes"]) : undefined;
}

/**
 * S22.1 (AC2, điểm dễ trượt "đừng chép form") — dựng TOÀN BỘ trường của form View vào `contentEl`,
 * đọc/ghi thẳng lên `draft`. Dùng CHUNG cho AddViewModal (tạo mới) và EditViewModal (sửa) — trước
 * đây chỉ AddViewModal.onOpen() có form này; tách ra đây để không có hai danh sách trường rời
 * nhau, thêm một trường sau này chỉ sửa MỘT chỗ.
 *
 * S31 — PORT DOM sang khuôn panel widget (S25, xem renderField()/renderPropertySuggestField() ở
 * trên): bỏ hẳn `new Setting()`, mỗi field = `.pd-cfg-field` (nhãn trên + ô nhập dưới). BẤT BIẾN
 * KHÔNG đổi: buildViewConfigFromDraft() vẫn đọc đúng các key draft.* như cũ — hàm này CHỈ đổi
 * CÁCH RENDER, không đổi key nào của draft.
 *   - Field property đơn (statusProp/groupProp/dateProp/coverProp/filterProp/sortProp) → dropdown
 *     dựng từ `propertyDropdownOptions()` khi Entity ĐANG CHỌN có `schema.fields` (AD-12), rơi về
 *     ô chữ khi không có (Entity chưa hoà schema) — KHÔNG ẩn field, chỉ đổi control.
 *   - Field riêng của 1 View (coverProp+cardSize+showProps=gallery, groupProp=board,
 *     dateProp=calendar) chỉ hiện khi `draft.view` khớp — như panel widget dùng `forView`.
 *   - JSON kiểu cột (field key "propTypes") dời vào cụm gập Nâng cao cuối form, mặc định GẬP —
 *     trước đây nằm trần giữa 17 field khác (bức tường field + JSON sống Nguyên phàn nàn 2026-07-28).
 *   - Đổi "Kiểu view" (mọi mode) hoặc đổi Entity (mode editable — kéo theo property dropdown khác
 *     Entity) đều gọi lại `renderAll()` để field theo View/Entity cập nhật; `draft` là object sống
 *     xuyên suốt nên KHÔNG mất giá trị đang gõ ở field khác.
 *
 * `entityMode`:
 * - "editable" (tạo mới) — vẫn cho chọn Entity qua dropdown, giữ hành vi cũ của AddViewModal.
 * - "readonly" (sửa) — CHỈ hiện tên Entity, KHÔNG cho đổi (AC4: collectionId của View cố định,
 *   đổi Entity của View đang có = một View khác, mọi widget trỏ nó đọc sai nguồn).
 */
export function renderViewFormFields(
  contentEl: HTMLElement,
  draft: Record<string, string>,
  collections: CollectionDef[],
  entityMode: "editable" | "readonly"
): void {
  const host = contentEl.createDiv({ cls: "pd-config-body" });
  // Trạng thái mở/gập của cụm "Nâng cao" sống NGOÀI renderAll() — đổi Kiểu view/Entity vẽ lại toàn
  // bộ field nhưng không nên tự đóng cụm Nâng cao nếu người dùng vừa mở nó ra.
  let advancedOpen = false;

  const renderAll = (): void => {
    host.empty();

    const selectedCollection = collections.find((c) => c.id === draft.collectionId);
    const view = draft.view || "list";

    // ── field trơn: nhãn trên + ô nhập text/number full-width — qua kit (khuôn renderField() panel
    // widget S25). FK — trước là DOM tay riêng của form View (S31, fork 2 lần với renderField()); giờ
    // gọi thẳng textField() của config-field-kit. Đổi có chủ đích: `.pd-cfg-lbl` giờ nằm trong
    // `.pd-cfg-lbl-row` (trước fork S31 bỏ sót lớp bọc này) — `.pd-cfg-lbl-row` là flex row, 1 nhãn
    // đơn hiển thị y hệt, không đổi giao diện. ──
    const textFld = (label: string, key: string, placeholder?: string, inputType: "text" | "number" = "text"): void => {
      textField(host, { label, value: draft[key] || "", placeholder, type: inputType, onInput: (v) => (draft[key] = v) });
    };

    // ── field select trơn: options cố định biết trước (kiểu view, filter op, sort direction…) ──
    const selectFld = (
      label: string,
      key: string,
      options: string[],
      defaultVal: string,
      onChange?: (v: string) => void
    ): void => {
      selectField(host, {
        label,
        value: draft[key] || defaultVal,
        options,
        onChange: (v) => {
          draft[key] = v;
          onChange?.(v);
        },
      });
    };

    // ── field property đơn: dropdown CỘT THẬT của Entity đang chọn (propertyDropdownOptions() —
    // S25 renderPropertySuggestField), rơi về ô chữ khi Entity chưa hoà schema.fields (AD-12). ──
    const propertyField = (label: string, key: string, placeholder?: string): void => {
      const { field } = fieldShell(host, label);
      const known = effectiveFields(undefined, selectedCollection).map((f) => f.key);
      if (known && known.length) {
        const options = propertyDropdownOptions(draft[key] || "", known);
        selectInput(field, { value: draft[key] || "", options, onChange: (v) => (draft[key] = v) });
      } else {
        textInput(field, { value: draft[key] || "", placeholder, onInput: (v) => (draft[key] = v) });
      }
    };

    textFld(vt("Tên view"), "name", "Kanban, Timeline, Calendar...");

    // Entity — editable (tạo mới): dropdown thật; đổi Entity kéo theo cột của property dropdown
    // khác nên phải renderAll() lại. readonly (sửa): chỉ xem, KHÔNG cho đổi (AC4 S22.1).
    const { field: entityField } = fieldShell(host, "Entity");
    if (entityMode === "editable") {
      selectInput(entityField, {
        value: draft.collectionId,
        options: collections.map((collection) => ({ value: collection.id, label: collection.name })),
        onChange: (v) => {
          draft.collectionId = v;
          renderAll();
        },
      });
    } else {
      const entityName = collections.find((c) => c.id === draft.collectionId)?.name || draft.collectionId;
      fieldHint(entityField, vt("{entityName} — không đổi được (View gắn cố định vào Entity)", { entityName }));
    }

    // Kiểu view — đổi kiểu view kéo theo field nào hiện/ẩn (gallery/board/calendar) nên vẽ lại.
    selectFld(vt("Kiểu view"), "view", ["list", "table", "gallery", "calendar", "board", "timeline"], "list", () =>
      renderAll()
    );

    // Visible props — chỉ có nghĩa ở list/table (gallery/board/calendar có field riêng lo hiển thị).
    if (view !== "gallery" && view !== "board" && view !== "calendar") {
      textFld("Visible props", "visibleProps", "status,due,owner,progress");
    }

    propertyField("Status prop", "statusProp", "status, stage, priority");

    if (view === "board") {
      propertyField("Group prop", "groupProp", "stage/status cho board");
    }
    if (view === "calendar") {
      propertyField("Date prop", "dateProp", "due/date cho calendar/timeline");
    }
    if (view === "gallery") {
      propertyField("Cover prop", "coverProp", "cover/logo cho gallery");
      selectFld("Gallery card size", "cardSize", ["compact", "cozy", "large"], "cozy");
      selectFld("Show props on card", "showProps", ["true", "false"], "true");
    }

    propertyField("Filter prop", "filterProp", "status, owner, stage...");
    selectFld("Filter op", "filterOp", ["eq", "neq", "contains", "exists", "gt", "lt", "before", "after"], "eq");
    textFld("Filter value", "filterValue", "Open, Linh, 2025-01-01...");

    propertyField("Sort prop", "sortProp", "due, priority, owner...");
    selectFld("Sort direction", "sortDirection", ["asc", "desc"], "asc");

    textFld("Limit", "limit", "20", "number");

    // Nâng cao (tuỳ chọn) — JSON kiểu cột dời vào đây, mặc định GẬP.
    const advanced = host.createEl("details", { cls: "pd-cfg-advanced" });
    if (advancedOpen) advanced.setAttribute("open", "");
    advanced.addEventListener("toggle", () => (advancedOpen = advanced.open));
    advanced.createEl("summary", { cls: "pd-cfg-advanced-summary", text: vt("Nâng cao (tuỳ chọn)") });
    const { field: propTypesField } = fieldShell(advanced, "Property types JSON");
    textareaInput(propTypesField, {
      value: draft.propTypes || "",
      rows: 3,
      placeholder: '{"progress":"progress","done":"checkbox","due":"date"}',
      onInput: (v) => (draft.propTypes = v),
    });
  };

  renderAll();
}

/**
 * S22.1 (AC2) — đọc `draft` (do renderViewFormFields ghi) và dựng `CollectionViewConfig` + `query`
 * — logic PARSE dùng chung giữa tạo mới và sửa (trước đây chỉ nằm trong AddViewModal.save()).
 * Trả `{ error }` khi propTypes JSON hỏng, để caller tự quyết định hiện Notice bằng chữ nào.
 */
export function buildViewConfigFromDraft(
  draft: Record<string, string>
): { config: CollectionViewConfig; query?: CollectionQuery } | { error: string } {
  const view = (draft.view || "list") as CollectionViewType;
  const limit = Number(draft.limit);
  const filterProp = nonEmpty(draft.filterProp);
  const filterValue = nonEmpty(draft.filterValue);
  const sortProp = nonEmpty(draft.sortProp);
  let propTypes: CollectionViewConfig["propTypes"];
  try {
    propTypes = parsePropTypes(draft.propTypes);
  } catch (e) {
    return { error: vt("Property types JSON không hợp lệ: ") + (e as Error).message };
  }
  const query: CollectionQuery = {
    ...(filterProp
      ? {
          filter: {
            and: [
              {
                property: filterProp,
                op: (draft.filterOp as FilterClause["op"]) || "eq",
                value: filterValue,
              },
            ],
          },
        }
      : {}),
    ...(sortProp
      ? {
          sort: [
            {
              property: sortProp,
              direction: (draft.sortDirection as SortClause["direction"]) || "asc",
            },
          ],
        }
      : {}),
    ...(Number.isFinite(limit) && limit > 0 ? { limit } : {}),
  };
  return {
    config: {
      view,
      visibleProps: splitProps(draft.visibleProps),
      propTypes,
      statusProp: nonEmpty(draft.statusProp),
      groupProp: nonEmpty(draft.groupProp),
      dateProp: nonEmpty(draft.dateProp),
      coverProp: nonEmpty(draft.coverProp),
      cardSize: (nonEmpty(draft.cardSize) as CollectionViewConfig["cardSize"]) || undefined,
      showProps: draft.showProps === undefined ? undefined : draft.showProps !== "false",
    },
    query: Object.keys(query).length ? query : undefined,
  };
}

/** S22.1 — chiều ngược lại buildViewConfigFromDraft(): một SavedViewDef đã lưu → draft điền sẵn
 * cho EditViewModal. Không dùng cho AddViewModal (draft tạo mới bắt đầu rỗng). */
export function draftFromView(view: SavedViewDef): Record<string, string> {
  const cfg = view.config;
  const filter = view.query?.filter?.and?.[0];
  const sort = view.query?.sort?.[0];
  return {
    view: cfg.view,
    name: view.name,
    collectionId: view.collectionId,
    visibleProps: (cfg.visibleProps || []).join(","),
    propTypes: cfg.propTypes ? JSON.stringify(cfg.propTypes) : "",
    statusProp: cfg.statusProp || "",
    groupProp: cfg.groupProp || "",
    dateProp: cfg.dateProp || "",
    coverProp: cfg.coverProp || "",
    cardSize: cfg.cardSize || "cozy",
    showProps: cfg.showProps === undefined ? "true" : String(cfg.showProps),
    filterProp: filter?.property || "",
    filterOp: filter?.op || "eq",
    filterValue: filter?.value === undefined ? "" : `${filter.value as string}`,
    sortProp: sort?.property || "",
    sortDirection: sort?.direction || "asc",
    limit: view.query?.limit !== undefined ? String(view.query.limit) : "",
  };
}
