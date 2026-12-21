// File do `npm run gen:packs-bundle` sinh từ packs/. ĐỪNG sửa tay — sửa packs/ rồi sinh lại.
import type { PackBundle } from "../data/pack-install";

export const BUNDLED_PACKS: PackBundle[] = [
 {
  "manifest": {
   "id": "content-creator",
   "name": "Content creator",
   "desc": "Lịch nội dung từ ý tưởng tới lúc đăng, kênh nào đăng nhiều, bài nào được xem nhiều, người theo dõi tăng ra sao.",
   "icon": "video",
   "tier": "pro",
   "folders": {
    "posts": {
     "label": "Nội dung",
     "default": "Content/Nội dung"
    },
    "stats": {
     "label": "Số liệu kênh",
     "default": "Content/Số liệu kênh"
    }
   },
   "sources": [
    {
     "key": "posts",
     "label": "Nội dung",
     "folder": "posts",
     "property": "type",
     "equals": "content",
     "sample": "data/posts/noi-dung-mau.md"
    },
    {
     "key": "stats",
     "label": "Số liệu kênh theo ngày",
     "folder": "stats",
     "property": "type",
     "equals": "channel-stat",
     "sample": "data/stats/so-lieu-mau.md"
    }
   ]
  },
  "files": {
   "dashboard.md": "---\npie-dashboard: parsed\n---\n\n%% Dashboard do plugin Pie Dashboard quản lý — sửa trong Obsidian, đừng sửa tay khối JSON. %%\n\n```json\n{\n \"version\": 16,\n \"dashboard\": {\n  \"id\": \"\",\n  \"name\": \"Content creator\",\n  \"locked\": false,\n  \"role\": \"editor\",\n  \"theme\": {\n   \"id\": \"soft-pink\",\n   \"label\": \"Soft pink\",\n   \"mode\": \"auto\",\n   \"accent\": \"#d77c95\",\n   \"surface\": \"\",\n   \"radius\": \"soft\",\n   \"density\": \"compact\",\n   \"font\": \"system\",\n   \"cardStyle\": \"solid\"\n  },\n  \"widgets\": [\n   {\n    \"id\": \"w_contentcreator_01\",\n    \"type\": \"clock\",\n    \"x\": 0,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 4,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"analog\": true,\n     \"progressRows\": \"year,month,week\"\n    }\n   },\n   {\n    \"id\": \"w_contentcreator_02\",\n    \"type\": \"link-list\",\n    \"x\": 0,\n    \"y\": 4,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"title\": \"Content creator\",\n     \"icon\": \"video\",\n     \"items\": [\n      {\n       \"label\": \"Hướng dẫn cập nhật\",\n       \"icon\": \"book-open\",\n       \"note\": \"{{guide}}\"\n      }\n     ]\n    }\n   },\n   {\n    \"id\": \"w_contentcreator_03\",\n    \"type\": \"collection\",\n    \"x\": 2,\n    \"y\": 0,\n    \"w\": 10,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Bảng nội dung\",\n     \"icon\": \"kanban\",\n     \"view\": \"board\",\n     \"groupProp\": \"stage\",\n     \"visibleProps\": \"channel,publish_date\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_contentcreator_src1\"\n    }\n   },\n   {\n    \"id\": \"w_contentcreator_04\",\n    \"type\": \"dc-funnel\",\n    \"x\": 2,\n    \"y\": 4,\n    \"w\": 5,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Phễu nội dung\",\n     \"stages\": \"Ý tưởng, Kịch bản, Quay dựng, Đã đăng\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"stage\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"count\"\n       }\n      ]\n     },\n     \"collectionId\": \"c_contentcreator_src1\"\n    }\n   },\n   {\n    \"id\": \"w_contentcreator_05\",\n    \"type\": \"donut\",\n    \"x\": 7,\n    \"y\": 4,\n    \"w\": 5,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Bài theo kênh\",\n     \"caption\": \"bài\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"channel\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"count\"\n       }\n      ],\n      \"sort\": {\n       \"by\": \"measure\",\n       \"measureIndex\": 0,\n       \"dir\": \"desc\"\n      },\n      \"limit\": {\n       \"n\": 5,\n       \"others\": true\n      }\n     },\n     \"shape\": \"donut\",\n     \"collectionId\": \"c_contentcreator_src1\"\n    }\n   },\n   {\n    \"id\": \"w_contentcreator_06\",\n    \"type\": \"bar-rank\",\n    \"x\": 2,\n    \"y\": 9,\n    \"w\": 5,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Bài được xem nhiều\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"title\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"views\"\n       }\n      ],\n      \"sort\": {\n       \"by\": \"measure\",\n       \"measureIndex\": 0,\n       \"dir\": \"desc\"\n      },\n      \"limit\": 5\n     },\n     \"barStyle\": \"leaderboard\",\n     \"collectionId\": \"c_contentcreator_src1\"\n    }\n   },\n   {\n    \"id\": \"w_contentcreator_07\",\n    \"type\": \"line-area\",\n    \"x\": 7,\n    \"y\": 9,\n    \"w\": 5,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Người theo dõi\",\n     \"dateProp\": \"date\",\n     \"days\": 90,\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"date\",\n       \"granularity\": \"week\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"max\",\n        \"prop\": \"followers\"\n       }\n      ]\n     },\n     \"lineStyle\": \"area\",\n     \"collectionId\": \"c_contentcreator_src2\"\n    }\n   }\n  ]\n },\n \"collections\": [\n  {\n   \"id\": \"c_contentcreator_src1\",\n   \"name\": \"Bảng nội dung\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"content\",\n    \"folder\": \"{{folder:posts}}\"\n   }\n  },\n  {\n   \"id\": \"c_contentcreator_src2\",\n   \"name\": \"Người theo dõi\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"channel-stat\",\n    \"folder\": \"{{folder:stats}}\"\n   }\n  }\n ],\n \"views\": []\n}\n```\n",
   "huong-dan.md": "---\ntype: guide\n---\n\n# Hướng dẫn cập nhật — Content creator\n\nNote này nói **mỗi widget trên dashboard lấy dữ liệu từ đâu** và **anh cập nhật bằng cách nào**.\nDashboard chỉ ĐỌC: mọi con số đều đến từ note trong các thư mục dưới đây.\n\n## Dữ liệu nằm ở đâu\n\n| Thư mục | Chứa gì | Dấu nhận biết |\n|---|---|---|\n| `{{folder:posts}}` | Nội dung | `type: content` |\n| `{{folder:stats}}` | Số liệu kênh theo ngày | `type: channel-stat` |\n\n## Widget nào đọc gì\n\n| Widget | Nguồn | Property nó đọc |\n|---|---|---|\n| Bảng nội dung | `{{folder:posts}}` | cột theo `stage`; hiện `channel`, `publish_date` |\n| Phễu nội dung | `{{folder:posts}}` | `stage` theo thứ tự Ý tưởng → Kịch bản → Quay dựng → Đã đăng |\n| Cơ cấu theo kênh | `{{folder:posts}}` | đếm note theo `channel` |\n| Bài được xem nhiều | `{{folder:posts}}` | `views` |\n| Người theo dõi | `{{folder:stats}}` | `followers` theo `date` |\n\n## Cập nhật bằng cách nào\n\n**Có ý tưởng mới.** Bấm **Thêm bản ghi** ở \"Bảng nội dung\", hoặc tạo note trong `{{folder:posts}}` có `type: content`, `stage: Ý tưởng`, `channel` (vd `YouTube`, `TikTok`).\n\n**Chuyển bước.** Kéo thẻ trên bảng hoặc sửa `stage`. Bốn bước phải viết **đúng chữ** như trong phễu; muốn đổi bước thì sửa cả note lẫn ô \"Các giai đoạn\" của widget phễu.\n\n**Đăng xong.** Đặt `stage: Đã đăng`, `publish_date: YYYY-MM-DD`. Vài ngày sau ghi `views` đọc từ app của kênh.\n\n**Người theo dõi.** Mỗi tuần một note trong `{{folder:stats}}`: `date`, `channel`, `followers` (con số tổng lúc ghi). Plugin không tự kéo số từ YouTube/TikTok — anh đọc rồi ghi, hoặc nối Google Sheets nếu đã có bảng tự cập nhật.\n\n## Đừng đổi những tên này\n\n`type`, `stage`, `channel`, `publish_date`, `views`, `date`, `followers` — dashboard đọc đúng các tên đó. Đổi tên property là widget tương ứng trống trơn. Đổi tên **thư mục** thì sửa lại nguồn trong Sửa widget, hoặc nhờ agent dựng lại.\n\n## Khi widget trống\n\nWidget đã gắn nguồn mà trống nghĩa là chưa có note nào khớp. Mở note `Kiểm dashboard` trong thư mục\ndashboard — plugin tự ghi ở đó widget nào trống và property nào không tìm thấy trong bản ghi nào.\n"
  }
 },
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
  }
 },
 {
  "manifest": {
   "id": "kpi-doanh-nghiep",
   "name": "Chủ doanh nghiệp — KPI",
   "desc": "Các chỉ số chính so mục tiêu, doanh thu theo tháng, theo kênh và theo khu vực, lọc chéo cả màn.",
   "icon": "briefcase-business",
   "tier": "pro",
   "folders": {
    "kpi": {
     "label": "Chỉ số KPI",
     "default": "Doanh nghiệp/KPI"
    },
    "revenue": {
     "label": "Doanh thu",
     "default": "Doanh nghiệp/Doanh thu"
    }
   },
   "sources": [
    {
     "key": "kpi",
     "label": "Chỉ số KPI",
     "folder": "kpi",
     "property": "type",
     "equals": "kpi",
     "sample": "data/kpi/chi-so-mau.md"
    },
    {
     "key": "revenue",
     "label": "Doanh thu",
     "folder": "revenue",
     "property": "type",
     "equals": "revenue",
     "sample": "data/revenue/doanh-thu-mau.md"
    }
   ]
  },
  "files": {
   "dashboard.md": "---\npie-dashboard: parsed\n---\n\n%% Dashboard do plugin Pie Dashboard quản lý — sửa trong Obsidian, đừng sửa tay khối JSON. %%\n\n```json\n{\n \"version\": 16,\n \"dashboard\": {\n  \"id\": \"\",\n  \"name\": \"KPI doanh nghiệp\",\n  \"locked\": false,\n  \"role\": \"editor\",\n  \"theme\": {\n   \"id\": \"enterprise-clean\",\n   \"label\": \"Enterprise clean\",\n   \"mode\": \"auto\",\n   \"accent\": \"#2f6db0\",\n   \"surface\": \"\",\n   \"radius\": \"soft\",\n   \"density\": \"compact\",\n   \"font\": \"system\",\n   \"cardStyle\": \"solid\"\n  },\n  \"widgets\": [\n   {\n    \"id\": \"w_kpidoanhnghiep_01\",\n    \"type\": \"clock\",\n    \"x\": 0,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 4,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"analog\": true,\n     \"progressRows\": \"year,month,week\"\n    }\n   },\n   {\n    \"id\": \"w_kpidoanhnghiep_02\",\n    \"type\": \"link-list\",\n    \"x\": 0,\n    \"y\": 4,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"title\": \"KPI doanh nghiệp\",\n     \"icon\": \"briefcase-business\",\n     \"items\": [\n      {\n       \"label\": \"Hướng dẫn cập nhật\",\n       \"icon\": \"book-open\",\n       \"note\": \"{{guide}}\"\n      }\n     ]\n    }\n   },\n   {\n    \"id\": \"w_kpidoanhnghiep_03\",\n    \"type\": \"dc-kpi-tiles\",\n    \"x\": 2,\n    \"y\": 0,\n    \"w\": 10,\n    \"h\": 3,\n    \"config\": {\n     \"title\": \"Chỉ số so mục tiêu\",\n     \"unitProp\": \"unit\",\n     \"deltaProp\": \"delta\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"title\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"value\"\n       },\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"target\"\n       }\n      ]\n     },\n     \"collectionId\": \"c_kpidoanhnghiep_src1\"\n    }\n   },\n   {\n    \"id\": \"w_kpidoanhnghiep_04\",\n    \"type\": \"filter\",\n    \"x\": 2,\n    \"y\": 3,\n    \"w\": 3,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Lọc doanh thu\",\n     \"mode\": \"multi\",\n     \"chipProp\": \"region\",\n     \"chipLabel\": \"Khu vực\",\n     \"checkProp\": \"channel\",\n     \"checkLabel\": \"Kênh\",\n     \"rangeDateProp\": \"date\",\n     \"dateLabel\": \"Khoảng ngày\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_kpidoanhnghiep_src2\"\n    }\n   },\n   {\n    \"id\": \"w_kpidoanhnghiep_05\",\n    \"type\": \"line-area\",\n    \"x\": 5,\n    \"y\": 3,\n    \"w\": 7,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Doanh thu theo tháng\",\n     \"dateProp\": \"date\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"date\",\n       \"granularity\": \"month\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"amount\"\n       }\n      ]\n     },\n     \"lineStyle\": \"card\",\n     \"collectionId\": \"c_kpidoanhnghiep_src2\"\n    }\n   },\n   {\n    \"id\": \"w_kpidoanhnghiep_06\",\n    \"type\": \"donut\",\n    \"x\": 2,\n    \"y\": 7,\n    \"w\": 4,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Doanh thu theo kênh\",\n     \"caption\": \"doanh thu\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"channel\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"amount\"\n       }\n      ],\n      \"sort\": {\n       \"by\": \"measure\",\n       \"measureIndex\": 0,\n       \"dir\": \"desc\"\n      },\n      \"limit\": {\n       \"n\": 5,\n       \"others\": true\n      }\n     },\n     \"shape\": \"donut\",\n     \"collectionId\": \"c_kpidoanhnghiep_src2\"\n    }\n   },\n   {\n    \"id\": \"w_kpidoanhnghiep_07\",\n    \"type\": \"dc-pivot\",\n    \"x\": 6,\n    \"y\": 7,\n    \"w\": 6,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Khu vực × kênh theo tháng\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"region\"\n      },\n      \"breakdown\": {\n       \"prop\": \"channel\"\n      },\n      \"column\": {\n       \"prop\": \"month\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"amount\"\n       }\n      ]\n     },\n     \"collectionId\": \"c_kpidoanhnghiep_src2\"\n    }\n   }\n  ]\n },\n \"collections\": [\n  {\n   \"id\": \"c_kpidoanhnghiep_src1\",\n   \"name\": \"Chỉ số so mục tiêu\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"kpi\",\n    \"folder\": \"{{folder:kpi}}\"\n   }\n  },\n  {\n   \"id\": \"c_kpidoanhnghiep_src2\",\n   \"name\": \"Lọc doanh thu\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"revenue\",\n    \"folder\": \"{{folder:revenue}}\"\n   }\n  }\n ],\n \"views\": []\n}\n```\n",
   "huong-dan.md": "---\ntype: guide\n---\n\n# Hướng dẫn cập nhật — KPI doanh nghiệp\n\nNote này nói **mỗi widget trên dashboard lấy dữ liệu từ đâu** và **anh cập nhật bằng cách nào**.\nDashboard chỉ ĐỌC: mọi con số đều đến từ note trong các thư mục dưới đây.\n\n## Dữ liệu nằm ở đâu\n\n| Thư mục | Chứa gì | Dấu nhận biết |\n|---|---|---|\n| `{{folder:kpi}}` | Chỉ số KPI | `type: kpi` |\n| `{{folder:revenue}}` | Doanh thu | `type: revenue` |\n\n## Widget nào đọc gì\n\n| Widget | Nguồn | Property nó đọc |\n|---|---|---|\n| Bảng KPI | `{{folder:kpi}}` | `value`, `target`, `unit`, `delta`; nhãn là tên note |\n| Bộ lọc | `{{folder:revenue}}` | `region`, `channel`, `date` — lọc mọi widget doanh thu |\n| Xu hướng doanh thu | `{{folder:revenue}}` | `amount` cộng theo tháng của `date` |\n| Cơ cấu theo kênh | `{{folder:revenue}}` | `amount` cộng theo `channel` |\n| Ma trận khu vực × kênh | `{{folder:revenue}}` | `amount` theo `region`, `channel`, cột `month` |\n\n## Cập nhật bằng cách nào\n\n**Khai chỉ số.** Mỗi KPI một note trong `{{folder:kpi}}`, tên note là tên chỉ số (vd `Doanh thu tháng`, `Tỉ lệ chốt`). Điền `target` một lần; mỗi kỳ sửa `value` và `delta` (vd `+8%`).\n\n**Ghi doanh thu.** Mỗi dòng doanh thu (một ngày, một kênh, một khu vực) là một note trong `{{folder:revenue}}`: `date: YYYY-MM-DD`, `month: YYYY-MM`, `amount` là số, `channel`, `region`.\n\n**Dữ liệu đã nằm trong phần mềm khác** (Odoo, KiotViet, sàn TMĐT…): plugin không tự gọi các phần mềm đó. Đưa số về một kho anh nắm — Google Sheets hoặc NocoDB — rồi trong Sửa widget đổi nguồn sang kho đó, giữ đúng tên cột như trên.\n\n## Đừng đổi những tên này\n\n`type`, `value`, `target`, `unit`, `delta`, `date`, `month`, `amount`, `channel`, `region` — dashboard đọc đúng các tên đó. Đổi tên property là widget tương ứng trống trơn. Đổi tên **thư mục** thì sửa lại nguồn trong Sửa widget, hoặc nhờ agent dựng lại.\n\n## Khi widget trống\n\nWidget đã gắn nguồn mà trống nghĩa là chưa có note nào khớp. Mở note `Kiểm dashboard` trong thư mục\ndashboard — plugin tự ghi ở đó widget nào trống và property nào không tìm thấy trong bản ghi nào.\n"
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
  }
 },
 {
  "manifest": {
   "id": "sales-crm",
   "name": "Sales CRM",
   "desc": "Phễu cơ hội theo giai đoạn, ai đang giữ bao nhiêu giá trị, cơ hội sắp chốt và hoạt động bán hàng mỗi tuần.",
   "icon": "handshake",
   "tier": "pro",
   "folders": {
    "deals": {
     "label": "Cơ hội",
     "default": "Sales/Cơ hội"
    },
    "acts": {
     "label": "Hoạt động",
     "default": "Sales/Hoạt động"
    }
   },
   "sources": [
    {
     "key": "deals",
     "label": "Cơ hội bán hàng",
     "folder": "deals",
     "property": "type",
     "equals": "deal",
     "sample": "data/deals/co-hoi-mau.md"
    },
    {
     "key": "acts",
     "label": "Hoạt động bán hàng",
     "folder": "acts",
     "property": "type",
     "equals": "sales-activity",
     "sample": "data/acts/hoat-dong-mau.md"
    }
   ]
  },
  "files": {
   "dashboard.md": "---\npie-dashboard: parsed\n---\n\n%% Dashboard do plugin Pie Dashboard quản lý — sửa trong Obsidian, đừng sửa tay khối JSON. %%\n\n```json\n{\n \"version\": 16,\n \"dashboard\": {\n  \"id\": \"\",\n  \"name\": \"Sales CRM\",\n  \"locked\": false,\n  \"role\": \"editor\",\n  \"theme\": {\n   \"id\": \"enterprise-clean\",\n   \"label\": \"Enterprise clean\",\n   \"mode\": \"auto\",\n   \"accent\": \"#2f6db0\",\n   \"surface\": \"\",\n   \"radius\": \"soft\",\n   \"density\": \"compact\",\n   \"font\": \"system\",\n   \"cardStyle\": \"solid\"\n  },\n  \"widgets\": [\n   {\n    \"id\": \"w_salescrm_01\",\n    \"type\": \"clock\",\n    \"x\": 0,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 4,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"analog\": true,\n     \"progressRows\": \"year,month,week\"\n    }\n   },\n   {\n    \"id\": \"w_salescrm_02\",\n    \"type\": \"link-list\",\n    \"x\": 0,\n    \"y\": 4,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"title\": \"Sales CRM\",\n     \"icon\": \"handshake\",\n     \"items\": [\n      {\n       \"label\": \"Hướng dẫn cập nhật\",\n       \"icon\": \"book-open\",\n       \"note\": \"{{guide}}\"\n      }\n     ]\n    }\n   },\n   {\n    \"id\": \"w_salescrm_03\",\n    \"type\": \"dc-funnel\",\n    \"x\": 2,\n    \"y\": 0,\n    \"w\": 5,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Phễu cơ hội\",\n     \"stages\": \"Tiếp cận, Quan tâm, Báo giá, Đàm phán, Chốt\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"stage\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"count\"\n       }\n      ]\n     },\n     \"collectionId\": \"c_salescrm_src1\"\n    }\n   },\n   {\n    \"id\": \"w_salescrm_04\",\n    \"type\": \"bar-rank\",\n    \"x\": 7,\n    \"y\": 0,\n    \"w\": 5,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Giá trị theo người phụ trách\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"owner\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"value\"\n       }\n      ],\n      \"sort\": {\n       \"by\": \"measure\",\n       \"measureIndex\": 0,\n       \"dir\": \"desc\"\n      },\n      \"limit\": 5\n     },\n     \"barStyle\": \"leaderboard\",\n     \"collectionId\": \"c_salescrm_src1\"\n    }\n   },\n   {\n    \"id\": \"w_salescrm_05\",\n    \"type\": \"collection\",\n    \"x\": 2,\n    \"y\": 5,\n    \"w\": 10,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Cơ hội theo giai đoạn\",\n     \"icon\": \"kanban\",\n     \"view\": \"board\",\n     \"groupProp\": \"stage\",\n     \"visibleProps\": \"customer,value,owner,close_date\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_salescrm_src1\"\n    }\n   },\n   {\n    \"id\": \"w_salescrm_06\",\n    \"type\": \"collection\",\n    \"x\": 2,\n    \"y\": 10,\n    \"w\": 10,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Cơ hội sắp chốt\",\n     \"statusProp\": \"stage\",\n     \"limit\": 8,\n     \"quiet\": true,\n     \"hug\": false,\n     \"view\": \"table\",\n     \"visibleProps\": \"customer,value,owner,close_date\",\n     \"propLabels\": \"customer:Khách, value:Giá trị, owner:Phụ trách, close_date:Dự kiến chốt, title:Cơ hội\",\n     \"collectionId\": \"c_salescrm_src1\"\n    }\n   },\n   {\n    \"id\": \"w_salescrm_07\",\n    \"type\": \"line-area\",\n    \"x\": 2,\n    \"y\": 14,\n    \"w\": 6,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Hoạt động mỗi tuần\",\n     \"dateProp\": \"date\",\n     \"days\": 90,\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"date\",\n       \"granularity\": \"week\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"count\"\n       }\n      ]\n     },\n     \"lineStyle\": \"area\",\n     \"collectionId\": \"c_salescrm_src2\"\n    }\n   },\n   {\n    \"id\": \"w_salescrm_08\",\n    \"type\": \"bar-rank\",\n    \"x\": 8,\n    \"y\": 14,\n    \"w\": 4,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Theo loại\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"measures\": [\n       {\n        \"agg\": \"count\"\n       }\n      ],\n      \"dimension\": {\n       \"prop\": \"kind\"\n      },\n      \"limit\": 5\n     },\n     \"barStyle\": \"rank\",\n     \"collectionId\": \"c_salescrm_src2\"\n    }\n   }\n  ]\n },\n \"collections\": [\n  {\n   \"id\": \"c_salescrm_src1\",\n   \"name\": \"Phễu cơ hội\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"deal\",\n    \"folder\": \"{{folder:deals}}\"\n   }\n  },\n  {\n   \"id\": \"c_salescrm_src2\",\n   \"name\": \"Hoạt động mỗi tuần\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"sales-activity\",\n    \"folder\": \"{{folder:acts}}\"\n   }\n  }\n ],\n \"views\": []\n}\n```\n",
   "huong-dan.md": "---\ntype: guide\n---\n\n# Hướng dẫn cập nhật — Sales CRM\n\nNote này nói **mỗi widget trên dashboard lấy dữ liệu từ đâu** và **anh cập nhật bằng cách nào**.\nDashboard chỉ ĐỌC: mọi con số đều đến từ note trong các thư mục dưới đây.\n\n## Dữ liệu nằm ở đâu\n\n| Thư mục | Chứa gì | Dấu nhận biết |\n|---|---|---|\n| `{{folder:deals}}` | Cơ hội bán hàng | `type: deal` |\n| `{{folder:acts}}` | Hoạt động bán hàng | `type: sales-activity` |\n\n## Widget nào đọc gì\n\n| Widget | Nguồn | Property nó đọc |\n|---|---|---|\n| Phễu | `{{folder:deals}}` | `stage` theo thứ tự Tiếp cận → Quan tâm → Báo giá → Đàm phán → Chốt |\n| Xếp hạng người phụ trách | `{{folder:deals}}` | `value` cộng theo `owner` |\n| Cơ hội theo giai đoạn | `{{folder:deals}}` | cột theo `stage`; hiện `customer`, `value`, `owner`, `close_date` |\n| Bảng cơ hội | `{{folder:deals}}` | `customer`, `value`, `owner`, `close_date`, chip `stage` |\n| Hoạt động mỗi tuần | `{{folder:acts}}` | đếm note theo `date` |\n| Theo loại | `{{folder:acts}}` | đếm note theo `kind` |\n\n## Cập nhật bằng cách nào\n\n**Cơ hội mới.** Bấm **Thêm bản ghi** ở \"Cơ hội theo giai đoạn\", hoặc tạo note trong `{{folder:deals}}`: `customer`, `stage: Tiếp cận`, `value` (số tiền dự kiến), `owner`, `close_date`.\n\n**Đi tiếp giai đoạn.** Kéo thẻ trên bảng hoặc sửa `stage`. Năm giai đoạn phải viết **đúng chữ** như phễu; thua thì đặt `stage: Thua` — nó rời phễu nhưng vẫn còn để xem lại.\n\n**Ghi hoạt động.** Mỗi cuộc gọi/buổi gặp một note trong `{{folder:acts}}`: `date`, `kind` (`Gọi`, `Gặp`, `Email`…), `deal` là tên note cơ hội, `owner`.\n\n**CRM đang dùng ở chỗ khác** (Odoo, HubSpot, Pancake…): plugin không gọi thẳng CRM. Đồng bộ cơ hội về Google Sheets hoặc NocoDB rồi đổi nguồn của các widget trên sang bảng đó, giữ đúng tên cột.\n\n## Đừng đổi những tên này\n\n`type`, `stage`, `value`, `owner`, `customer`, `close_date`, `date`, `kind` — dashboard đọc đúng các tên đó. Đổi tên property là widget tương ứng trống trơn. Đổi tên **thư mục** thì sửa lại nguồn trong Sửa widget, hoặc nhờ agent dựng lại.\n\n## Khi widget trống\n\nWidget đã gắn nguồn mà trống nghĩa là chưa có note nào khớp. Mở note `Kiểm dashboard` trong thư mục\ndashboard — plugin tự ghi ở đó widget nào trống và property nào không tìm thấy trong bản ghi nào.\n"
  }
 },
 {
  "manifest": {
   "id": "tai-chinh",
   "name": "Tài chính cá nhân",
   "desc": "Thu chi theo tháng, chi theo danh mục so hạn mức, tiết kiệm và hoá đơn sắp đến hạn.",
   "icon": "wallet",
   "tier": "pro",
   "folders": {
    "tx": {
     "label": "Giao dịch",
     "default": "Tài chính/Giao dịch"
    },
    "savings": {
     "label": "Mục tiêu tiết kiệm",
     "default": "Tài chính/Tiết kiệm"
    },
    "bills": {
     "label": "Hoá đơn",
     "default": "Tài chính/Hoá đơn"
    }
   },
   "sources": [
    {
     "key": "tx",
     "label": "Giao dịch thu chi",
     "folder": "tx",
     "property": "type",
     "equals": "transaction",
     "sample": "data/tx/giao-dich-mau.md"
    },
    {
     "key": "spend",
     "label": "Chỉ các khoản chi",
     "folder": "tx",
     "property": "kind",
     "equals": "chi",
     "sample": "data/spend/giao-dich-mau.md"
    },
    {
     "key": "savings",
     "label": "Mục tiêu tiết kiệm",
     "folder": "savings",
     "property": "type",
     "equals": "saving-goal",
     "sample": "data/savings/tiet-kiem-mau.md"
    },
    {
     "key": "bills",
     "label": "Hoá đơn định kỳ",
     "folder": "bills",
     "property": "type",
     "equals": "bill",
     "sample": "data/bills/hoa-don-mau.md"
    }
   ]
  },
  "files": {
   "dashboard.md": "---\npie-dashboard: parsed\n---\n\n%% Dashboard do plugin Pie Dashboard quản lý — sửa trong Obsidian, đừng sửa tay khối JSON. %%\n\n```json\n{\n \"version\": 16,\n \"dashboard\": {\n  \"id\": \"\",\n  \"name\": \"Tài chính cá nhân\",\n  \"locked\": false,\n  \"role\": \"editor\",\n  \"theme\": {\n   \"id\": \"operations\",\n   \"label\": \"Operations\",\n   \"mode\": \"auto\",\n   \"accent\": \"#4f9f78\",\n   \"surface\": \"\",\n   \"radius\": \"soft\",\n   \"density\": \"compact\",\n   \"font\": \"system\",\n   \"cardStyle\": \"solid\"\n  },\n  \"widgets\": [\n   {\n    \"id\": \"w_taichinh_01\",\n    \"type\": \"clock\",\n    \"x\": 0,\n    \"y\": 0,\n    \"w\": 2,\n    \"h\": 4,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"analog\": true,\n     \"progressRows\": \"year,month,week\"\n    }\n   },\n   {\n    \"id\": \"w_taichinh_02\",\n    \"type\": \"link-list\",\n    \"x\": 0,\n    \"y\": 4,\n    \"w\": 2,\n    \"h\": 2,\n    \"config\": {\n     \"hug\": false,\n     \"rail\": true,\n     \"compact\": true,\n     \"title\": \"Tài chính cá nhân\",\n     \"icon\": \"wallet\",\n     \"items\": [\n      {\n       \"label\": \"Hướng dẫn cập nhật\",\n       \"icon\": \"book-open\",\n       \"note\": \"{{guide}}\"\n      }\n     ]\n    }\n   },\n   {\n    \"id\": \"w_taichinh_03\",\n    \"type\": \"life-cashflow\",\n    \"x\": 2,\n    \"y\": 0,\n    \"w\": 5,\n    \"h\": 5,\n    \"config\": {\n     \"dateProp\": \"date\",\n     \"amountProp\": \"amount\",\n     \"typeProp\": \"kind\",\n     \"incomeValues\": \"thu\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_taichinh_src1\"\n    }\n   },\n   {\n    \"id\": \"w_taichinh_04\",\n    \"type\": \"line-area\",\n    \"x\": 7,\n    \"y\": 0,\n    \"w\": 5,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Chi theo tháng\",\n     \"dateProp\": \"date\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"date\",\n       \"granularity\": \"month\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"amount\"\n       }\n      ]\n     },\n     \"lineStyle\": \"card\",\n     \"collectionId\": \"c_taichinh_src2\"\n    }\n   },\n   {\n    \"id\": \"w_taichinh_05\",\n    \"type\": \"donut\",\n    \"x\": 2,\n    \"y\": 5,\n    \"w\": 4,\n    \"h\": 4,\n    \"config\": {\n     \"title\": \"Chi theo danh mục\",\n     \"caption\": \"đã chi\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"dataSpec\": {\n      \"dimension\": {\n       \"prop\": \"category\"\n      },\n      \"measures\": [\n       {\n        \"agg\": \"sum\",\n        \"prop\": \"amount\"\n       }\n      ],\n      \"sort\": {\n       \"by\": \"measure\",\n       \"measureIndex\": 0,\n       \"dir\": \"desc\"\n      },\n      \"limit\": {\n       \"n\": 5,\n       \"others\": true\n      }\n     },\n     \"shape\": \"donut\",\n     \"collectionId\": \"c_taichinh_src2\"\n    }\n   },\n   {\n    \"id\": \"w_taichinh_06\",\n    \"type\": \"life-budget\",\n    \"x\": 6,\n    \"y\": 5,\n    \"w\": 6,\n    \"h\": 4,\n    \"config\": {\n     \"dateProp\": \"date\",\n     \"budgets\": \"\",\n     \"categoryProp\": \"category\",\n     \"amountProp\": \"amount\",\n     \"typeProp\": \"kind\",\n     \"incomeValues\": \"thu\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_taichinh_src1\"\n    }\n   },\n   {\n    \"id\": \"w_taichinh_07\",\n    \"type\": \"life-savings\",\n    \"x\": 2,\n    \"y\": 9,\n    \"w\": 5,\n    \"h\": 3,\n    \"config\": {\n     \"targetProp\": \"target\",\n     \"savedProp\": \"saved\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_taichinh_src3\"\n    }\n   },\n   {\n    \"id\": \"w_taichinh_08\",\n    \"type\": \"life-bills\",\n    \"x\": 7,\n    \"y\": 9,\n    \"w\": 5,\n    \"h\": 3,\n    \"config\": {\n     \"dueProp\": \"due\",\n     \"amountProp\": \"amount\",\n     \"paidProp\": \"paid\",\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_taichinh_src4\"\n    }\n   },\n   {\n    \"id\": \"w_taichinh_09\",\n    \"type\": \"collection\",\n    \"x\": 2,\n    \"y\": 12,\n    \"w\": 10,\n    \"h\": 5,\n    \"config\": {\n     \"title\": \"Giao dịch gần đây\",\n     \"icon\": \"wallet\",\n     \"view\": \"table\",\n     \"visibleProps\": \"date,amount,kind,category\",\n     \"propLabels\": \"date:Ngày, amount:Số tiền, kind:Loại, category:Danh mục\",\n     \"limit\": 6,\n     \"quiet\": true,\n     \"hug\": false,\n     \"collectionId\": \"c_taichinh_src1\"\n    }\n   }\n  ]\n },\n \"collections\": [\n  {\n   \"id\": \"c_taichinh_src1\",\n   \"name\": \"Thuộc tính: transaction\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"transaction\",\n    \"folder\": \"{{folder:tx}}\"\n   }\n  },\n  {\n   \"id\": \"c_taichinh_src2\",\n   \"name\": \"Chi theo tháng\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"kind\",\n    \"equals\": \"chi\",\n    \"folder\": \"{{folder:tx}}\"\n   }\n  },\n  {\n   \"id\": \"c_taichinh_src3\",\n   \"name\": \"Thuộc tính: saving-goal\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"saving-goal\",\n    \"folder\": \"{{folder:savings}}\"\n   }\n  },\n  {\n   \"id\": \"c_taichinh_src4\",\n   \"name\": \"Thuộc tính: bill\",\n   \"entityType\": \"property\",\n   \"source\": {\n    \"kind\": \"property\",\n    \"property\": \"type\",\n    \"equals\": \"bill\",\n    \"folder\": \"{{folder:bills}}\"\n   }\n  }\n ],\n \"views\": []\n}\n```\n",
   "huong-dan.md": "---\ntype: guide\n---\n\n# Hướng dẫn cập nhật — Tài chính cá nhân\n\nNote này nói **mỗi widget trên dashboard lấy dữ liệu từ đâu** và **anh cập nhật bằng cách nào**.\nDashboard chỉ ĐỌC: mọi con số đều đến từ note trong các thư mục dưới đây.\n\n## Dữ liệu nằm ở đâu\n\n| Thư mục | Chứa gì | Dấu nhận biết |\n|---|---|---|\n| `{{folder:tx}}` | Giao dịch thu chi | `type: transaction` |\n| `{{folder:tx}}` | Chỉ các khoản chi | `kind: chi` |\n| `{{folder:savings}}` | Mục tiêu tiết kiệm | `type: saving-goal` |\n| `{{folder:bills}}` | Hoá đơn định kỳ | `type: bill` |\n\n## Widget nào đọc gì\n\n| Widget | Nguồn | Property nó đọc |\n|---|---|---|\n| Dòng tiền | `{{folder:tx}}` | `amount`, `kind` (`thu` / `chi`) theo `date` |\n| Chi theo tháng | `{{folder:tx}}` | `amount` của các note `kind: chi`, cộng theo tháng của `date` |\n| Ngân sách vs chi tiêu | `{{folder:tx}}` | `amount`, `category`, `kind`; hạn mức nằm trong ô \"Hạn mức tháng\" của widget |\n| Chi theo danh mục | `{{folder:tx}}` | `amount` của các note `kind: chi`, cộng theo `category` |\n| Mục tiêu tiết kiệm | `{{folder:savings}}` | `target`, `saved` |\n| Hoá đơn sắp tới | `{{folder:bills}}` | `due`, `amount`, `paid` |\n| Giao dịch gần đây | `{{folder:tx}}` | `date`, `amount`, `kind`, `category` |\n\n## Cập nhật bằng cách nào\n\n**Ghi một khoản thu/chi.** Bấm **Thêm bản ghi** ở card \"Giao dịch gần đây\", hoặc tạo note trong `{{folder:tx}}`: `date: YYYY-MM-DD`, `amount` là số dương (đồng, không dấu chấm), `kind: thu` hoặc `kind: chi`, `category` như `Ăn uống`, `Đi lại`.\n\n**Đặt hạn mức tháng.** Sửa widget \"Ngân sách vs chi tiêu\", ô Hạn mức tháng, dạng `Ăn uống: 3000000, Đi lại: 1000000`. Tên danh mục phải trùng đúng `category` trong giao dịch.\n\n**Tiết kiệm.** Mỗi mục tiêu một note trong `{{folder:savings}}` có `target` (số tiền cần) và `saved` (đã để dành); để thêm tiền thì sửa `saved`.\n\n**Hoá đơn.** Mỗi hoá đơn một note trong `{{folder:bills}}` có `due` và `amount`. Trả xong đổi `paid: true` — nó rời danh sách.\n\n**Lấy từ app ngân hàng.** Plugin không tự kéo giao dịch. Cách nhanh nhất: xuất sao kê ra CSV rồi nhờ agent tách mỗi dòng thành một note giao dịch.\n\n## Đừng đổi những tên này\n\n`type`, `date`, `amount`, `kind`, `category`, `target`, `saved`, `due`, `paid` — dashboard đọc đúng các tên đó. Đổi tên property là widget tương ứng trống trơn. Đổi tên **thư mục** thì sửa lại nguồn trong Sửa widget, hoặc nhờ agent dựng lại.\n\n## Khi widget trống\n\nWidget đã gắn nguồn mà trống nghĩa là chưa có note nào khớp. Mở note `Kiểm dashboard` trong thư mục\ndashboard — plugin tự ghi ở đó widget nào trống và property nào không tìm thấy trong bản ghi nào.\n"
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
  }
 }
];
