import {
  CollectionDef,
  DashboardTemplateBundle,
  DashboardThemeId,
  SavedViewDef,
  WidgetInstance,
} from "../types";
import { CollectionQuery, CollectionViewConfig, DataSourceDef } from "../data/source-types";
import { getThemePreset } from "../themes";
import { offsetLocalYmd } from "../data/local-date";
import { vt } from "../i18n";

export type DashboardTemplateCategory = "Personal" | "Business";

export interface DashboardTemplate {
  id: string;
  name: string;
  desc: string;
  icon: string;
  category: DashboardTemplateCategory;
  themeId: DashboardThemeId;
  build: () => DashboardTemplateBundle;
}

let counter = 0;
function wid(): string {
  counter += 1;
  return "w" + Math.random().toString(36).slice(2, 8) + counter.toString(36);
}

function w(
  type: string,
  x: number,
  y: number,
  ww: number,
  h: number,
  config: Record<string, unknown> = {}
): WidgetInstance {
  return { id: wid(), type, x, y, w: ww, h, config };
}

function c(id: string, name: string, source: DataSourceDef, entityType?: string): CollectionDef {
  return { id, name, source, entityType };
}

function v(
  id: string,
  collectionId: string,
  name: string,
  config: CollectionViewConfig,
  query?: CollectionQuery
): SavedViewDef {
  return { id, collectionId, name, config, query };
}

function bundle(
  themeId: DashboardThemeId,
  widgets: WidgetInstance[],
  collections: CollectionDef[],
  views: SavedViewDef[],
  cover?: DashboardTemplateBundle["cover"]
): DashboardTemplateBundle {
  return {
    widgets,
    collections,
    views,
    theme: getThemePreset(themeId),
    cover: cover || { kind: "gradient", height: 150 },
    sampleMode: "hybrid",
  };
}

function collectionWidget(
  x: number,
  y: number,
  ww: number,
  h: number,
  title: string,
  collectionId: string,
  viewId: string,
  view: string,
  config: Record<string, unknown> = {}
): WidgetInstance {
  return w("collection", x, y, ww, h, { title, collectionId, viewId, view, ...config });
}

function kpi(
  x: number,
  y: number,
  label: string,
  collectionId: string,
  viewId: string,
  accent: string
): WidgetInstance {
  return w("kpi", x, y, 3, 2, {
    label,
    dataMode: "count",
    collectionId,
    viewId,
    accent,
  });
}

// S20.1 — lịch địa phương, không quy về UTC.
const sampleDateValue = offsetLocalYmd;

/** #48 — Entity của dashboard mặc định (trước là nguồn khai phẳng trên từng widget). */
const DIEU_HANH_COLLECTIONS: CollectionDef[] = [
  c("tpl_dieuhanh_projects", vt("Dự án"), { kind: "property", property: "subtype", equals: "project" }, "Project"),
  c("tpl_dieuhanh_open_tasks", vt("Việc đang mở"), { kind: "task", status: "open" }, "Task"),
  c("tpl_dieuhanh_concepts", "Concept", { kind: "property", property: "type", equals: "concept" }, "Concept"),
  c("tpl_dieuhanh_frameworks", "Framework", { kind: "property", property: "type", equals: "framework" }, "Framework"),
];

function buildDieuHanhWidgets(): WidgetInstance[] {
  const cell = (label: string, color: string) => ({ label, color });
  return [
    w("banner", 0, 0, 12, 2, {
      bannerStyle: "hero",
      eyebrow: "AI OS · Automation · Second Brain",
      title: vt("Trung tâm điều hành"),
      meta: [
        { label: vt("Dự án"), value: "live" },
        { label: vt("Việc mở"), value: "live" },
        { label: vt("Tri thức"), value: "live" },
      ],
    }),
    w("collection", 0, 2, 12, 4, {
      title: vt("Dự án đang chạy"),
      collectionId: "tpl_dieuhanh_projects",
      statusProp: "status",
      coverProp: "cover",
      view: "gallery",
      limit: 12,
    }),
    w("link-list", 0, 6, 3, 2, { linkStyle: "quick-action", label: vt("Việc mới"), sub: vt("Thêm vào Kanban"), icon: "check-circle", hue: "blue" }),
    w("link-list", 3, 6, 3, 2, { linkStyle: "quick-action", label: vt("Ghi chú mới"), sub: vt("Ingest vào vault"), icon: "pencil", hue: "green" }),
    w("link-list", 6, 6, 3, 2, { linkStyle: "quick-action", label: vt("Ý tưởng content"), sub: vt("Kho ý tưởng"), icon: "sparkles", hue: "amber" }),
    w("link-list", 9, 6, 3, 2, { linkStyle: "quick-action", label: vt("Mở dự án"), sub: vt("Thư mục dự án"), icon: "folder", hue: "slate" }),
    w("radar", 0, 8, 6, 4, {
      axes: [vt("Điều hành"), vt("Kinh doanh"), vt("Học"), vt("Sức khoẻ"), vt("Gia đình"), "Content"],
      values: [85, 72, 55, 45, 62, 80],
    }),
    w("collection", 6, 8, 6, 4, {
      title: vt("Việc cần làm"),
      collectionId: "tpl_dieuhanh_open_tasks",
      view: "list",
      limit: 12,
    }),
    w("pomodoro", 0, 12, 3, 4, { time: "25:00" }),
    w("collection", 3, 12, 9, 4, {
      title: "Task Manager",
      collectionId: "tpl_dieuhanh_open_tasks",
      statusProp: "status",
      view: "table",
      limit: 12,
    }),
    w("kpi", 0, 16, 3, 2, { label: vt("Số dự án"), dataMode: "count", collectionId: "tpl_dieuhanh_projects", accent: "blue" }),
    w("kpi", 3, 16, 3, 2, { label: vt("Việc đang mở"), dataMode: "count", collectionId: "tpl_dieuhanh_open_tasks", accent: "amber" }),
    w("kpi", 6, 16, 3, 2, { label: "Concept", dataMode: "count", collectionId: "tpl_dieuhanh_concepts", accent: "green" }),
    w("kpi", 9, 16, 3, 2, { label: "Framework", dataMode: "count", collectionId: "tpl_dieuhanh_frameworks", accent: "blue" }),
    w("list", 0, 18, 6, 3, {
      title: vt("Nhắc & sự kiện"),
      items: [
        { when: "09:00", text: vt("Họp vận hành đội AI agent") },
        { when: "14:30", text: "Demo Pie Dashboard" },
        { when: "17:00", text: vt("Chốt ngân sách ads Q3") },
      ],
    }),
    w("markdown", 6, 18, 6, 3, { content: vt("**Ghi chú nhanh**\n\n- \n- ") }),
    w("timetable", 0, 21, 12, 4, {
      title: vt("Lịch tuần"),
      days: [vt("Hai", undefined, "weekday"), vt("Ba", undefined, "weekday"), vt("Tư", undefined, "weekday"), vt("Năm", undefined, "weekday"), vt("Sáu", undefined, "weekday")],
      rows: [
        { time: "08:00-09:30", cells: [cell(vt("Điều hành"), "blue"), cell(vt("Điều hành"), "blue"), cell(vt("Học"), "green"), cell(vt("Điều hành"), "blue"), cell("Content", "amber")] },
        { time: "09:30-11:30", cells: [cell("Marketing", "amber"), cell("Sale", "green"), cell("Marketing", "amber"), cell("Sale", "green"), cell(vt("Dự án"), "blue")] },
      ],
    }),
    w("calendar", 0, 25, 12, 4, {}),
  ];
}

/** Dashboard mặc định lần chạy đầu: widget + Entity chúng trỏ tới. */
export function defaultDashboardSeed(): { widgets: WidgetInstance[]; collections: CollectionDef[] } {
  return { widgets: buildDieuHanhWidgets(), collections: DIEU_HANH_COLLECTIONS.map((col) => ({ ...col })) };
}

function studentLife(): DashboardTemplateBundle {
  // Course card: 4 stat lines (Total/Completed Assignment, Upcoming/Past Exams) + progress bar %.
  const courseSamples = [
    { title: "Computer Science", cover: "_assets/pie-dashboard/cs.jpg", properties: { total_assignment: 2, completed_assignment: 1, upcoming_exams: 1, past_exams: 0, progress: 5 } },
    { title: "OOP", cover: "_assets/pie-dashboard/oop.jpg", properties: { total_assignment: 2, completed_assignment: 1, upcoming_exams: 1, past_exams: 0, progress: 50 } },
    { title: "Algorithm", cover: "_assets/pie-dashboard/algo.jpg", properties: { total_assignment: 1, completed_assignment: 1, upcoming_exams: 0, past_exams: 0, progress: 10 } },
    { title: "Software", cover: "_assets/pie-dashboard/soft.jpg", properties: { total_assignment: 1, completed_assignment: 1, upcoming_exams: 0, past_exams: 0, progress: 80 } },
    { title: "Data Structure", cover: "_assets/pie-dashboard/ds.jpg", properties: { total_assignment: 3, completed_assignment: 1, upcoming_exams: 0, past_exams: 0, progress: 35 } },
  ];
  const taskSamples = [
    { title: "Update Project Documentation", status: "Not Started", dueOffset: 6, properties: { course: "Computer Science", priority: "High", status: "Not Started" } },
    { title: "Schedule Team Building Event", status: "Not Started", dueOffset: 2, properties: { course: "Algorithm", priority: "Low", status: "Not Started" } },
    { title: "Prepare Quarterly Report", status: "In Progress", dueOffset: 9, properties: { course: "Software", priority: "Medium", status: "In Progress" } },
    { title: "Get Practical Review From Teacher", status: "Not Started", dueOffset: 11, properties: { priority: "High", status: "Not Started" } },
    { title: "Finish Desk Setup", status: "Not Started", dueOffset: 14, properties: { priority: "Medium", status: "Not Started" } },
    { title: "Birthday party items", status: "Not Started", dueOffset: 15, properties: { priority: "Low", status: "Not Started" } },
  ];
  const collections = [
    c("tpl_studentos_courses", "Courses", { kind: "property", property: "type", equals: "course" }, "Course"),
    c("tpl_studentos_tasks", "Academic tasks", { kind: "property", property: "type", equals: "student-task" }, "Task"),
    c("tpl_studentos_assignments", "Assignments", { kind: "property", property: "type", equals: "assignment" }, "Assignment"),
  ];
  const views = [
    v("tpl_studentos_courses_gallery", "tpl_studentos_courses", "Course gallery", {
      view: "gallery",
      coverProp: "cover",
      cardSize: "compact",
      showProps: false,
    }, { limit: 10 }),
    v("tpl_studentos_tasks_table", "tpl_studentos_tasks", "Task table", {
      view: "table",
      statusProp: "status",
      visibleProps: ["course", "priority", "status", "due"],
      propTypes: { course: "status", priority: "status", status: "status", due: "date" },
    }, { limit: 14, sort: [{ property: "due", direction: "asc" }] }),
    v("tpl_studentos_assignments_calendar", "tpl_studentos_assignments", "Assignment calendar", { view: "calendar", dateProp: "due", statusProp: "status" }),
  ];
  return bundle("operations", [
    // ── Sidebar (x=0, w=2): clock(+progress) → quick-action → goal → 3 nav groups → database ──
    // E5d — gộp clock + 3 thanh Year/Month/Week vào 1 card (mockup sb-clock-box); bỏ period-progress rời.
    w("clock", 0, 0, 2, 4, { rail: true, compact: true, analog: true, progressRows: "year,month,week" }),
    w("link-list", 0, 4, 2, 3, {
      rail: true, compact: true, title: "Quick-Action", icon: "list-plus",
      items: [
        { label: "New Task", icon: "list-plus" },
        { label: "New Course", icon: "book-plus" },
        { label: "New Assignment", icon: "file-plus" },
        { label: "New Exam", icon: "clipboard-list" },
        { label: "New Note", icon: "pencil" },
        { label: "New Resource", icon: "wrench" },
      ],
    }),
    w("goal-tracker", 0, 7, 2, 3, {
      title: "Goal Tracker",
      goalsJson: [
        { label: "Q1 / Jan – Mar", percent: 80 },
        { label: "Q2 / Apr – Jun", percent: 0 },
        { label: "Q3 / Jul – Sep", percent: 1 },
        { label: "Q4 / Oct – Dec", percent: 1 },
      ],
    }),
    w("link-list", 0, 10, 2, 2, {
      rail: true, compact: true, title: "Academy-Life", icon: "graduation-cap",
      items: [
        { label: "Time Tracker", icon: "clock" },
        { label: "Task Manager", icon: "list-checks" },
        { label: "Thesis Companion", icon: "book-marked" },
        { label: "Courses", icon: "graduation-cap" },
        { label: "Timetable", icon: "calendar-range" },
      ],
    }),
    w("link-list", 0, 12, 2, 3, {
      rail: true, compact: true, title: "Personal-Life", icon: "activity",
      items: [
        { label: "Wheel of Life", icon: "circle" },
        { label: "Habit Tracker", icon: "check-square" },
        { label: "Daily Journal", icon: "pencil" },
        { label: "Quarterly Goals", icon: "target" },
        { label: "Reflection Diary", icon: "book-open" },
        { label: "Finance Tracker", icon: "wallet" },
      ],
    }),
    w("link-list", 0, 15, 2, 2, {
      rail: true, compact: true, title: "Future-Plan", icon: "briefcase",
      items: [
        { label: "Internship / Job", icon: "briefcase" },
        { label: "Professional Portfolio", icon: "folder" },
      ],
    }),
    w("sticker", 0, 17, 2, 1, { label: "Database", icon: "database", tone: "slate" }),

    // ── Courses — tiêu đề section GỘP vào collection (bỏ heading rời) để mép trên thẳng với đồng hồ (y=0). ──
    collectionWidget(2, 0, 10, 5, "Courses", "tpl_studentos_courses", "tpl_studentos_courses_gallery", "gallery", {
      icon: "graduation-cap",
      sourceTag: "type: course",
      sampleItems: courseSamples,
      statProps: ["total_assignment", "completed_assignment", "upcoming_exams", "past_exams"],
      progressProp: "progress",
      cardSize: "compact",
      columns: 5, // E5d — 5 card giãn kín hàng (mockup .courses repeat(5,minmax(0,1fr))).
      // E5d — bỏ hideTools: toolbar (search/All/switcher) do CSS gate theo .is-edit — ẩn ở View, hiện ở Edit.
    }),

    // ── Category tiles (4, chia đều 1 hàng qua grid nội bộ — E5f, thay 4 widget image w=3/2/3/2 cũ
    //    vốn không chia đều 10 cột lưới ngoài) ──
    w("tile-row", 2, 5, 10, 3, {
      tilesJson: [
        { label: "Assignments", icon: "file-text", img: "_assets/pie-dashboard/assign.jpg" },
        { label: "Resources", icon: "folder", img: "_assets/pie-dashboard/res.jpg" },
        { label: "Notes", icon: "pencil", img: "_assets/pie-dashboard/notes.jpg" },
        { label: "Exams", icon: "clipboard-list", img: "_assets/pie-dashboard/exams.jpg" },
      ],
      footer: "New page",
    }),

    // ── Mid: Wheel + Pomodoro | To-Dos + Reminder + Task table ──
    // E5f — y += 1 so với trước (7→8, 11→12, 16→17, 22→23...): tile-row phía trên cao h=3 (thay vì
    // h=2 của 4 widget image cũ) nên toàn bộ hàng dưới dời xuống 1 row để không chồng lấp.
    w("radar", 2, 8, 3, 4, {
      title: "Wheel of Life",
      axes: ["Leadership", "Break", "Lifestyle", "Physical Youth", "Money", "Family", "Career"],
      values: [8, 7, 9, 5, 4, 7, 6],
      max: 10,
      chartColor: "var(--pd-chart)",
      footer: "Powered by ChartBase",
    }),
    w("pomodoro", 2, 12, 3, 3, { time: "25:00", bg: "_assets/pie-dashboard/pomo.jpg" }),
    w("list", 5, 8, 3, 4, {
      title: "Mini-To-Do's",
      checkbox: true,
      footer: "New Mini To-Do",
      items: [
        { text: "Organize the desk", done: false },
        { text: "Order protein supplements", done: false },
        { text: "Buy Hyperfocus book", done: false },
        { text: "Need highlighter", done: false },
        { text: "Desk mat", done: false },
        { text: "to-do", done: false },
      ],
    }),
    w("reminder-events", 8, 8, 4, 4, {
      title: "Reminder / Events",
      eventsJson: [
        { text: "Meetup with friends", date: sampleDateValue(10) },
        { text: "Night out with friends", date: sampleDateValue(14) },
        { text: "Joy's birthday", date: sampleDateValue(15) },
      ],
    }),
    collectionWidget(5, 12, 7, 5, "Task-Manager", "tpl_studentos_tasks", "tpl_studentos_tasks_table", "table", {
      sampleItems: taskSamples,
      // E5d — bỏ hideTools: toolbar do CSS gate theo .is-edit (View ẩn / Edit hiện). Tabs vẫn giữ.
      tabs: [
        { label: "This Week", icon: "list-checks" },
        { label: "Unrelated Task" },
        { label: "Task's Priority Board", icon: "layers" },
      ],
    }),

    // ── Timetable — S27: header phẳng (title/icon/sourceTag), widget tự render TRONG card. ──
    w("timetable", 2, 17, 10, 6, {
      title: "TimeTable",
      icon: "calendar-range",
      sourceTag: "weekly",
      days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      rows: [
        { time: "8:00 - 9:00", cells: [{ label: "Computer Science", color: "blue" }, { label: "Computer Science", color: "blue" }, { label: "Algorithm", color: "green" }, { label: "Software", color: "amber" }, { label: "Computer Science", color: "blue" }] },
        { time: "9:00 - 10:00", cells: [{ label: "Algorithm", color: "green" }, { label: "Computer Science", color: "blue" }, { label: "Algorithm", color: "green" }, { label: "Software", color: "amber" }, { label: "Algorithm", color: "green" }] },
        { time: "10:00 - 11:00", cells: [{ label: "Software", color: "amber" }, { label: "Computer Science", color: "blue" }, { label: "Algorithm", color: "green" }, { label: "Software", color: "amber" }, { label: "Software", color: "amber" }] },
        { time: "11:00 - 12:00", cells: [{}, {}, {}, {}, {}] },
        { time: "12:00 - 1:00", cells: [{ label: "Data Structure", color: "blue" }, { label: "OOP", color: "red" }, { label: "Data Structure", color: "blue" }, { label: "OOP", color: "red" }, { label: "Data Structure", color: "blue" }] },
        { time: "1:00 - 2:00", cells: [{ label: "Data Structure", color: "blue" }, { label: "Software", color: "amber" }, { label: "Data Structure", color: "blue" }, { label: "OOP", color: "red" }, { label: "Data Structure", color: "blue" }] },
        { time: "2:00 - 3:00", cells: [{ label: "OOP", color: "red" }, { label: "Algorithm", color: "green" }, { label: "Data Structure", color: "blue" }, { label: "OOP", color: "red" }, { label: "OOP", color: "red" }] },
      ],
    }),

    // ── Academic Calendar — S27: header phẳng; chip để trống → tự suy "type: assignment" từ Entity. ──
    w("academic-calendar", 2, 23, 10, 5, {
      title: "Academic-Calendar",
      icon: "calendar",
      collectionId: "tpl_studentos_assignments",
      viewId: "tpl_studentos_assignments_calendar",
      dateProp: "due",
      courseProp: "course",
    }),
  ], collections, views, { kind: "image", src: "_assets/pie-dashboard/jungle-cover.jpg", avatar: "_assets/pie-dashboard/avatar.jpg", height: 150 });
}

function bookshelf(): DashboardTemplateBundle {
  const collections = [
    c("tpl_books_reading", "Reading nook", { kind: "property", property: "type", equals: "book" }, "Book"),
    c("tpl_books_wishlist", "Wishlist", { kind: "property", property: "type", equals: "book-wishlist" }, "Book"),
  ];
  const views = [
    v("tpl_books_reading_table", "tpl_books_reading", "Reading table", {
      view: "table",
      coverProp: "cover",
      statusProp: "status",
      visibleProps: ["author", "genre", "status", "completed"],
      propTypes: { status: "status", completed: "checkbox" },
    }, { limit: 20 }),
    v("tpl_books_reading_gallery", "tpl_books_reading", "Favorites gallery", {
      view: "gallery",
      coverProp: "cover",
      statusProp: "status",
      visibleProps: ["author", "genre"],
      propTypes: { status: "status" },
      cardSize: "compact",
    }, { limit: 8 }),
    v("tpl_books_wishlist_table", "tpl_books_wishlist", "Wishlist", { view: "table", statusProp: "status" }, { limit: 12 }),
  ];
  return bundle("soft-pink", [
    w("banner", 0, 0, 12, 2, { title: "bookshelf *:..｡", subtitle: "Reading tracker, quotes, wishlist", tone: "pink" }),
    w("collage", 0, 2, 2, 4, {
      title: "pink nook",
      tone: "pink",
      items: [
        { title: "current", hue: "pink" },
        { title: "quote", hue: "amber" },
        { title: "shelf", hue: "slate" },
      ],
    }),
    w("markdown", 2, 2, 4, 2, { content: "**currently reading**\n\nTitle: Week Hero Class\nAuthor: TheGardenFairy" }),
    w("clock", 6, 2, 2, 2, { label: "Reading time" }),
    w("quote", 8, 2, 4, 2, { text: "But if you tame me, then we shall need each other.", by: "Antoine de Saint-Exupery" }),
    collectionWidget(0, 6, 12, 5, "reading nook", "tpl_books_reading", "tpl_books_reading_table", "table"),
    collectionWidget(2, 11, 6, 4, "All Time Favorites", "tpl_books_reading", "tpl_books_reading_gallery", "gallery"),
    w("list", 8, 11, 4, 4, { title: "to-do list", items: [{ text: "add book" }, { text: "update reading goal" }] }),
    collectionWidget(0, 15, 12, 4, "Wishlist", "tpl_books_wishlist", "tpl_books_wishlist_table", "table"),
  ], collections, views, { kind: "gradient", height: 140 });
}

function cookingPlanner(): DashboardTemplateBundle {
  const collections = [
    c("tpl_cook_meals", "Meals", { kind: "property", property: "type", equals: "meal" }, "Meal"),
    c("tpl_cook_pantry", "Pantry", { kind: "property", property: "type", equals: "ingredient" }, "Ingredient"),
    c("tpl_cook_events", "Kitchen events", { kind: "property", property: "type", equals: "event" }, "Event"),
  ];
  const views = [
    v("tpl_cook_meals_board", "tpl_cook_meals", "Meal prep", {
      view: "gallery",
      coverProp: "cover",
      statusProp: "day",
      visibleProps: ["day", "type", "rating"],
      propTypes: { day: "status", rating: "number" },
      cardSize: "compact",
    }, { limit: 14 }),
    v("tpl_cook_pantry_table", "tpl_cook_pantry", "Pantry", { view: "table", statusProp: "status" }, { limit: 20 }),
    v("tpl_cook_events_calendar", "tpl_cook_events", "Upcoming events", { view: "calendar", dateProp: "date" }),
  ];
  return bundle("cozy", [
    w("banner", 0, 0, 12, 2, { title: "Cooking Planner", subtitle: "Meal prep, pantry, recipes, kitchen tasks", tone: "amber" }),
    w("list", 0, 2, 2, 4, { title: "My Shopping list", items: [{ text: "eggs" }, { text: "lemon", done: true }, { text: "flour" }] }),
    w("collage", 2, 2, 2, 4, {
      title: "pantry",
      tone: "amber",
      items: [
        { title: "prep", hue: "amber" },
        { title: "recipe", hue: "green" },
        { title: "timer", hue: "red" },
      ],
    }),
    w("pomodoro", 4, 2, 5, 4, { time: "1:00:00" }),
    collectionWidget(9, 2, 3, 4, "Pantry", "tpl_cook_pantry", "tpl_cook_pantry_table", "table"),
    collectionWidget(0, 6, 12, 4, "Week Meal Prep", "tpl_cook_meals", "tpl_cook_meals_board", "gallery"),
    collectionWidget(0, 10, 8, 5, "Upcoming Events", "tpl_cook_events", "tpl_cook_events_calendar", "calendar"),
    w("clock", 8, 10, 4, 3, { label: "Kitchen clock" }),
    collectionWidget(0, 15, 7, 5, "New Recipes To Try", "tpl_cook_meals", "tpl_cook_meals_board", "gallery"),
    w("list", 7, 15, 5, 5, { title: "My Kitchen Tasks", items: [{ text: "Clean oven", done: true }, { text: "Prepare pizza toppings" }] }),
  ], collections, views, { kind: "gradient", height: 150 });
}

function ceoCommand(): DashboardTemplateBundle {
  const projectSamples = [
    { title: "Q3 revenue operating plan", status: "In progress", properties: { owner: "CEO", due: sampleDateValue(10), status: "In progress" } },
    { title: "Hiring model revision", status: "Review", properties: { owner: "People", due: sampleDateValue(18), status: "Review" } },
    { title: "Enterprise pricing package", status: "Backlog", properties: { owner: "Sales", due: sampleDateValue(24), status: "Backlog" } },
  ];
  const taskSamples = [
    { title: "Approve runway scenario", status: "High", dueOffset: 3, properties: { owner: "Finance", priority: "High" } },
    { title: "Review expansion memo", status: "Medium", dueOffset: 8, properties: { owner: "Ops", priority: "Medium" } },
    { title: "Send board pre-read", status: "High", dueOffset: 12, properties: { owner: "CEO", priority: "High" } },
  ];
  const riskSamples = [
    { title: "Pipeline concentration", status: "High", properties: { owner: "Sales", severity: "High" } },
    { title: "Delivery capacity", status: "Medium", properties: { owner: "Ops", severity: "Medium" } },
  ];
  const collections = [
    c("tpl_ceo_projects", "Strategic projects", { kind: "property", property: "type", equals: "project" }, "Project"),
    c("tpl_ceo_tasks", "Executive tasks", { kind: "task", status: "open" }, "Task"),
    c("tpl_ceo_risks", "Risks", { kind: "property", property: "type", equals: "risk" }, "Risk"),
  ];
  const views = [
    v("tpl_ceo_projects_table", "tpl_ceo_projects", "Projects", {
      view: "table",
      statusProp: "status",
      visibleProps: ["owner", "status", "due"],
      propTypes: { status: "status", due: "date" },
    }, { limit: 12 }),
    v("tpl_ceo_tasks_table", "tpl_ceo_tasks", "Tasks", {
      view: "table",
      statusProp: "priority",
      visibleProps: ["owner", "priority", "due"],
      propTypes: { priority: "status", due: "date" },
    }, { limit: 12 }),
    v("tpl_ceo_tasks_timeline", "tpl_ceo_tasks", "Task timeline", { view: "timeline", dateProp: "due", statusProp: "priority", propTypes: { priority: "status", due: "date" } }, { limit: 12 }),
    v("tpl_ceo_risks_table", "tpl_ceo_risks", "Risks", {
      view: "table",
      statusProp: "severity",
      visibleProps: ["owner", "severity"],
      propTypes: { severity: "status" },
    }, { limit: 8 }),
  ];
  return bundle("enterprise-clean", [
    w("banner", 0, 0, 12, 2, { title: "CEO Command Center", subtitle: "Strategy, execution, risks, decisions", tone: "blue" }),
    kpi(0, 2, "Projects", "tpl_ceo_projects", "tpl_ceo_projects_table", "blue"),
    kpi(3, 2, "Open tasks", "tpl_ceo_tasks", "tpl_ceo_tasks_table", "amber"),
    kpi(6, 2, "Risks", "tpl_ceo_risks", "tpl_ceo_risks_table", "red"),
    w("markdown", 9, 2, 3, 2, { content: "**Decision log**\n\n- Pricing review\n- Hiring plan" }),
    collectionWidget(0, 4, 8, 5, "Strategic Projects", "tpl_ceo_projects", "tpl_ceo_projects_table", "table", { sampleItems: projectSamples }),
    collectionWidget(8, 4, 4, 5, "Top Risks", "tpl_ceo_risks", "tpl_ceo_risks_table", "table", { sampleItems: riskSamples }),
    collectionWidget(0, 9, 8, 5, "Executive Timeline", "tpl_ceo_tasks", "tpl_ceo_tasks_timeline", "timeline", { sampleItems: taskSamples }),
    w("list", 8, 9, 4, 5, { title: "Board agenda", items: [{ text: "Revenue forecast" }, { text: "Hiring constraints" }, { text: "Ops bottlenecks" }] }),
  ], collections, views);
}

function salesCrm(): DashboardTemplateBundle {
  const leadSamples = [
    { title: "Acme Corp", status: "Discovery", properties: { stage: "Discovery", owner: "Linh", value: "$12k" } },
    { title: "Northstar Studio", status: "Proposal", properties: { stage: "Proposal", owner: "An", value: "$8k" } },
    { title: "Bright Ops", status: "Negotiation", properties: { stage: "Negotiation", owner: "Minh", value: "$22k" } },
    { title: "Kite Retail", status: "Won", properties: { stage: "Won", owner: "Linh", value: "$15k" } },
  ];
  const accountSamples = [
    { title: "Acme Corp", status: "Active", properties: { status: "Active", owner: "Linh", plan: "Team" } },
    { title: "Northstar Studio", status: "Trial", properties: { status: "Trial", owner: "An", plan: "Business" } },
  ];
  const followupSamples = [
    { title: "Send proposal deck", status: "Open", dueOffset: 2, properties: { owner: "An", priority: "High" } },
    { title: "Book renewal call", status: "Open", dueOffset: 5, properties: { owner: "Linh", priority: "Medium" } },
  ];
  const collections = [
    c("tpl_sales_leads", "Leads", { kind: "property", property: "type", equals: "lead" }, "Lead"),
    c("tpl_sales_accounts", "Accounts", { kind: "property", property: "type", equals: "account" }, "Account"),
    c("tpl_sales_tasks", "Sales tasks", { kind: "task", status: "open" }, "Task"),
  ];
  const views = [
    v("tpl_sales_leads_board", "tpl_sales_leads", "Pipeline", { view: "board", groupProp: "stage", statusProp: "stage", coverProp: "logo" }, { limit: 16 }),
    v("tpl_sales_accounts_table", "tpl_sales_accounts", "Accounts", {
      view: "table",
      statusProp: "status",
      visibleProps: ["owner", "status", "plan"],
      propTypes: { status: "status" },
    }, { limit: 20 }),
    v("tpl_sales_tasks_table", "tpl_sales_tasks", "Follow-ups", {
      view: "table",
      statusProp: "priority",
      visibleProps: ["owner", "priority", "due"],
      propTypes: { priority: "status", due: "date" },
    }, { limit: 12, sort: [{ property: "due", direction: "asc" }] }),
  ];
  return bundle("enterprise-clean", [
    w("banner", 0, 0, 12, 2, { title: "Sales CRM", subtitle: "Pipeline, accounts, follow-ups", tone: "blue" }),
    kpi(0, 2, "Leads", "tpl_sales_leads", "tpl_sales_leads_board", "blue"),
    kpi(3, 2, "Accounts", "tpl_sales_accounts", "tpl_sales_accounts_table", "green"),
    kpi(6, 2, "Follow-ups", "tpl_sales_tasks", "tpl_sales_tasks_table", "amber"),
    w("link-list", 9, 2, 3, 2, { title: "Quick add", items: [{ label: "Lead", icon: "user-plus" }, { label: "Call note", icon: "phone" }] }),
    collectionWidget(0, 4, 12, 5, "Pipeline", "tpl_sales_leads", "tpl_sales_leads_board", "board", { sampleItems: leadSamples }),
    collectionWidget(0, 9, 7, 5, "Accounts", "tpl_sales_accounts", "tpl_sales_accounts_table", "table", { sampleItems: accountSamples }),
    collectionWidget(7, 9, 5, 5, "Follow-ups", "tpl_sales_tasks", "tpl_sales_tasks_table", "table", { sampleItems: followupSamples }),
  ], collections, views);
}

function projectOps(): DashboardTemplateBundle {
  const projectSamples = [
    { title: "Client portal launch", status: "In progress", properties: { status: "In progress", owner: "PM", due: sampleDateValue(8) } },
    { title: "Warehouse SOP cleanup", status: "Review", properties: { status: "Review", owner: "Ops", due: sampleDateValue(15) } },
    { title: "Reporting automation", status: "Backlog", properties: { status: "Backlog", owner: "Data", due: sampleDateValue(22) } },
    { title: "Vendor onboarding", status: "Done", properties: { status: "Done", owner: "Admin", due: sampleDateValue(-4) } },
  ];
  const taskSamples = [
    { title: "Confirm stakeholder map", status: "High", dueOffset: 4, properties: { owner: "PM", priority: "High" } },
    { title: "Draft SOP checklist", status: "Medium", dueOffset: 6, properties: { owner: "Ops", priority: "Medium" } },
    { title: "QA dashboard metrics", status: "Low", dueOffset: 11, properties: { owner: "Data", priority: "Low" } },
  ];
  const sopSamples = [
    { title: "Lead intake SOP", status: "Approved", properties: { status: "Approved", owner: "Sales" } },
    { title: "Project kickoff SOP", status: "Draft", properties: { status: "Draft", owner: "PM" } },
  ];
  const collections = [
    c("tpl_ops_projects", "Projects", { kind: "property", property: "type", equals: "project" }, "Project"),
    c("tpl_ops_tasks", "Ops tasks", { kind: "task", status: "open" }, "Task"),
    c("tpl_ops_sops", "SOPs", { kind: "property", property: "type", equals: "sop" }, "SOP"),
  ];
  const views = [
    v("tpl_ops_projects_board", "tpl_ops_projects", "Project board", { view: "board", groupProp: "status", coverProp: "cover", statusProp: "status" }, { limit: 12 }),
    v("tpl_ops_tasks_table", "tpl_ops_tasks", "Task table", {
      view: "table",
      statusProp: "priority",
      visibleProps: ["owner", "priority", "due"],
      propTypes: { priority: "status", due: "date" },
    }, { limit: 18, sort: [{ property: "due", direction: "asc" }] }),
    v("tpl_ops_sops_table", "tpl_ops_sops", "SOP library", {
      view: "table",
      statusProp: "status",
      visibleProps: ["owner", "status"],
      propTypes: { status: "status" },
    }, { limit: 12 }),
  ];
  return bundle("operations", [
    w("banner", 0, 0, 12, 2, { title: "Project Ops", subtitle: "Delivery, SOPs, owners, deadlines", tone: "green" }),
    kpi(0, 2, "Projects", "tpl_ops_projects", "tpl_ops_projects_board", "green"),
    kpi(3, 2, "Tasks", "tpl_ops_tasks", "tpl_ops_tasks_table", "amber"),
    kpi(6, 2, "SOPs", "tpl_ops_sops", "tpl_ops_sops_table", "blue"),
    w("radar", 9, 2, 3, 3, { axes: ["Scope", "Time", "Cost", "Quality", "Risk"], values: [80, 64, 72, 88, 55] }),
    collectionWidget(0, 5, 12, 5, "Project Board", "tpl_ops_projects", "tpl_ops_projects_board", "board", { sampleItems: projectSamples }),
    collectionWidget(0, 10, 8, 5, "Task Manager", "tpl_ops_tasks", "tpl_ops_tasks_table", "table", { sampleItems: taskSamples }),
    collectionWidget(8, 10, 4, 5, "SOP Library", "tpl_ops_sops", "tpl_ops_sops_table", "table", { sampleItems: sopSamples }),
  ], collections, views);
}

export const builtinTemplates: DashboardTemplate[] = [
  { id: "student-life-os", name: "Student Life OS", desc: "Courses, tasks, calendar", icon: "graduation-cap", category: "Personal", themeId: "operations", build: studentLife },
  { id: "bookshelf", name: "Bookshelf / Reading Nook", desc: "Books, quotes, wishlist", icon: "book-open", category: "Personal", themeId: "soft-pink", build: bookshelf },
  { id: "cooking-planner", name: "Cooking Planner", desc: "Meals, pantry, recipes", icon: "utensils", category: "Personal", themeId: "cozy", build: cookingPlanner },
  { id: "ceo-command", name: "CEO Command Center", desc: "Strategy and risks", icon: "briefcase-business", category: "Business", themeId: "enterprise-clean", build: ceoCommand },
  { id: "sales-crm", name: "Sales CRM", desc: "Pipeline and follow-ups", icon: "handshake", category: "Business", themeId: "enterprise-clean", build: salesCrm },
  { id: "project-ops", name: "Project Ops", desc: "Delivery and SOPs", icon: "kanban", category: "Business", themeId: "operations", build: projectOps },
];
