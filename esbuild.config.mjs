import esbuild from "esbuild";
import process from "process";
import { builtinModules } from "node:module";
import { readFileSync, writeFileSync } from "fs";

const prod = process.argv[2] === "production";

const banner = `/* Pie Dashboard — bundled. Nguồn: repo pieofmind/pie-dashboard. Đừng sửa file này trực tiếp. */`;

/** Ghép CSS gridstack + theme + component → styles.css cho Obsidian nạp.
 *  THỨ TỰ QUAN TRỌNG (cascade): theme.css TRƯỚC (định nghĩa token) → styles.css SAU (dùng token).
 *  S28b: tách theme.css khỏi component để đọc từng theme dễ hơn. */
function buildStyles() {
  const gs = readFileSync("node_modules/gridstack/dist/gridstack.min.css", "utf8");
  const theme = readFileSync("src/styles/theme.css", "utf8");
  const components = readFileSync("src/styles.css", "utf8");
  // Font viết tay đóng gói (OFL, assets/fonts) — nhúng base64 vì plugin không được tải mạng.
  const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
  const VIET = "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB";
  const face = (family, file, weight, range) =>
    `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(`assets/fonts/${file}`).toString("base64")}) format("woff2");unicode-range:${range}}`;
  const fonts = [
    face("Pie Dancing Script", "dancing-script-latin-600-normal.woff2", "400 700", LATIN),
    face("Pie Dancing Script", "dancing-script-vietnamese-600-normal.woff2", "400 700", VIET),
    face("Pie Pangolin", "pangolin-latin-400-normal.woff2", "400 700", LATIN),
    face("Pie Pangolin", "pangolin-vietnamese-400-normal.woff2", "400 700", VIET),
    face("Pie Inter", "inter-latin-wght-normal.woff2", "100 900", LATIN),
    face("Pie Inter", "inter-vietnamese-wght-normal.woff2", "100 900", VIET),
    face("Pie Lora", "lora-latin-wght-normal.woff2", "100 900", LATIN),
    face("Pie Lora", "lora-vietnamese-wght-normal.woff2", "100 900", VIET),
    face("Pie Playfair Display", "playfair-display-latin-wght-normal.woff2", "100 900", LATIN),
    face("Pie Playfair Display", "playfair-display-vietnamese-wght-normal.woff2", "100 900", VIET),
    face("Pie Nunito", "nunito-latin-wght-normal.woff2", "100 900", LATIN),
    face("Pie Nunito", "nunito-vietnamese-wght-normal.woff2", "100 900", VIET),
    face("Pie Montserrat", "montserrat-latin-wght-normal.woff2", "100 900", LATIN),
    face("Pie Montserrat", "montserrat-vietnamese-wght-normal.woff2", "100 900", VIET),
    face("Pie Be Vietnam Pro", "be-vietnam-pro-latin-400-normal.woff2", "400", LATIN),
    face("Pie Be Vietnam Pro", "be-vietnam-pro-vietnamese-400-normal.woff2", "400", VIET),
    face("Pie Be Vietnam Pro", "be-vietnam-pro-latin-700-normal.woff2", "700", LATIN),
    face("Pie Be Vietnam Pro", "be-vietnam-pro-vietnamese-700-normal.woff2", "700", VIET),
  ].join("\n");
  writeFileSync(
    "styles.css",
    `/* ==== fonts (OFL, assets/fonts) ==== */\n${fonts}\n\n/* ==== gridstack (vendored) ==== */\n${gs}\n\n/* ==== pie-dashboard: theme ==== */\n${theme}\n\n/* ==== pie-dashboard: components ==== */\n${components}\n`
  );
}

const stylesPlugin = {
  name: "pie-dashboard-styles",
  setup(build) {
    build.onEnd(() => buildStyles());
  },
};

const ctx = await esbuild.context({
  banner: { js: banner },
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", ...builtinModules],
  format: "cjs",
  target: "es2020",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  outfile: "main.js",
  minify: prod,
  plugins: [stylesPlugin],
});

if (prod) {
  await ctx.rebuild();
  process.exit(0);
} else {
  await ctx.watch();
}
