import { vt } from "./i18n";
// pom-header.ts — icon và kênh cộng đồng dùng chung cho các plugin Pie Of Mind.
// Header vẽ ở src/settings/settings-brand.ts (renderBrand).
export const POM_ICONS: Record<string, string> = {
  chat: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-4-.9L3 20l1.1-4.2A8.4 8.4 0 0 1 3.5 11.5 8.5 8.5 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5z\"/></svg>",
  cap: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2 9l10-5 10 5-10 5-10-5z\"/><path d=\"M6 11.5v4.5c0 1.5 3 3 6 3s6-1.5 6-3v-4.5\"/><path d=\"M22 9v6\"/></svg>",
  globe: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M3 12h18M12 3a15.3 15.3 0 0 1 0 18M12 3a15.3 15.3 0 0 0 0 18\"/></svg>",
  play: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linejoin=\"round\"><rect x=\"2.5\" y=\"5.5\" width=\"19\" height=\"13\" rx=\"3.5\"/><path d=\"M10.3 9.1v5.8l5.2-2.9z\" fill=\"currentColor\" stroke=\"none\"/></svg>",
  music: "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9 18V5l9-2v13\"/><circle cx=\"6.5\" cy=\"18\" r=\"2.5\"/><circle cx=\"15.5\" cy=\"16\" r=\"2.5\"/></svg>",
};
export const POM_CHANNELS = [
  { label: vt("Cộng đồng Zalo"), url: "https://zalo.me/g/zgse91x6yeu9oydsvo15", icon: "chat" },
  { label: "Website", url: "https://pieofmind.work/", icon: "globe" },
  { label: "YouTube", url: "https://www.youtube.com/@pieofmind08", icon: "play" },
  { label: "TikTok", url: "https://www.tiktok.com/@pieofmind", icon: "music" },
];
