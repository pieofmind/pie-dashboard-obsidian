// Lint with the rule set the Obsidian community review bot uses: eslint-plugin-obsidianmd recommended,
// plus the extra checks the bot reported on release 0.1.0 that `recommended` alone does not catch.
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

const STATIC_STYLE = {
  selector: "AssignmentExpression:matches([right.type='Literal'], [right.type='TemplateLiteral'][right.expressions.length=0]) > MemberExpression.left > MemberExpression.object[property.name='style']",
  message: "The review bot rejects static style assignments: use a CSS class (or setCssProps for dynamic values).",
};

export default defineConfig([
  globalIgnores(["node_modules", "main.js", "styles.css", "esbuild.config.mjs", "eslint.config.mjs", "version-bump.mjs", "scripts/", "assets/"]),
  ...obsidianmd.configs.recommended,
  { languageOptions: { parserOptions: { projectService: true } } },
  {
    files: ["src/**/*.ts"],
    rules: {
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/no-require-imports": "error",
      "no-restricted-syntax": ["error", STATIC_STYLE,
        { selector: "CallExpression[callee.property.name=/^(setProperty|removeProperty)$/][callee.object.property.name='style'][arguments.0.value=/^--/][arguments.1.type='Literal']", message: "The review bot rejects constant CSS variables set through style.setProperty: use a CSS class." },
      ],
    },
  },
  {
    files: ["src/settings-tab.ts"],
    rules: {
      "no-restricted-syntax": ["error", STATIC_STYLE,
        { selector: "CallExpression[callee.property.name=/^create(El|Div)$/][arguments.0.value=/^h[1-6]$/]", message: "The review bot rejects HTML headings in a settings tab: use new Setting(...).setHeading()." },
      ],
    },
  },
]);
