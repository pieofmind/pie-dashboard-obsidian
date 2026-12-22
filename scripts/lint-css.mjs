// Flags CSS patterns the Obsidian community review bot reports (its CSS linter cannot be run locally).
// Usage: node scripts/lint-css.mjs [file.css ...]   (default: the plugin CSS sources)
import { readFileSync } from "fs";

const RULES = [
  [/:has\(/, "Avoid :has() — add a class from TypeScript instead"],
  [/!important/, "Avoid !important — raise selector specificity instead (e.g. :not(#pd-boost))"],
  [/(^|[;{\s])all\s*:/, "Unexpected property all — list the properties to reset"],
  [/(^|[;{\s])(column-gap|column-count|column-width|column-rule|column-span|column-fill|columns)\s*:/, "Multicolumn property — use the gap shorthand or grid"],
  [/display\s*:\s*contents/, "Avoid display: contents — change the DOM structure"],
  [/(^|[;{\s])text-indent\s*:/, "Avoid text-indent"],
];

const files = process.argv.slice(2);
const parts = JSON.parse(readFileSync("src/styles/components.json", "utf8")).map((f) => `src/styles/${f}`);
const targets = files.length ? files : [...parts, "src/styles/theme.css"];

/** Remove comments, keeping line numbers; report an unclosed comment (a parse error for the bot). */
function stripComments(css, file) {
  const out = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  const open = out.indexOf("/*");
  if (open >= 0) throw new Error(`${file}:${out.slice(0, open).split("\n").length}: unclosed comment`);
  return out;
}

let problems = 0;
for (const file of targets) {
  const lines = stripComments(readFileSync(file, "utf8"), file).split("\n");
  lines.forEach((line, i) => {
    // Non-ASCII text outside comments and strings usually means a "*/" inside a comment closed it early (a parse error for the bot).
    if (/[^\x00-\x7F]/.test(line.replace(/"[^"]*"|'[^']*'/g, ""))) {
      console.log(`${file}:${i + 1}: Unexpected text outside a comment — did a "*/" close a comment early?`);
      problems++;
    }
    for (const [re, msg] of RULES) {
      if (re.test(line)) {
        console.log(`${file}:${i + 1}: ${msg}`);
        problems++;
      }
    }
  });
}
if (problems) {
  console.log(`\nlint-css: ${problems} problems the Obsidian review bot will report`);
  process.exit(1);
}
console.log(`lint-css: ${targets.length} files clean`);
