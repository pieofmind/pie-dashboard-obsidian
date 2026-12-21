import { App } from "obsidian";
import { openNote } from "../prefs";

/** Click item → mở note trong workspace. */
export function openItem(app: App, path?: string): void {
  openNote(app, path);
}
