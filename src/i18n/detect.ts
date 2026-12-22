import * as obsidian from "obsidian";
import { setLang } from "./index";

// Chốt ngôn ngữ lúc nạp module. main.ts import file này ĐẦU TIÊN để chuỗi khai ở đầu các module khác đã đúng ngôn ngữ.
// Obsidian để "vi" → vi, còn lại → en. Stub `obsidian` không có getLanguage → giữ vi.
const get = (obsidian as Partial<typeof obsidian>).getLanguage;
if (typeof get === "function") setLang(get() === "vi" ? "vi" : "en");
