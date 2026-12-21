// Electron renderer (Obsidian desktop) gắn require() của Node lên window; mobile không có.
interface Window {
  require?: (id: string) => unknown;
}
