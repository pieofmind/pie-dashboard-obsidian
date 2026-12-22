// Lint with the same rule set the Obsidian community review bot uses (eslint-plugin-obsidianmd, recommended).
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  globalIgnores(["node_modules", "main.js", "styles.css", "esbuild.config.mjs", "eslint.config.mjs", "version-bump.mjs", "assets/"]),
  ...obsidianmd.configs.recommended,
  { languageOptions: { parserOptions: { projectService: true } } },
]);
