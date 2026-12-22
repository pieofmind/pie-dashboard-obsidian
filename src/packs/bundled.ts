// File do `npm run gen:packs-bundle` sinh từ packs/. ĐỪNG sửa tay — sửa packs/ rồi sinh lại.
import type { PackBundle } from "../data/pack-install";

export const BUNDLED_PACKS: PackBundle[] = [
 {
  "manifest": {
   "id": "hoc-tap",
   "name": "Học tập",
   "desc": "Khoá học đang theo, bài tập sắp đến hạn và giờ tự học mỗi ngày.",
   "icon": "graduation-cap",
   "tier": "free",
   "folders": {
    "courses": {
     "label": "Khoá học",
     "default": "Học tập/Khoá học"
    },
    "tasks": {
     "label": "Bài tập",
     "default": "Học tập/Bài tập"
    },
    "log": {
     "label": "Nhật ký học",
     "default": "Học tập/Nhật ký học"
    }
   },
   "sources": [
    {
     "key": "courses",
     "label": "Khoá học đang theo",
     "folder": "courses",
     "property": "status",
     "equals": "active",
     "sample": "data/courses/khoa-hoc-mau.md"
    },
    {
     "key": "tasks",
     "label": "Bài tập và bài kiểm tra",
     "folder": "tasks",
     "property": "type",
     "equals": "assignment",
     "sample": "data/tasks/bai-tap-mau.md"
    },
    {
     "key": "log",
     "label": "Buổi tự học",
     "folder": "log",
     "property": "type",
     "equals": "study-session",
     "sample": "data/log/buoi-hoc-mau.md"
    }
   ]
  },
  "files": {
   "dashboard.md": "---\npie-dashboard: parsed\n---\n\n%% Dashboard do plugin Pie Dashboard quản lý — sửa trong Obsidian, đừng sửa tay khối JSON. %%\n\n```json\n{\n \"version\": 16,\n \"dashboard\": {\n  \"id\": \"\",\n  \"name\": \"Học tập\",\n  \"locked\": false,\n  \"role\": \"editor\",\n  \"theme\": {\n   \"id\": \"cozy\",\n   \"label\": \"Cozy\",\n   \"mode\": \"auto\",\n   \"accent\": \"#d08a5b\",\n   \"surface\": \"\",\n   \"radius\": \"soft\",\n   \"density\": \"compact\",\n   \"font\": \"system\",\n   \"cardStyle\": \"solid\"\n  },\n  \"widgets\": [\n   {\n    \"id\": \"w_hoctap_01\",\n    \"type\": \"clock\",\n    \"x\": 0,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 4,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"analog\": true,\n     \"progressRows\": \"year,month,week\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_02\",\n    \"type\": \"link-list\",\n    \"x\": 0,\n    \"y\": 4,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"title\": \"Học tập\",\n     \"icon\": \"graduation-cap\",\n     \"items\": [\n      {\n       \"label\": \"Hướng dẫn cập nhật\",\n       \"icon\": \"book-open\",\n       \"note\": \"{{guide}}\"\n      }\n     ]\n    }\n   },\n   {\n    \"id\": \"w_hoctap_03\",\n    \"type\": \"goal-tracker\",\n    \"x\": 2,\n    \"y\": 0,\n    \"w\": 4,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Tiến độ khoá học\",\n     \"valueProp\": \"progress\",\n     \"yearLine\": false,\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_hoctap_src1\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_04\",\n    \"type\": \"collection\",\n    \"x\": 6,\n    \"y\": 0,\n    \"w\": 6,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Khoá học đang theo\",\n     \"icon\": \"graduation-cap\",\n     \"view\": \"table\",\n     \"visibleProps\": \"progress,teacher,end_date\",\n     \"propLabels\": \"progress:Tiến độ, teacher:Giảng viên, end_date:Kết thúc\",\n     \"statusProp\": \"status\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_hoctap_src1\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_05\",\n    \"type\": \"academic-calendar\",\n    \"x\": 2,\n    \"y\": 4,\n    \"w\": 10,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Lịch bài tập\",\n     \"dateProp\": \"due\",\n     \"courseProp\": \"course\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_hoctap_src2\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_06\",\n    \"type\": \"collection\",\n    \"x\": 2,\n    \"y\": 8,\n    \"w\": 6,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Danh sách bài tập\",\n     \"icon\": \"list-checks\",\n     \"view\": \"table\",\n     \"visibleProps\": \"course,due,status\",\n     \"propLabels\": \"course:Khoá, due:Hạn, status:Trạng thái\",\n     \"statusProp\": \"status\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_hoctap_src2\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_07\",\n    \"type\": \"life-streak\",\n    \"x\": 8,\n    \"y\": 8,\n    \"w\": 4,\n    \"h\": 5,\n    \"config\": {\n     \"dateProp\": \"date\",\n     \"valueProp\": \"minutes\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_hoctap_src3\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_08\",\n    \"type\": \"line-area\",\n    \"x\": 2,\n    \"y\": 13,\n    \"w\": 6,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Phút học mỗi ngày\",\n     \"dateProp\": \"date\",\n     \"days\": 30,\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"date\",\n       \"granularity\": \"day\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"minutes\"\n       }\n      ]\n     },\n     \"lineStyle\": \"area\",\n     \"collectionId\": \"c_hoctap_src3\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_09\",\n    \"type\": \"bar-rank\",\n    \"x\": 8,\n    \"y\": 13,\n    \"w\": 4,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Phút học theo khoá\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"minutes\"\n       }\n      ],\n      \"dimension\": {\n       \"prop\": \"course\"\n      },\n      \"limit\": 6\n     },\n     \"barStyle\": \"rank\",\n     \"collectionId\": \"c_hoctap_src3\"\n    }\n   }\n  ]\n },\n \"collections\": [\n  {\n   \"id\": \"c_hoctap_src1\",\n   \"name\": \"Tiến độ khoá học\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"status\",\n    \"equals\": \"active\",\n    \"folder\": \"{{folder:courses}}\"\n   }\n  },\n  {\n   \"id\": \"c_hoctap_src2\",\n   \"name\": \"Lịch bài tập\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"assignment\",\n    \"folder\": \"{{folder:tasks}}\"\n   }\n  },\n  {\n   \"id\": \"c_hoctap_src3\",\n   \"name\": \"Thuộc tính: study-session\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"study-session\",\n    \"folder\": \"{{folder:log}}\"\n   }\n  }\n ],\n \"views\": []\n}\n```\n",
   "huong-dan.md": "---\ntype: guide\n---\n\n# Hướng dẫn cập nhật — Học tập\n\nNote này nói **mỗi widget trên dashboard lấy dữ liệu từ đâu** và **anh cập nhật bằng cách nào**.\nDashboard chỉ ĐỌC: mọi con số đều đến từ note trong các thư mục dưới đây.\n\n## Dữ liệu nằm ở đâu\n\n| Thư mục | Chứa gì | Dấu nhận biết |\n|---|---|---|\n| `{{folder:courses}}` | Khoá học đang theo | `status: active` |\n| `{{folder:tasks}}` | Bài tập và bài kiểm tra | `type: assignment` |\n| `{{folder:log}}` | Buổi tự học | `type: study-session` |\n\n## Widget nào đọc gì\n\n| Widget | Nguồn | Property nó đọc |\n|---|---|---|\n| Tiến độ khoá học | `{{folder:courses}}` | `progress` (0–100) |\n| Khoá học đang theo | `{{folder:courses}}` | `progress`, `teacher`, `end_date`, `status` |\n| Lịch bài tập | `{{folder:tasks}}` | `due` (ngày hạn), `course` |\n| Danh sách bài tập | `{{folder:tasks}}` | `course`, `due`, `status` |\n| Phút học mỗi ngày | `{{folder:log}}` | `minutes` cộng theo `date` |\n| Chuỗi ngày học | `{{folder:log}}` | `minutes` > 0 theo `date` |\n| Phút học theo khoá | `{{folder:log}}` | `minutes` cộng theo `course` |\n\n## Cập nhật bằng cách nào\n\n**Thêm khoá học.** Bấm **Thêm bản ghi** ở card \"Khoá học đang theo\", hoặc tạo note trong `{{folder:courses}}` có `status: active`. Học xong đổi `status` sang `done` — khoá rời dashboard, note vẫn còn.\n\n**Ghi tiến độ khoá.** Sửa `progress` (0–100) trong note khoá học.\n\n**Thêm bài tập.** Một note mỗi bài trong `{{folder:tasks}}`, có `type: assignment`, `due: YYYY-MM-DD` và `course` ghi đúng **tên note** khoá học. Làm xong đổi `status: done`.\n\n**Ghi buổi tự học.** Mỗi buổi một note trong `{{folder:log}}`: `date: YYYY-MM-DD`, `minutes` là số phút, `course` là tên khoá. Một ngày học nhiều buổi thì tạo nhiều note — dashboard tự cộng.\n\n## Đừng đổi những tên này\n\n`type`, `status`, `progress`, `due`, `course`, `date`, `minutes` — dashboard đọc đúng các tên đó. Đổi tên property là widget tương ứng trống trơn. Đổi tên **thư mục** thì sửa lại nguồn trong Sửa widget, hoặc nhờ agent dựng lại.\n\n## Khi widget trống\n\nWidget đã gắn nguồn mà trống nghĩa là chưa có note nào khớp. Mở note `Kiểm dashboard` trong thư mục\ndashboard — plugin tự ghi ở đó widget nào trống và property nào không tìm thấy trong bản ghi nào.\n"
  },
  "en": {
   "manifest": {
    "id": "hoc-tap",
    "name": "Study",
    "desc": "Current courses, upcoming assignments, and daily self-study time.",
    "icon": "graduation-cap",
    "tier": "free",
    "folders": {
     "courses": {
      "label": "Courses",
      "default": "Study/Courses"
     },
     "tasks": {
      "label": "Assignments",
      "default": "Study/Assignments"
     },
     "log": {
      "label": "Study log",
      "default": "Study/Study log"
     }
    },
    "sources": [
     {
      "key": "courses",
      "label": "Current courses",
      "folder": "courses",
      "property": "status",
      "equals": "active",
      "sample": "data/courses/khoa-hoc-mau.md"
     },
     {
      "key": "tasks",
      "label": "Assignments and tests",
      "folder": "tasks",
      "property": "type",
      "equals": "assignment",
      "sample": "data/tasks/bai-tap-mau.md"
     },
     {
      "key": "log",
      "label": "Study sessions",
      "folder": "log",
      "property": "type",
      "equals": "study-session",
      "sample": "data/log/buoi-hoc-mau.md"
     }
    ]
   },
   "files": {
    "dashboard.md": "---\npie-dashboard: parsed\n---\n\n%% Dashboard managed by the Pie Dashboard plugin — edit it in Obsidian, do not hand-edit the JSON block. %%\n\n```json\n{\n \"version\": 16,\n \"dashboard\": {\n  \"id\": \"\",\n  \"name\": \"Study\",\n  \"locked\": false,\n  \"role\": \"editor\",\n  \"theme\": {\n   \"id\": \"cozy\",\n   \"label\": \"Cozy\",\n   \"mode\": \"auto\",\n   \"accent\": \"#d08a5b\",\n   \"surface\": \"\",\n   \"radius\": \"soft\",\n   \"density\": \"compact\",\n   \"font\": \"system\",\n   \"cardStyle\": \"solid\"\n  },\n  \"widgets\": [\n   {\n    \"id\": \"w_hoctap_01\",\n    \"type\": \"clock\",\n    \"x\": 0,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 4,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"analog\": true,\n     \"progressRows\": \"year,month,week\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_02\",\n    \"type\": \"link-list\",\n    \"x\": 0,\n    \"y\": 4,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"title\": \"Study\",\n     \"icon\": \"graduation-cap\",\n     \"items\": [\n      {\n       \"label\": \"Update guide\",\n       \"icon\": \"book-open\",\n       \"note\": \"{{guide}}\"\n      }\n     ]\n    }\n   },\n   {\n    \"id\": \"w_hoctap_03\",\n    \"type\": \"goal-tracker\",\n    \"x\": 2,\n    \"y\": 0,\n    \"w\": 4,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Course progress\",\n     \"valueProp\": \"progress\",\n     \"yearLine\": false,\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_hoctap_src1\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_04\",\n    \"type\": \"collection\",\n    \"x\": 6,\n    \"y\": 0,\n    \"w\": 6,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Current courses\",\n     \"icon\": \"graduation-cap\",\n     \"view\": \"table\",\n     \"visibleProps\": \"progress,teacher,end_date\",\n     \"propLabels\": \"progress:Progress, teacher:Instructor, end_date:Ends\",\n     \"statusProp\": \"status\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_hoctap_src1\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_05\",\n    \"type\": \"academic-calendar\",\n    \"x\": 2,\n    \"y\": 4,\n    \"w\": 10,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Assignment calendar\",\n     \"dateProp\": \"due\",\n     \"courseProp\": \"course\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_hoctap_src2\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_06\",\n    \"type\": \"collection\",\n    \"x\": 2,\n    \"y\": 8,\n    \"w\": 6,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Assignment list\",\n     \"icon\": \"list-checks\",\n     \"view\": \"table\",\n     \"visibleProps\": \"course,due,status\",\n     \"propLabels\": \"course:Course, due:Due, status:Status\",\n     \"statusProp\": \"status\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_hoctap_src2\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_07\",\n    \"type\": \"life-streak\",\n    \"x\": 8,\n    \"y\": 8,\n    \"w\": 4,\n    \"h\": 5,\n    \"config\": {\n     \"dateProp\": \"date\",\n     \"valueProp\": \"minutes\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_hoctap_src3\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_08\",\n    \"type\": \"line-area\",\n    \"x\": 2,\n    \"y\": 13,\n    \"w\": 6,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Study minutes per day\",\n     \"dateProp\": \"date\",\n     \"days\": 30,\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"date\",\n       \"granularity\": \"day\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"minutes\"\n       }\n      ]\n     },\n     \"lineStyle\": \"area\",\n     \"collectionId\": \"c_hoctap_src3\"\n    }\n   },\n   {\n    \"id\": \"w_hoctap_09\",\n    \"type\": \"bar-rank\",\n    \"x\": 8,\n    \"y\": 13,\n    \"w\": 4,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Study minutes by course\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"minutes\"\n       }\n      ],\n      \"dimension\": {\n       \"prop\": \"course\"\n      },\n      \"limit\": 6\n     },\n     \"barStyle\": \"rank\",\n     \"collectionId\": \"c_hoctap_src3\"\n    }\n   }\n  ]\n },\n \"collections\": [\n  {\n   \"id\": \"c_hoctap_src1\",\n   \"name\": \"Course progress\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"status\",\n    \"equals\": \"active\",\n    \"folder\": \"{{folder:courses}}\"\n   }\n  },\n  {\n   \"id\": \"c_hoctap_src2\",\n   \"name\": \"Assignment calendar\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"assignment\",\n    \"folder\": \"{{folder:tasks}}\"\n   }\n  },\n  {\n   \"id\": \"c_hoctap_src3\",\n   \"name\": \"Property: study-session\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"study-session\",\n    \"folder\": \"{{folder:log}}\"\n   }\n  }\n ],\n \"views\": []\n}\n```\n",
    "huong-dan.md": "---\ntype: guide\n---\n\n# Update guide — Study\n\nThis note says **where each widget on the dashboard gets its data** and **how you update it**.\nThe dashboard only READS: every number comes from notes in the folders below.\n\n## Where the data lives\n\n| Folder | What it holds | How it is recognized |\n|---|---|---|\n| `{{folder:courses}}` | Current courses | `status: active` |\n| `{{folder:tasks}}` | Assignments and tests | `type: assignment` |\n| `{{folder:log}}` | Study sessions | `type: study-session` |\n\n## Which widget reads what\n\n| Widget | Source | Properties it reads |\n|---|---|---|\n| Course progress | `{{folder:courses}}` | `progress` (0–100) |\n| Current courses | `{{folder:courses}}` | `progress`, `teacher`, `end_date`, `status` |\n| Assignment calendar | `{{folder:tasks}}` | `due` (due date), `course` |\n| Assignment list | `{{folder:tasks}}` | `course`, `due`, `status` |\n| Study minutes per day | `{{folder:log}}` | `minutes` summed by `date` |\n| Study day streak | `{{folder:log}}` | `minutes` > 0 by `date` |\n| Study minutes by course | `{{folder:log}}` | `minutes` summed by `course` |\n\n## How to update\n\n**Add a course.** Click **Add record** on the \"Current courses\" card, or create a note in `{{folder:courses}}` with `status: active`. When you finish it, change `status` to `done` — the course leaves the dashboard, the note stays.\n\n**Record course progress.** Edit `progress` (0–100) in the course note.\n\n**Add an assignment.** One note per assignment in `{{folder:tasks}}`, with `type: assignment`, `due: YYYY-MM-DD`, and `course` set to the exact **note name** of the course. When done, change to `status: done`.\n\n**Log a study session.** One note per session in `{{folder:log}}`: `date: YYYY-MM-DD`, `minutes` is the number of minutes, `course` is the course name. If you study several times in a day, create several notes — the dashboard adds them up.\n\n## Don't rename these\n\n`type`, `status`, `progress`, `due`, `course`, `date`, `minutes` — the dashboard reads exactly these names. Rename a property and the matching widget goes blank. If you rename a **folder**, update the source in Edit widget, or ask an agent to rebuild it.\n\n## When a widget is empty\n\nA widget that has a source but is empty means no note matches yet. Open the dashboard check note (headed\n`Dashboard check`) in the dashboard folder — the plugin records there which widgets are empty and which properties were not found in any record.\n"
   }
  }
 },
 {
  "manifest": {
   "id": "life-os",
   "name": "Life OS cá nhân",
   "desc": "Mục tiêu đang chạy, bánh xe cuộc đời, thói quen và nhật ký ngày — trên một màn.",
   "icon": "target",
   "tier": "free",
   "folders": {
    "goals": {
     "label": "Mục tiêu",
     "default": "Life OS/Mục tiêu"
    },
    "wheel": {
     "label": "Bánh xe cuộc đời",
     "default": "Life OS/Bánh xe"
    },
    "diary": {
     "label": "Nhật ký ngày",
     "default": "Life OS/Nhật ký"
    }
   },
   "sources": [
    {
     "key": "goals",
     "label": "Mục tiêu đang chạy",
     "folder": "goals",
     "property": "status",
     "equals": "active",
     "sample": "data/goals/muc-tieu-mau.md"
    },
    {
     "key": "wheel",
     "label": "Các chiều bánh xe",
     "folder": "wheel",
     "property": "type",
     "equals": "wheel-dimension",
     "sample": "data/wheel/chieu-mau.md",
     "seed": [
      "data/wheel/01-suc-khoe.md",
      "data/wheel/02-tai-chinh.md",
      "data/wheel/03-su-nghiep.md",
      "data/wheel/04-hoc-tap.md",
      "data/wheel/05-gia-dinh.md",
      "data/wheel/06-ban-be.md",
      "data/wheel/07-tinh-than.md",
      "data/wheel/08-giai-tri.md"
     ]
    },
    {
     "key": "diary",
     "label": "Nhật ký ngày",
     "folder": "diary",
     "property": "type",
     "equals": "daily",
     "sample": "data/diary/nhat-ky-mau.md"
    }
   ]
  },
  "files": {
   "dashboard.md": "---\npie-dashboard: parsed\n---\n\n%% Dashboard do plugin Pie Dashboard quản lý — sửa trong Obsidian, đừng sửa tay khối JSON. %%\n\n```json\n{\n \"version\": 16,\n \"dashboard\": {\n  \"id\": \"\",\n  \"name\": \"Life OS\",\n  \"locked\": false,\n  \"role\": \"editor\",\n  \"theme\": {\n   \"id\": \"cozy\",\n   \"label\": \"Cozy\",\n   \"mode\": \"auto\",\n   \"accent\": \"#d08a5b\",\n   \"surface\": \"\",\n   \"radius\": \"soft\",\n   \"density\": \"compact\",\n   \"font\": \"system\",\n   \"cardStyle\": \"solid\"\n  },\n  \"widgets\": [\n   {\n    \"id\": \"w_lifeos_rail_clock\",\n    \"type\": \"clock\",\n    \"x\": 0,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 4,\n    \"config\": {\n     \"rail\": true,\n     \"compact\": true,\n     \"analog\": true,\n     \"progressRows\": \"year,month,week\",\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_rail_links\",\n    \"type\": \"link-list\",\n    \"x\": 0,\n    \"y\": 4,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"rail\": true,\n     \"compact\": true,\n     \"title\": \"Life OS\",\n     \"icon\": \"target\",\n     \"items\": [\n      {\n       \"label\": \"Hướng dẫn cập nhật\",\n       \"icon\": \"book-open\",\n       \"note\": \"{{guide}}\"\n      }\n     ],\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_02\",\n    \"type\": \"goal-tracker\",\n    \"x\": 2,\n    \"y\": 0,\n    \"w\": 4,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Tiến độ mục tiêu\",\n     \"collectionId\": \"c_lifeos_goals\",\n     \"viewId\": \"v_lifeos_goal_deadline\",\n     \"valueProp\": \"progress\",\n     \"quiet\": true,\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_03\",\n    \"type\": \"collection\",\n    \"x\": 6,\n    \"y\": 0,\n    \"w\": 6,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Mục tiêu đang chạy\",\n     \"icon\": \"target\",\n     \"collectionId\": \"c_lifeos_goals\",\n     \"viewId\": \"v_lifeos_goal_deadline\",\n     \"view\": \"table\",\n     \"visibleProps\": \"progress,deadline,dimension\",\n     \"statusProp\": \"status\",\n     \"quiet\": true,\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_05\",\n    \"type\": \"radar\",\n    \"x\": 2,\n    \"y\": 4,\n    \"w\": 5,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Bánh xe — hiện tại\",\n     \"collectionId\": \"c_lifeos_wheel\",\n     \"viewId\": \"v_lifeos_wheel_order\",\n     \"valueProp\": \"score\",\n     \"max\": 10,\n     \"quiet\": true,\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_06\",\n    \"type\": \"radar\",\n    \"x\": 7,\n    \"y\": 4,\n    \"w\": 5,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Bánh xe — lý tưởng\",\n     \"collectionId\": \"c_lifeos_wheel\",\n     \"viewId\": \"v_lifeos_wheel_order\",\n     \"valueProp\": \"ideal\",\n     \"max\": 10,\n     \"quiet\": true,\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_08\",\n    \"type\": \"life-habit-grid\",\n    \"x\": 2,\n    \"y\": 9,\n    \"w\": 7,\n    \"h\": 4,\n    \"config\": {\n     \"dateProp\": \"date\",\n     \"habits\": \"exercise:Thể dục, reading:Đọc sách, meditation:Thiền\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_lifeos_src1\"\n    }\n   },\n   {\n    \"id\": \"w_lifeos_09\",\n    \"type\": \"life-streak\",\n    \"x\": 9,\n    \"y\": 9,\n    \"w\": 3,\n    \"h\": 4,\n    \"config\": {\n     \"dateProp\": \"date\",\n     \"valueProp\": \"exercise\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_lifeos_src1\"\n    }\n   },\n   {\n    \"id\": \"w_lifeos_10\",\n    \"type\": \"collection\",\n    \"x\": 2,\n    \"y\": 13,\n    \"w\": 10,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Nhật ký gần đây\",\n     \"icon\": \"book-marked\",\n     \"collectionId\": \"c_lifeos_diary\",\n     \"view\": \"list\",\n     \"visibleProps\": \"date,mood\",\n     \"quiet\": true,\n     \"hug\": false\n    }\n   }\n  ]\n },\n \"collections\": [\n  {\n   \"id\": \"c_lifeos_goals\",\n   \"name\": \"Mục tiêu đang chạy\",\n   \"entityType\": \"Goal\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"status\",\n    \"equals\": \"active\",\n    \"folder\": \"{{folder:goals}}\"\n   }\n  },\n  {\n   \"id\": \"c_lifeos_wheel\",\n   \"name\": \"Bánh xe — các chiều\",\n   \"entityType\": \"WheelDimension\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"wheel-dimension\",\n    \"folder\": \"{{folder:wheel}}\"\n   }\n  },\n  {\n   \"id\": \"c_lifeos_diary\",\n   \"name\": \"Nhật ký ngày\",\n   \"entityType\": \"DailyNote\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"daily\",\n    \"folder\": \"{{folder:diary}}\"\n   }\n  },\n  {\n   \"id\": \"c_lifeos_src1\",\n   \"name\": \"Thư mục: {{folder:diary}}\",\n   \"entityType\": \"folder\",\n   \"source\": {\n    \"kind\": \"folder\",\n    \"path\": \"{{folder:diary}}\"\n   }\n  }\n ],\n \"views\": [\n  {\n   \"id\": \"v_lifeos_goal_deadline\",\n   \"collectionId\": \"c_lifeos_goals\",\n   \"name\": \"Theo deadline\",\n   \"query\": {\n    \"sort\": [\n     {\n      \"property\": \"deadline\",\n      \"direction\": \"asc\"\n     }\n    ]\n   },\n   \"config\": {\n    \"view\": \"table\"\n   }\n  },\n  {\n   \"id\": \"v_lifeos_wheel_order\",\n   \"collectionId\": \"c_lifeos_wheel\",\n   \"name\": \"Theo thứ tự trục\",\n   \"query\": {\n    \"sort\": [\n     {\n      \"property\": \"order\",\n      \"direction\": \"asc\"\n     }\n    ]\n   },\n   \"config\": {\n    \"view\": \"list\"\n   }\n  }\n ]\n}\n```\n",
   "huong-dan.md": "---\ntype: guide\n---\n\n# Hướng dẫn cập nhật — Life OS\n\nNote này nói **mỗi widget trên dashboard lấy dữ liệu từ đâu** và **anh cập nhật bằng cách nào**.\nDashboard chỉ ĐỌC: mọi con số đều đến từ note trong ba thư mục dưới đây.\n\n## Dữ liệu nằm ở đâu\n\n| Thư mục | Chứa gì | Dấu nhận biết |\n|---|---|---|\n| `{{folder:goals}}` | Mỗi mục tiêu một note | `status: active` |\n| `{{folder:wheel}}` | Mỗi chiều bánh xe một note | `type: wheel-dimension` |\n| `{{folder:diary}}` | Mỗi ngày một note | `type: daily` |\n\n## Widget nào đọc gì\n\n| Widget | Nguồn | Property nó đọc |\n|---|---|---|\n| Tiến độ mục tiêu | `{{folder:goals}}` | `progress` (0–100), sắp theo `deadline` |\n| Mục tiêu đang chạy | `{{folder:goals}}` | `progress`, `deadline`, `dimension`, `status` |\n| Bánh xe — hiện tại | `{{folder:wheel}}` | `score` (0–10), sắp theo `order` |\n| Bánh xe — lý tưởng | `{{folder:wheel}}` | `ideal` (0–10) |\n| Bảng thói quen | `{{folder:diary}}` | `exercise`, `reading`, `meditation` (true/false mỗi ngày) |\n| Chuỗi ngày duy trì | `{{folder:diary}}` | `exercise` |\n| Nhật ký gần đây | `{{folder:diary}}` | `date`, `mood` |\n\n## Cập nhật bằng cách nào\n\n**Thêm mục tiêu mới.** Bấm **Thêm bản ghi** ở card \"Mục tiêu đang chạy\" — plugin tạo note đúng thư\nmục với đúng property, anh chỉ điền. Hoặc nói với agent. Hoặc tự tạo note trong `{{folder:goals}}`.\n\n**Ghi tiến độ.** Sửa `progress` trong note mục tiêu. Mục tiêu xong hoặc bỏ thì đổi `status` sang\n`done` / `dropped` — nó rời dashboard ngay, không cần xoá note.\n\n**Chấm bánh xe.** Mỗi tháng một lần, mở từng note trong `{{folder:wheel}}` và điền `score` 0–10.\n`ideal` là mức anh muốn, thường chỉ đặt một lần rồi để yên. Tám chiều đi kèm Gói chỉ là điểm khởi\nđầu: anh đổi tên, thêm hoặc bớt chiều đều được, miễn giữ `type: wheel-dimension` và `order`.\n\n**Nhật ký ngày.** Mỗi ngày một note trong `{{folder:diary}}`, có `date: YYYY-MM-DD`. Đánh dấu thói\nquen bằng `exercise: true` (tương tự `reading`, `meditation`). Đổi bộ thói quen thì sửa property\ntrong note **và** sửa ô \"Thói quen\" của widget Bảng thói quen cho khớp.\n\n## Đừng đổi những tên này\n\n`progress`, `status`, `deadline`, `score`, `ideal`, `order`, `date`, `type` — dashboard đọc đúng các\ntên đó. Đổi tên property là widget tương ứng trống trơn. Đổi tên **thư mục** thì sửa lại nguồn trong\nSửa widget, hoặc nhờ agent dựng lại.\n\n## Khi widget trống\n\nWidget đã gắn nguồn mà trống nghĩa là chưa có note nào khớp. Mở note `Kiểm dashboard` trong thư mục\ndashboard — plugin tự ghi ở đó widget nào trống và property nào không tìm thấy trong bản ghi nào.\n",
   "data/wheel/01-suc-khoe.md": "---\ntitle: Sức khoẻ\ntype: wheel-dimension\norder: 1\nscore: \"\"\nideal: \"\"\n---\n\n# Sức khoẻ\n\n## Vì sao điểm này\n",
   "data/wheel/02-tai-chinh.md": "---\ntitle: Tài chính\ntype: wheel-dimension\norder: 2\nscore: \"\"\nideal: \"\"\n---\n\n# Tài chính\n\n## Vì sao điểm này\n",
   "data/wheel/03-su-nghiep.md": "---\ntitle: Sự nghiệp\ntype: wheel-dimension\norder: 3\nscore: \"\"\nideal: \"\"\n---\n\n# Sự nghiệp\n\n## Vì sao điểm này\n",
   "data/wheel/04-hoc-tap.md": "---\ntitle: Học tập\ntype: wheel-dimension\norder: 4\nscore: \"\"\nideal: \"\"\n---\n\n# Học tập\n\n## Vì sao điểm này\n",
   "data/wheel/05-gia-dinh.md": "---\ntitle: Gia đình\ntype: wheel-dimension\norder: 5\nscore: \"\"\nideal: \"\"\n---\n\n# Gia đình\n\n## Vì sao điểm này\n",
   "data/wheel/06-ban-be.md": "---\ntitle: Bạn bè\ntype: wheel-dimension\norder: 6\nscore: \"\"\nideal: \"\"\n---\n\n# Bạn bè\n\n## Vì sao điểm này\n",
   "data/wheel/07-tinh-than.md": "---\ntitle: Tinh thần\ntype: wheel-dimension\norder: 7\nscore: \"\"\nideal: \"\"\n---\n\n# Tinh thần\n\n## Vì sao điểm này\n",
   "data/wheel/08-giai-tri.md": "---\ntitle: Giải trí\ntype: wheel-dimension\norder: 8\nscore: \"\"\nideal: \"\"\n---\n\n# Giải trí\n\n## Vì sao điểm này\n"
  },
  "en": {
   "manifest": {
    "id": "life-os",
    "name": "Personal Life OS",
    "desc": "Active goals, wheel of life, habits and daily journal — on one screen.",
    "icon": "target",
    "tier": "free",
    "folders": {
     "goals": {
      "label": "Goals",
      "default": "Life OS/Goals"
     },
     "wheel": {
      "label": "Wheel of life",
      "default": "Life OS/Wheel"
     },
     "diary": {
      "label": "Daily journal",
      "default": "Life OS/Journal"
     }
    },
    "sources": [
     {
      "key": "goals",
      "label": "Active goals",
      "folder": "goals",
      "property": "status",
      "equals": "active",
      "sample": "data/goals/muc-tieu-mau.md"
     },
     {
      "key": "wheel",
      "label": "Wheel dimensions",
      "folder": "wheel",
      "property": "type",
      "equals": "wheel-dimension",
      "sample": "data/wheel/chieu-mau.md",
      "seed": [
       "data/wheel/01-suc-khoe.md",
       "data/wheel/02-tai-chinh.md",
       "data/wheel/03-su-nghiep.md",
       "data/wheel/04-hoc-tap.md",
       "data/wheel/05-gia-dinh.md",
       "data/wheel/06-ban-be.md",
       "data/wheel/07-tinh-than.md",
       "data/wheel/08-giai-tri.md"
      ]
     },
     {
      "key": "diary",
      "label": "Daily journal",
      "folder": "diary",
      "property": "type",
      "equals": "daily",
      "sample": "data/diary/nhat-ky-mau.md"
     }
    ]
   },
   "files": {
    "dashboard.md": "---\npie-dashboard: parsed\n---\n\n%% Dashboard managed by the Pie Dashboard plugin — edit it in Obsidian, don't hand-edit the JSON block. %%\n\n```json\n{\n \"version\": 16,\n \"dashboard\": {\n  \"id\": \"\",\n  \"name\": \"Life OS\",\n  \"locked\": false,\n  \"role\": \"editor\",\n  \"theme\": {\n   \"id\": \"cozy\",\n   \"label\": \"Cozy\",\n   \"mode\": \"auto\",\n   \"accent\": \"#d08a5b\",\n   \"surface\": \"\",\n   \"radius\": \"soft\",\n   \"density\": \"compact\",\n   \"font\": \"system\",\n   \"cardStyle\": \"solid\"\n  },\n  \"widgets\": [\n   {\n    \"id\": \"w_lifeos_rail_clock\",\n    \"type\": \"clock\",\n    \"x\": 0,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 4,\n    \"config\": {\n     \"rail\": true,\n     \"compact\": true,\n     \"analog\": true,\n     \"progressRows\": \"year,month,week\",\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_rail_links\",\n    \"type\": \"link-list\",\n    \"x\": 0,\n    \"y\": 4,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"rail\": true,\n     \"compact\": true,\n     \"title\": \"Life OS\",\n     \"icon\": \"target\",\n     \"items\": [\n      {\n       \"label\": \"Update guide\",\n       \"icon\": \"book-open\",\n       \"note\": \"{{guide}}\"\n      }\n     ],\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_02\",\n    \"type\": \"goal-tracker\",\n    \"x\": 2,\n    \"y\": 0,\n    \"w\": 4,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Goal progress\",\n     \"collectionId\": \"c_lifeos_goals\",\n     \"viewId\": \"v_lifeos_goal_deadline\",\n     \"valueProp\": \"progress\",\n     \"quiet\": true,\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_03\",\n    \"type\": \"collection\",\n    \"x\": 6,\n    \"y\": 0,\n    \"w\": 6,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Active goals\",\n     \"icon\": \"target\",\n     \"collectionId\": \"c_lifeos_goals\",\n     \"viewId\": \"v_lifeos_goal_deadline\",\n     \"view\": \"table\",\n     \"visibleProps\": \"progress,deadline,dimension\",\n     \"statusProp\": \"status\",\n     \"quiet\": true,\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_05\",\n    \"type\": \"radar\",\n    \"x\": 2,\n    \"y\": 4,\n    \"w\": 5,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Wheel — current\",\n     \"collectionId\": \"c_lifeos_wheel\",\n     \"viewId\": \"v_lifeos_wheel_order\",\n     \"valueProp\": \"score\",\n     \"max\": 10,\n     \"quiet\": true,\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_06\",\n    \"type\": \"radar\",\n    \"x\": 7,\n    \"y\": 4,\n    \"w\": 5,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Wheel — ideal\",\n     \"collectionId\": \"c_lifeos_wheel\",\n     \"viewId\": \"v_lifeos_wheel_order\",\n     \"valueProp\": \"ideal\",\n     \"max\": 10,\n     \"quiet\": true,\n     \"hug\": false\n    }\n   },\n   {\n    \"id\": \"w_lifeos_08\",\n    \"type\": \"life-habit-grid\",\n    \"x\": 2,\n    \"y\": 9,\n    \"w\": 7,\n    \"h\": 4,\n    \"config\": {\n     \"dateProp\": \"date\",\n     \"habits\": \"exercise:Exercise, reading:Reading, meditation:Meditation\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_lifeos_src1\"\n    }\n   },\n   {\n    \"id\": \"w_lifeos_09\",\n    \"type\": \"life-streak\",\n    \"x\": 9,\n    \"y\": 9,\n    \"w\": 3,\n    \"h\": 4,\n    \"config\": {\n     \"dateProp\": \"date\",\n     \"valueProp\": \"exercise\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_lifeos_src1\"\n    }\n   },\n   {\n    \"id\": \"w_lifeos_10\",\n    \"type\": \"collection\",\n    \"x\": 2,\n    \"y\": 13,\n    \"w\": 10,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Recent journal entries\",\n     \"icon\": \"book-marked\",\n     \"collectionId\": \"c_lifeos_diary\",\n     \"view\": \"list\",\n     \"visibleProps\": \"date,mood\",\n     \"quiet\": true,\n     \"hug\": false\n    }\n   }\n  ]\n },\n \"collections\": [\n  {\n   \"id\": \"c_lifeos_goals\",\n   \"name\": \"Active goals\",\n   \"entityType\": \"Goal\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"status\",\n    \"equals\": \"active\",\n    \"folder\": \"{{folder:goals}}\"\n   }\n  },\n  {\n   \"id\": \"c_lifeos_wheel\",\n   \"name\": \"Wheel — dimensions\",\n   \"entityType\": \"WheelDimension\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"wheel-dimension\",\n    \"folder\": \"{{folder:wheel}}\"\n   }\n  },\n  {\n   \"id\": \"c_lifeos_diary\",\n   \"name\": \"Daily journal\",\n   \"entityType\": \"DailyNote\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"daily\",\n    \"folder\": \"{{folder:diary}}\"\n   }\n  },\n  {\n   \"id\": \"c_lifeos_src1\",\n   \"name\": \"Folder: {{folder:diary}}\",\n   \"entityType\": \"folder\",\n   \"source\": {\n    \"kind\": \"folder\",\n    \"path\": \"{{folder:diary}}\"\n   }\n  }\n ],\n \"views\": [\n  {\n   \"id\": \"v_lifeos_goal_deadline\",\n   \"collectionId\": \"c_lifeos_goals\",\n   \"name\": \"By deadline\",\n   \"query\": {\n    \"sort\": [\n     {\n      \"property\": \"deadline\",\n      \"direction\": \"asc\"\n     }\n    ]\n   },\n   \"config\": {\n    \"view\": \"table\"\n   }\n  },\n  {\n   \"id\": \"v_lifeos_wheel_order\",\n   \"collectionId\": \"c_lifeos_wheel\",\n   \"name\": \"By axis order\",\n   \"query\": {\n    \"sort\": [\n     {\n      \"property\": \"order\",\n      \"direction\": \"asc\"\n     }\n    ]\n   },\n   \"config\": {\n    \"view\": \"list\"\n   }\n  }\n ]\n}\n```\n",
    "huong-dan.md": "---\ntype: guide\n---\n\n# Update guide — Life OS\n\nThis note explains **where each widget on the dashboard gets its data** and **how you update it**.\nThe dashboard only READS: every number comes from notes in the three folders below.\n\n## Where the data lives\n\n| Folder | What it holds | How it's recognized |\n|---|---|---|\n| `{{folder:goals}}` | One note per goal | `status: active` |\n| `{{folder:wheel}}` | One note per wheel dimension | `type: wheel-dimension` |\n| `{{folder:diary}}` | One note per day | `type: daily` |\n\n## Which widget reads what\n\n| Widget | Source | Properties it reads |\n|---|---|---|\n| Goal progress | `{{folder:goals}}` | `progress` (0–100), sorted by `deadline` |\n| Active goals | `{{folder:goals}}` | `progress`, `deadline`, `dimension`, `status` |\n| Wheel — current | `{{folder:wheel}}` | `score` (0–10), sorted by `order` |\n| Wheel — ideal | `{{folder:wheel}}` | `ideal` (0–10) |\n| Habit tracker | `{{folder:diary}}` | `exercise`, `reading`, `meditation` (true/false each day) |\n| Habit streak | `{{folder:diary}}` | `exercise` |\n| Recent journal entries | `{{folder:diary}}` | `date`, `mood` |\n\n## How to update\n\n**Add a new goal.** Click **Add record** on the \"Active goals\" card — the plugin creates a note in the\nright folder with the right properties, and you just fill it in. Or tell your agent. Or create a note in\n`{{folder:goals}}` yourself.\n\n**Log progress.** Edit `progress` in the goal note. When a goal is finished or dropped, change `status` to\n`done` / `dropped` — it leaves the dashboard right away, no need to delete the note.\n\n**Score the wheel.** Once a month, open each note in `{{folder:wheel}}` and fill in `score` from 0 to 10.\n`ideal` is the level you want, usually set once and left alone. The eight dimensions that come with the\nPack are only a starting point: rename, add or remove dimensions as you like, as long as you keep\n`type: wheel-dimension` and `order`.\n\n**Daily journal.** One note per day in `{{folder:diary}}`, with `date: YYYY-MM-DD`. Mark a habit with\n`exercise: true` (same for `reading`, `meditation`). To change your set of habits, edit the properties\nin the notes **and** update the habits field of the Habit tracker widget to match.\n\n## Don't rename these\n\n`progress`, `status`, `deadline`, `score`, `ideal`, `order`, `date`, `type` — the dashboard reads exactly\nthese names. Rename a property and the matching widget goes blank. If you rename a **folder**, update the\nsource in Edit widget, or ask your agent to rebuild it.\n\n## When a widget is empty\n\nA widget that has a source but shows nothing means no note matches yet. Open the dashboard check note in\nthe dashboard folder — the plugin records there which widgets are empty and which properties weren't found\nin any record.\n",
    "data/wheel/01-suc-khoe.md": "---\ntitle: Health\ntype: wheel-dimension\norder: 1\nscore: \"\"\nideal: \"\"\n---\n\n# Health\n\n## Why this score\n",
    "data/wheel/02-tai-chinh.md": "---\ntitle: Finances\ntype: wheel-dimension\norder: 2\nscore: \"\"\nideal: \"\"\n---\n\n# Finances\n\n## Why this score\n",
    "data/wheel/03-su-nghiep.md": "---\ntitle: Career\ntype: wheel-dimension\norder: 3\nscore: \"\"\nideal: \"\"\n---\n\n# Career\n\n## Why this score\n",
    "data/wheel/04-hoc-tap.md": "---\ntitle: Learning\ntype: wheel-dimension\norder: 4\nscore: \"\"\nideal: \"\"\n---\n\n# Learning\n\n## Why this score\n",
    "data/wheel/05-gia-dinh.md": "---\ntitle: Family\ntype: wheel-dimension\norder: 5\nscore: \"\"\nideal: \"\"\n---\n\n# Family\n\n## Why this score\n",
    "data/wheel/06-ban-be.md": "---\ntitle: Friends\ntype: wheel-dimension\norder: 6\nscore: \"\"\nideal: \"\"\n---\n\n# Friends\n\n## Why this score\n",
    "data/wheel/07-tinh-than.md": "---\ntitle: Mind & spirit\ntype: wheel-dimension\norder: 7\nscore: \"\"\nideal: \"\"\n---\n\n# Mind & spirit\n\n## Why this score\n",
    "data/wheel/08-giai-tri.md": "---\ntitle: Fun & recreation\ntype: wheel-dimension\norder: 8\nscore: \"\"\nideal: \"\"\n---\n\n# Fun & recreation\n\n## Why this score\n"
   }
  }
 },
 {
  "manifest": {
   "id": "tasknotes",
   "name": "TaskNotes",
   "desc": "Dashboard cho việc của plugin TaskNotes: quá hạn, hôm nay, theo trạng thái, ưu tiên, lịch hạn.",
   "icon": "check-square",
   "tier": "free",
   "folders": {
    "tasks": {
     "label": "Thư mục việc của TaskNotes",
     "default": "TaskNotes/Tasks"
    }
   },
   "sources": [
    {
     "key": "tasks",
     "label": "Việc (mỗi việc một note)",
     "folder": "tasks",
     "sample": "data/tasks/viec-mau.md"
    }
   ]
  },
  "files": {
   "dashboard.md": "---\npie-dashboard: parsed\n---\n\n%% Dashboard do plugin Pie Dashboard quản lý — sửa trong Obsidian, đừng sửa tay khối JSON. %%\n\n```json\n{\n \"version\": 16,\n \"dashboard\": {\n  \"id\": \"\",\n  \"name\": \"TaskNotes\",\n  \"locked\": false,\n  \"role\": \"editor\",\n  \"theme\": {\n   \"id\": \"obsidian\",\n   \"label\": \"Obsidian\",\n   \"mode\": \"auto\",\n   \"accent\": \"\",\n   \"surface\": \"\",\n   \"radius\": \"soft\",\n   \"density\": \"compact\",\n   \"font\": \"system\",\n   \"cardStyle\": \"solid\"\n  },\n  \"widgets\": [\n   {\n    \"id\": \"w_tn_01\",\n    \"type\": \"clock\",\n    \"x\": 0,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 4,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"analog\": true,\n     \"progressRows\": \"year,month,week\"\n    }\n   },\n   {\n    \"id\": \"w_tn_02\",\n    \"type\": \"link-list\",\n    \"x\": 0,\n    \"y\": 4,\n    \"w\": 2,\n    \"h\": 3,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"title\": \"TaskNotes\",\n     \"icon\": \"check-square\",\n     \"items\": [\n      {\n       \"label\": \"Hướng dẫn cập nhật\",\n       \"icon\": \"book-open\",\n       \"note\": \"{{guide}}\"\n      }\n     ]\n    }\n   },\n   {\n    \"id\": \"w_tn_03\",\n    \"type\": \"kpi\",\n    \"x\": 2,\n    \"y\": 0,\n    \"w\": 3,\n    \"h\": 2,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"label\": \"Đang mở\",\n     \"dataMode\": \"count\",\n     \"accent\": \"blue\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_04\",\n    \"type\": \"kpi\",\n    \"x\": 5,\n    \"y\": 0,\n    \"w\": 3,\n    \"h\": 2,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"label\": \"Quá hạn\",\n     \"dataMode\": \"count\",\n     \"accent\": \"red\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"},{\\\"property\\\":\\\"due\\\",\\\"op\\\":\\\"lt\\\",\\\"value\\\":\\\"{{today}}\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_05\",\n    \"type\": \"kpi\",\n    \"x\": 8,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"label\": \"Hạn hôm nay\",\n     \"dataMode\": \"count\",\n     \"accent\": \"amber\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"},{\\\"property\\\":\\\"due\\\",\\\"op\\\":\\\"eq\\\",\\\"value\\\":\\\"{{today}}\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_06\",\n    \"type\": \"kpi\",\n    \"x\": 10,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"label\": \"Đã xong\",\n     \"dataMode\": \"count\",\n     \"accent\": \"green\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"eq\\\",\\\"value\\\":\\\"done\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_07\",\n    \"type\": \"collection\",\n    \"x\": 2,\n    \"y\": 2,\n    \"w\": 6,\n    \"h\": 6,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"title\": \"Việc đang mở\",\n     \"icon\": \"list-checks\",\n     \"view\": \"list\",\n     \"visibleProps\": \"due,priority,status\",\n     \"propLabels\": \"due:Hạn, priority:Ưu tiên, status:Trạng thái\",\n     \"statusProp\": \"status\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_08\",\n    \"type\": \"donut\",\n    \"x\": 8,\n    \"y\": 2,\n    \"w\": 4,\n    \"h\": 3,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"title\": \"Theo trạng thái\",\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"status\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"count\"\n       }\n      ],\n      \"sort\": {\n       \"by\": \"measure\",\n       \"measureIndex\": 0,\n       \"dir\": \"desc\"\n      },\n      \"limit\": {\n       \"n\": 5,\n       \"others\": true\n      }\n     },\n     \"shape\": \"donut\",\n     \"caption\": \"tổng\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_09\",\n    \"type\": \"bar-rank\",\n    \"x\": 8,\n    \"y\": 5,\n    \"w\": 4,\n    \"h\": 3,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"title\": \"Việc mở theo ưu tiên\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"}]\",\n     \"dataSpec\": {\n      \"measures\": [\n       {\n        \"agg\": \"count\"\n       }\n      ],\n      \"dimension\": {\n       \"prop\": \"priority\"\n      },\n      \"limit\": 4\n     },\n     \"barStyle\": \"rank\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_10\",\n    \"type\": \"collection\",\n    \"x\": 0,\n    \"y\": 8,\n    \"w\": 12,\n    \"h\": 7,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"title\": \"Bảng theo trạng thái\",\n     \"icon\": \"layout-dashboard\",\n     \"view\": \"board\",\n     \"groupProp\": \"status\",\n     \"visibleProps\": \"due,priority\",\n     \"propLabels\": \"due:Hạn, priority:Ưu tiên\",\n     \"statusProp\": \"status\",\n     \"showProps\": true,\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_11\",\n    \"type\": \"collection\",\n    \"x\": 0,\n    \"y\": 15,\n    \"w\": 12,\n    \"h\": 8,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"title\": \"Lịch theo hạn\",\n     \"icon\": \"calendar-days\",\n     \"view\": \"calendar\",\n     \"dateProp\": \"due\",\n     \"statusProp\": \"status\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   }\n  ]\n },\n \"collections\": [\n  {\n   \"id\": \"c_tasknotes_src1\",\n   \"name\": \"Đang mở\",\n   \"entityType\": \"folder\",\n   \"source\": {\n    \"kind\": \"folder\",\n    \"path\": \"{{folder:tasks}}\"\n   }\n  }\n ],\n \"views\": []\n}\n```\n",
   "huong-dan.md": "# TaskNotes — hướng dẫn cập nhật\n\nDashboard này đọc việc do plugin **TaskNotes** tạo, trong thư mục `{{folder:tasks}}`. Mỗi việc là một note.\n\n## Cập nhật dữ liệu\n\n- Tạo, sửa, đánh dấu xong việc ngay trong TaskNotes như bình thường. Dashboard tự đổi theo, không cần làm gì thêm.\n- Không dùng TaskNotes cũng được: tạo note trong `{{folder:tasks}}` với frontmatter `status`, `priority`, `due` (dạng `YYYY-MM-DD`).\n\n## Widget lấy gì\n\n| Widget | Đọc |\n|---|---|\n| Đang mở, Việc đang mở, Lịch theo hạn | việc có `status` khác `done` |\n| Quá hạn | `status` khác `done` và `due` trước hôm nay |\n| Hạn hôm nay | `due` bằng hôm nay |\n| Đã xong | `status` = `done` |\n| Theo trạng thái, Bảng theo trạng thái | nhóm theo `status` |\n| Việc mở theo ưu tiên | nhóm theo `priority` |\n\n## Nếu anh đã đổi cài đặt TaskNotes\n\n- **Đổi thư mục việc:** sửa thư mục nguồn của từng widget (bút chì → Nguồn).\n- **Đổi tên property** (Settings › TaskNotes › Task Properties): sửa tên tương ứng trong bộ lọc và cột của widget.\n- **Đổi giá trị trạng thái xong** (mặc định `done`): sửa bộ lọc `status` ở các widget Đang mở, Quá hạn, Hạn hôm nay, Đã xong, Việc đang mở, Lịch theo hạn.\n- Việc lặp lại của TaskNotes ghi ngày xong vào `complete_instances`, không đổi `status`. Dashboard này đếm theo `status`, nên việc lặp luôn hiện là đang mở.\n"
  },
  "en": {
   "manifest": {
    "id": "tasknotes",
    "name": "TaskNotes",
    "desc": "Dashboard for tasks from the TaskNotes plugin: overdue, today, by status, priority, due-date calendar.",
    "icon": "check-square",
    "tier": "free",
    "folders": {
     "tasks": {
      "label": "TaskNotes task folder",
      "default": "TaskNotes/Tasks"
     }
    },
    "sources": [
     {
      "key": "tasks",
      "label": "Tasks (one note per task)",
      "folder": "tasks",
      "sample": "data/tasks/viec-mau.md"
     }
    ]
   },
   "files": {
    "dashboard.md": "---\npie-dashboard: parsed\n---\n\n%% Dashboard managed by the Pie Dashboard plugin — edit it in Obsidian; do not hand-edit the JSON block. %%\n\n```json\n{\n \"version\": 16,\n \"dashboard\": {\n  \"id\": \"\",\n  \"name\": \"TaskNotes\",\n  \"locked\": false,\n  \"role\": \"editor\",\n  \"theme\": {\n   \"id\": \"obsidian\",\n   \"label\": \"Obsidian\",\n   \"mode\": \"auto\",\n   \"accent\": \"\",\n   \"surface\": \"\",\n   \"radius\": \"soft\",\n   \"density\": \"compact\",\n   \"font\": \"system\",\n   \"cardStyle\": \"solid\"\n  },\n  \"widgets\": [\n   {\n    \"id\": \"w_tn_01\",\n    \"type\": \"clock\",\n    \"x\": 0,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 4,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"analog\": true,\n     \"progressRows\": \"year,month,week\"\n    }\n   },\n   {\n    \"id\": \"w_tn_02\",\n    \"type\": \"link-list\",\n    \"x\": 0,\n    \"y\": 4,\n    \"w\": 2,\n    \"h\": 3,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"title\": \"TaskNotes\",\n     \"icon\": \"check-square\",\n     \"items\": [\n      {\n       \"label\": \"Update guide\",\n       \"icon\": \"book-open\",\n       \"note\": \"{{guide}}\"\n      }\n     ]\n    }\n   },\n   {\n    \"id\": \"w_tn_03\",\n    \"type\": \"kpi\",\n    \"x\": 2,\n    \"y\": 0,\n    \"w\": 3,\n    \"h\": 2,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"label\": \"Open\",\n     \"dataMode\": \"count\",\n     \"accent\": \"blue\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_04\",\n    \"type\": \"kpi\",\n    \"x\": 5,\n    \"y\": 0,\n    \"w\": 3,\n    \"h\": 2,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"label\": \"Overdue\",\n     \"dataMode\": \"count\",\n     \"accent\": \"red\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"},{\\\"property\\\":\\\"due\\\",\\\"op\\\":\\\"lt\\\",\\\"value\\\":\\\"{{today}}\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_05\",\n    \"type\": \"kpi\",\n    \"x\": 8,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"label\": \"Due today\",\n     \"dataMode\": \"count\",\n     \"accent\": \"amber\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"},{\\\"property\\\":\\\"due\\\",\\\"op\\\":\\\"eq\\\",\\\"value\\\":\\\"{{today}}\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_06\",\n    \"type\": \"kpi\",\n    \"x\": 10,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"label\": \"Done\",\n     \"dataMode\": \"count\",\n     \"accent\": \"green\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"eq\\\",\\\"value\\\":\\\"done\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_07\",\n    \"type\": \"collection\",\n    \"x\": 2,\n    \"y\": 2,\n    \"w\": 6,\n    \"h\": 6,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"title\": \"Open tasks\",\n     \"icon\": \"list-checks\",\n     \"view\": \"list\",\n     \"visibleProps\": \"due,priority,status\",\n     \"propLabels\": \"due:Due, priority:Priority, status:Status\",\n     \"statusProp\": \"status\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_08\",\n    \"type\": \"donut\",\n    \"x\": 8,\n    \"y\": 2,\n    \"w\": 4,\n    \"h\": 3,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"title\": \"By status\",\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"status\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"count\"\n       }\n      ],\n      \"sort\": {\n       \"by\": \"measure\",\n       \"measureIndex\": 0,\n       \"dir\": \"desc\"\n      },\n      \"limit\": {\n       \"n\": 5,\n       \"others\": true\n      }\n     },\n     \"shape\": \"donut\",\n     \"caption\": \"total\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_09\",\n    \"type\": \"bar-rank\",\n    \"x\": 8,\n    \"y\": 5,\n    \"w\": 4,\n    \"h\": 3,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"title\": \"Open tasks by priority\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"}]\",\n     \"dataSpec\": {\n      \"measures\": [\n       {\n        \"agg\": \"count\"\n       }\n      ],\n      \"dimension\": {\n       \"prop\": \"priority\"\n      },\n      \"limit\": 4\n     },\n     \"barStyle\": \"rank\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_10\",\n    \"type\": \"collection\",\n    \"x\": 0,\n    \"y\": 8,\n    \"w\": 12,\n    \"h\": 7,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"title\": \"Board by status\",\n     \"icon\": \"layout-dashboard\",\n     \"view\": \"board\",\n     \"groupProp\": \"status\",\n     \"visibleProps\": \"due,priority\",\n     \"propLabels\": \"due:Due, priority:Priority\",\n     \"statusProp\": \"status\",\n     \"showProps\": true,\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   },\n   {\n    \"id\": \"w_tn_11\",\n    \"type\": \"collection\",\n    \"x\": 0,\n    \"y\": 15,\n    \"w\": 12,\n    \"h\": 8,\n    \"config\": {\n     \"quiet\": true,\n     \"hug\": false,\n     \"title\": \"Due-date calendar\",\n     \"icon\": \"calendar-days\",\n     \"view\": \"calendar\",\n     \"dateProp\": \"due\",\n     \"statusProp\": \"status\",\n     \"filtersJson\": \"[{\\\"property\\\":\\\"status\\\",\\\"op\\\":\\\"neq\\\",\\\"value\\\":\\\"done\\\"}]\",\n     \"collectionId\": \"c_tasknotes_src1\"\n    }\n   }\n  ]\n },\n \"collections\": [\n  {\n   \"id\": \"c_tasknotes_src1\",\n   \"name\": \"Open\",\n   \"entityType\": \"folder\",\n   \"source\": {\n    \"kind\": \"folder\",\n    \"path\": \"{{folder:tasks}}\"\n   }\n  }\n ],\n \"views\": []\n}\n```\n",
    "huong-dan.md": "# TaskNotes — update guide\n\nThis dashboard reads the tasks created by the **TaskNotes** plugin, in the folder `{{folder:tasks}}`. Each task is one note.\n\n## Updating data\n\n- Create, edit and complete tasks in TaskNotes as usual. The dashboard updates on its own; there is nothing else to do.\n- You can also skip TaskNotes: create notes in `{{folder:tasks}}` with the frontmatter `status`, `priority`, `due` (format `YYYY-MM-DD`).\n\n## What each widget reads\n\n| Widget | Reads |\n|---|---|\n| Open, Open tasks, Due-date calendar | tasks whose `status` is not `done` |\n| Overdue | `status` is not `done` and `due` is before today |\n| Due today | `due` is today |\n| Done | `status` = `done` |\n| By status, Board by status | grouped by `status` |\n| Open tasks by priority | grouped by `priority` |\n\n## If you have changed the TaskNotes settings\n\n- **Changed the task folder:** edit the source folder of each widget (pencil → Source).\n- **Renamed a property** (Settings › TaskNotes › Task Properties): update the matching name in the widget filters and columns.\n- **Changed the completed status value** (default `done`): edit the `status` filter in the Open, Overdue, Due today, Done, Open tasks and Due-date calendar widgets.\n- For recurring tasks, TaskNotes records completion dates in `complete_instances` and does not change `status`. This dashboard counts by `status`, so recurring tasks always show as open.\n"
   }
  }
 }
];
