import { App, Notice, TFile } from "obsidian";
import { guardUrl } from "../data/net-gate";
import type { WidgetDef } from "../registry";
import { describeWeather, loadWeather, WeatherReport } from "../data/open-meteo";
import { renderWidgetError } from "./widget-error";
import { h, icon, lifeCard, mono, pad2, str } from "./life-kit";
import { spotifyEmbedUrl } from "./spotify-embed";
import { str as toText } from "../data/json-read";
import { vt, weekdayShort, lang } from "../i18n";

/* ============================================================
   Life media pack — Trình phát nhạc, Tiếng ồn trắng, Thời tiết
   Nguồn thiết kế: docs/design-handoff/Pie Dashboard - Widget
   Gallery (Personal Life).html — wMusic/wNoise/wWeather.
   Khác prototype (đã duyệt): nhạc/tiếng ồn PHÁT THẬT file audio
   vault/URL; thời tiết lấy thật từ Open-Meteo.
   ============================================================ */

const INSET = "var(--pd-card-2)";

/** File audio trong vault (đường dẫn hoặc [[link]]) hoặc URL → src phát được. */
function resolveAudio(app: App, src: string): string {
  if (/^https?:\/\//.test(src)) return guardUrl(src);
  const clean = src.replace(/^!?\[\[|\]\]$/g, "").trim();
  const linked = app.metadataCache.getFirstLinkpathDest(clean, "");
  if (linked) return app.vault.getResourcePath(linked);
  const byPath = app.vault.getAbstractFileByPath(clean);
  return byPath instanceof TFile ? app.vault.getResourcePath(byPath) : src;
}

function parseRows(input: unknown): Array<Record<string, unknown>> {
  let raw: unknown = input;
  if (typeof input === "string") {
    try {
      raw = JSON.parse(input);
    } catch {
      raw = [];
    }
  }
  return Array.isArray(raw) ? (raw.filter((r) => r && typeof r === "object") as Array<Record<string, unknown>>) : [];
}

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  return `${Math.floor(sec / 60)}:${pad2(sec % 60)}`;
}

/** F1. Trình phát nhạc — playlist file audio vault/URL. */
export const musicPlayerWidget: WidgetDef = {
  type: "life-music",
  title: vt("Trình phát nhạc"),
  icon: "music",
  desc: vt("Phát playlist file audio trong vault hoặc URL khi làm việc"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text", placeholder: vt("Trình phát nhạc") },
    { key: "spotify", label: vt("Link Spotify (playlist / album / bài) — có link thì nhúng Spotify"), type: "text", placeholder: "https://open.spotify.com/playlist/…" },
    {
      key: "tracks",
      label: vt("Danh sách bài"),
      type: "media-items",
      itemFields: [
        { key: "label", label: vt("Tên bài"), type: "text" },
        { key: "src", label: "File audio / URL", type: "text" },
      ],
    },
    { key: "artist", label: vt("Nghệ sĩ / nguồn"), type: "text", placeholder: "Chillhop Radio" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const tracks = parseRows(c.tracks)
      .map((r) => ({ src: toText(r.src).trim(), label: toText(r.label).trim() }))
      .filter((t) => t.src);
    const embed = guardUrl(spotifyEmbedUrl(c.spotify));
    const body = lifeCard(el, { title: str(c.title, vt("Trình phát nhạc")), icon: "music", type: embed ? "Spotify" : vt("Nghe nhạc"), sub: embed ? "" : vt("Phát file nhạc trong vault, hoặc dán link Spotify"), cls: "pdw-lp-music" });
    if (embed) {
      // Trình phát chính chủ của Spotify: chưa đăng nhập Spotify trong khung thì mỗi bài nghe thử 30 giây.
      body.createEl("iframe", {
        cls: "pdw-spotify",
        attr: { src: embed, allow: "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture", loading: "lazy", title: "Spotify" },
      });
      return;
    }
    const top = h(body, "div", "display:flex;gap:14px;align-items:center;margin-bottom:16px");
    const art = h(top, "div", "width:66px;height:66px;border-radius:calc(10 * var(--pd-ru));background:linear-gradient(135deg,var(--pd-accent),var(--pd-t2));flex:0 0 auto;display:grid;place-items:center;color:rgba(255,255,255,.85)");
    icon(art, "music");
    const meta = h(top, "div", "min-width:0");
    const titleEl = h(meta, "div", "font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis");
    h(meta, "div", "font-size:11.5px;color:var(--pd-muted);margin-top:2px", str(c.artist, tracks.length ? vt("Thư viện của bạn") : "Chillhop Radio"));
    // Chưa gán bài → dòng trạng thái màu mờ (không giả "đang phát").
    const tone = tracks.length ? "var(--pd-accent)" : "var(--pd-faint)";
    const status = h(meta, "div", `display:inline-flex;align-items:center;gap:5px;font-size:10px;color:${tone};margin-top:6px`);
    h(status, "span", `width:6px;height:6px;border-radius:99px;background:${tone}`);
    const statusText = status.createSpan();

    const bar = mono(h(body, "div", "display:flex;align-items:center;gap:8px;font-size:10px;color:var(--pd-faint);margin-bottom:16px"));
    const cur = bar.createSpan({ text: "1:24" });
    const track = h(bar, "span", "flex:1;height:5px;border-radius:99px;background:var(--pd-hair);overflow:hidden;position:relative;cursor:pointer");
    const fill = h(track, "span", "position:absolute;inset:0 auto 0 0;width:38%;background:var(--pd-accent);border-radius:99px");
    const knob = h(track, "span", "position:absolute;top:50%;left:38%;width:11px;height:11px;border-radius:99px;background:var(--pd-text);transform:translate(-50%,-50%)");
    const dur = bar.createSpan({ text: "3:42" });

    const controls = h(body, "div", "display:flex;align-items:center;justify-content:center;gap:22px;color:var(--pd-text)");
    const prev = h(controls, "button", "background:none;border:none;color:var(--pd-muted);cursor:pointer;box-shadow:none");
    icon(prev, "skip-back");
    const play = h(controls, "button", "width:48px;height:48px;border-radius:99px;background:var(--pd-accent);border:none;color:#fff;cursor:pointer;display:grid;place-items:center");
    const next = h(controls, "button", "background:none;border:none;color:var(--pd-muted);cursor:pointer;box-shadow:none");
    icon(next, "skip-forward");
    prev.setAttribute("aria-label", vt("Bài trước"));
    next.setAttribute("aria-label", vt("Bài sau"));

    const setPlayIcon = (playing: boolean) => {
      play.empty();
      icon(play, playing ? "pause" : "play");
      play.setAttribute("aria-label", playing ? vt("Tạm dừng") : vt("Phát"));
    };
    setPlayIcon(false);

    if (!tracks.length) {
      // Chưa gán bài: giữ đúng mẫu prototype, nhưng dòng trạng thái nói thật (không giả "đang phát").
      titleEl.setText("Lofi Study Beats");
      statusText.setText(vt("Chưa gán file audio — thêm trong Sửa widget"));
      const hint = () => new Notice(vt("Trình phát nhạc: chưa có bài — thêm file audio trong Sửa widget."));
      play.onclick = hint;
      return;
    }

    const seek = (pct: number) => {
      fill.style.width = `${pct}%`;
      knob.style.left = `${pct}%`;
    };
    const audio = new Audio();
    let index = 0;
    const load = (i: number, autoplay: boolean) => {
      index = (i + tracks.length) % tracks.length;
      const t = tracks[index];
      titleEl.setText(t.label || t.src.split("/").pop()!.replace(/\.[^.]+$/, ""));
      audio.src = resolveAudio(ctx.app, t.src);
      seek(0);
      cur.setText("0:00");
      dur.setText("0:00");
      if (autoplay) void audio.play().catch((err) => fail(err));
    };
    const fail = (err: unknown) => {
      console.warn("[PieDashboard] music play failed", err);
      statusText.setText(vt("Không phát được file này"));
      setPlayIcon(false);
    };
    const paintStatus = () => statusText.setText(audio.paused ? vt("Tạm dừng · file trong vault") : vt("Đang phát · file trong vault"));
    audio.addEventListener("timeupdate", () => {
      const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
      seek(pct);
      cur.setText(fmtTime(audio.currentTime));
    });
    audio.addEventListener("loadedmetadata", () => dur.setText(fmtTime(audio.duration)));
    audio.addEventListener("play", () => (setPlayIcon(true), paintStatus()));
    audio.addEventListener("pause", () => (setPlayIcon(false), paintStatus()));
    audio.addEventListener("ended", () => load(index + 1, true));
    audio.addEventListener("error", () => fail(audio.error));
    play.onclick = () => (audio.paused ? void audio.play().catch(fail) : audio.pause());
    prev.onclick = () => load(index - 1, !audio.paused);
    next.onclick = () => load(index + 1, !audio.paused);
    track.onclick = (e) => {
      if (!audio.duration) return;
      const r = track.getBoundingClientRect();
      audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
    };
    load(0, false);
    paintStatus();
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  },
};

const DEFAULT_NOISES = [
  { label: vt("Mưa rơi"), icon: "droplet" },
  { label: vt("Sóng biển"), icon: "waves" },
  { label: vt("Quán cafe"), icon: "coffee" },
  { label: vt("Rừng cây"), icon: "trees" },
];

/** F2. Tiếng ồn trắng — 4 ô, mỗi ô phát lặp 1 file audio, thanh âm lượng thật. */
export const whiteNoiseWidget: WidgetDef = {
  type: "life-noise",
  title: vt("Tiếng ồn trắng"),
  icon: "wind",
  desc: vt("Âm thanh môi trường giúp tập trung (file audio vault/URL, phát lặp)"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    {
      key: "sounds",
      label: vt("Các ô âm thanh (tối đa 4)"),
      type: "media-items",
      itemFields: [
        { key: "label", label: vt("Tên"), type: "text" },
        { key: "icon", label: "Icon", type: "icon" },
        { key: "src", label: "File audio / URL", type: "text" },
      ],
    },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const configured = parseRows(c.sounds).slice(0, 4);
    const sounds = (configured.length ? configured : DEFAULT_NOISES).map((r, i) => ({
      label: toText(r.label).trim() || DEFAULT_NOISES[i]?.label || vt("Âm {v0}", { v0: i + 1 }),
      icon: toText(r.icon).trim() || DEFAULT_NOISES[i]?.icon || "volume-2",
      src: toText((r as Record<string, unknown>).src).trim(),
    }));
    const body = lifeCard(el, { title: str(c.title, vt("Tiếng ồn trắng")), icon: "wind", type: vt("Tiếng ồn trắng"), sub: vt("Âm thanh môi trường giúp tập trung"), cls: "pdw-lp-noise" });
    const grid = h(body, "div", "display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-bottom:14px");
    const audio = new Audio();
    audio.loop = true;
    audio.volume = 0.6;
    let active = -1;
    const tiles = sounds.map((s, i) => {
      const b = h(grid, "button", `display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 6px;border-radius:var(--pd-radius-sm);border:1px solid var(--pd-card-border);background:${INSET};color:var(--pd-muted);cursor:pointer;height:auto;box-shadow:none;line-height:normal`);
      icon(b, s.icon);
      h(b, "span", "font-size:11px", s.label);
      const eqwrap = h(b, "div", "visibility:hidden"); // giữ chỗ để tile không đổi cao khi bật
      const eq = h(eqwrap, "div", "display:flex;align-items:flex-end;gap:2px;height:14px;margin-top:8px");
      for (let k = 0; k < 4; k++) h(eq, "span", `width:3px;background:currentColor;border-radius:calc(2 * var(--pd-ru));height:30%;animation-delay:${k * 0.12}s`, undefined, "pdw-lp-eqbar");
      b.onclick = () => select(i);
      return { b, eqwrap };
    });
    const paint = () =>
      tiles.forEach(({ b, eqwrap }, i) => {
        const on = i === active;
        b.style.borderColor = on ? "var(--pd-accent)" : "var(--pd-hair)";
        b.style.color = on ? "var(--pd-accent)" : "var(--pd-muted)";
        b.style.background = on ? "color-mix(in srgb,var(--pd-accent) 12%,transparent)" : INSET;
        eqwrap.style.visibility = on ? "visible" : "hidden";
      });
    const select = (i: number) => {
      active = active === i ? -1 : i;
      paint();
      if (active < 0) return audio.pause();
      const src = sounds[active].src;
      if (!src) {
        audio.pause();
        new Notice(vt("Tiếng ồn trắng: ô \"{label}\" chưa gán file audio — thêm trong Sửa widget.", { label: sounds[active].label }));
        return;
      }
      audio.src = resolveAudio(ctx.app, src);
      void audio.play().catch((err) => {
        console.warn("[PieDashboard] noise play failed", err);
        new Notice(vt("Tiếng ồn trắng: không phát được \"{label}\".", { label: sounds[active].label }));
      });
    };
    // min-height = cao input range mặc định của trình duyệt (16px + margin 2px) — Obsidian ép range còn 4px.
    const vol = h(body, "div", "display:flex;align-items:center;gap:10px;color:var(--pd-muted);min-height:20px");
    icon(vol, "volume-2");
    const range = h(vol, "input", "flex:1;accent-color:var(--pd-accent)");
    range.type = "range";
    range.min = "0";
    range.max = "100";
    range.value = "60";
    range.setAttribute("aria-label", vt("Âm lượng"));
    range.oninput = () => (audio.volume = Number(range.value) / 100);
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  },
};

const VI_WEEKDAY = ["CN", "Th2", "Th3", "Th4", "Th5", "Th6", "Th7"];
/** `d` = Date#getDay(); vi giữ dạng "Th2". */
const dayName = (d: number): string => (lang() === "vi" ? VI_WEEKDAY[d] : weekdayShort((d + 6) % 7));
const SAMPLE_WEATHER: WeatherReport = {
  place: vt("Hà Nội"),
  temp: 28,
  feels: 30,
  humidity: 72,
  wind: 12,
  code: 2,
  days: [],
};

/** U4. Thời tiết — Open-Meteo theo thành phố (gửi tên thành phố tới open-meteo.com), cache 30 phút. */
export const weatherWidget: WidgetDef = {
  type: "life-weather",
  title: vt("Thời tiết"),
  icon: "cloud",
  desc: vt("Thời tiết hiện tại + 4 ngày tới (Open-Meteo — tên thành phố được gửi tới open-meteo.com)"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, { key: "city", label: vt("Thành phố"), type: "text", placeholder: vt("Hà Nội") }],
  render(el, inst) {
    const c = inst.config;
    const city = str(c.city, "");
    const body = lifeCard(el, { title: str(c.title, vt("Thời tiết")), icon: "cloud", type: vt("Thời tiết"), sub: vt("Dự báo hiện tại + 4 ngày tới"), cls: "pdw-lp-weather" });
    const paint = (w: WeatherReport, sample: boolean) => {
      body.empty();
      const now = describeWeather(w.code);
      const top = h(body, "div", "display:flex;align-items:center;gap:16px;margin-bottom:16px");
      icon(top, sample ? "cloud" : now.icon, 52, "color:var(--pd-muted)");
      const mid = h(top, "div");
      mono(h(mid, "div", "font-size:38px;font-weight:800;line-height:1", `${Math.round(w.temp)}°`));
      h(mid, "div", "font-size:12px;color:var(--pd-muted);margin-top:2px", `${now.label} · ${w.place}`);
      const side = h(top, "div", "margin-left:auto;text-align:right;font-size:11px;color:var(--pd-muted);line-height:1.7");
      const stat = (label: string, value: string) => {
        const row = h(side, "div");
        row.appendText(`${label} `);
        mono(h(row, "b", "color:var(--pd-text)", value));
      };
      stat(vt("Cảm giác"), `${Math.round(w.feels)}°`);
      stat(vt("Ẩm"), `${Math.round(w.humidity)}%`);
      stat(vt("Gió"), `${Math.round(w.wind)}km/h`);
      const row = h(body, "div", "display:flex;gap:6px;padding-top:14px;border-top:1px solid var(--pd-hair)");
      const days = sample
        ? [[dayName(4), "sun", 30], [dayName(5), "cloud", 28], [dayName(6), "cloud", 27], [dayName(0), "sun", 31]].map(([l, ic, t]) => ({ l: String(l), icon: String(ic), sunny: ic === "sun", t: Number(t) }))
        : w.days.slice(1, 5).map((d) => {
            const [y, m, dd] = d.date.split("-").map(Number);
            const desc = describeWeather(d.code);
            return { l: dayName(new Date(y, m - 1, dd).getDay()), icon: desc.icon, sunny: desc.sunny, t: d.max };
          });
      days.forEach((d) => {
        const cell = h(row, "div", "flex:1;text-align:center");
        h(cell, "div", "font-size:10px;color:var(--pd-muted);margin-bottom:6px", d.l);
        const ic = h(cell, "div", `color:${d.sunny ? "var(--pd-accent)" : "var(--pd-muted)"}`);
        icon(ic, d.icon);
        mono(h(cell, "div", "font-size:12px;margin-top:5px", `${Math.round(d.t)}°`));
      });
    };
    if (!city) {
      paint(SAMPLE_WEATHER, true);
      return;
    }
    let cancelled = false;
    h(body, "div", "font-size:12px;color:var(--pd-muted)", vt("Đang lấy thời tiết…"));
    loadWeather(city)
      .then((w) => !cancelled && paint(w, false))
      .catch((err) => {
        // Đã cấu hình thành phố mà lỗi → hiện lỗi thật, KHÔNG rơi về số mẫu (AD-3).
        if (!cancelled) renderWidgetError(body, err, "life-weather");
      });
    return () => {
      cancelled = true;
    };
  },
};

export const lifeMediaPackWidgets: WidgetDef[] = [musicPlayerWidget, whiteNoiseWidget, weatherWidget];
