# Pie Dashboard

Pie Dashboard lets you build drag-and-drop dashboards inside your Obsidian vault. You place widgets on a grid, point them at your notes or at an outside data source, and arrange them the way you want.

![Sales dashboard with KPIs, a revenue chart, a donut chart and a deals board](https://raw.githubusercontent.com/pieofmind/pie-dashboard-obsidian/main/docs/images/sales-dashboard.png)

The interface is in English and Vietnamese. It follows Obsidian's language setting: Vietnamese when Obsidian is set to Tiếng Việt, English otherwise. The three bundled dashboard packs (Study, Life OS, TaskNotes) install in the same language.

## Screenshots

The notes and numbers in these screenshots are sample data.

**Study pack**, light theme: course progress and an assignment calendar.

![Study dashboard with course progress and an assignment calendar](https://raw.githubusercontent.com/pieofmind/pie-dashboard-obsidian/main/docs/images/study-dashboard.png)

**Life OS pack**, dark theme: goals and the wheel of life.

![Life OS dashboard with goals and two radar charts](https://raw.githubusercontent.com/pieofmind/pie-dashboard-obsidian/main/docs/images/life-os-dashboard.png)

**Add a widget** from the searchable list.

![Add Widget dialog with categories and a search box](https://raw.githubusercontent.com/pieofmind/pie-dashboard-obsidian/main/docs/images/add-widget.png)

## What it does

- **Drag-and-drop grid.** Edit mode lets you add, move, resize and remove widgets. View mode locks the layout. You can keep many dashboards and switch between them.
- **133 widget types.** 64 of them can be added to a dashboard. They cover notes and text, clocks and timers, photos and covers, tasks and calendars, KPIs and charts (bar, line, pie, gauge, rings, treemap, radar and more), habit and health trackers, and a search bar.
- **Data from your vault.** Widgets read notes by folder, tag, property or task. They also read Obsidian Bases (`.base` files), and Dataview queries when the Dataview plugin is installed.
- **Data from outside services (optional).** You can connect NocoDB, Airtable, Supabase / PostgREST, Notion, Google Sheets, Google Calendar, Google Tasks, Garmin Connect, or any JSON API. See [Network use](#network-use).
- **Six collection views.** List, table, gallery, calendar, board and timeline.
- **Cross-filtering.** A filter set in one widget narrows every other widget on the same dashboard.
- **Themes and templates.** Built-in themes, card styles and density settings, plus ready-made templates such as Student Life OS, Sales CRM and Project Ops.
- **Import and export.** Export a dashboard or a template as JSON and import it into another vault.

## Getting started

1. Enable the plugin, then open it from the ribbon icon or with the command "Pie Dashboard: Open home page".
2. Install a dashboard pack, pick a template, or start from an empty dashboard.
3. Switch to Edit mode to add widgets. Each widget has its own settings panel, where you choose its data source.

For a short tour inside the app, run the command "Pie Dashboard: Quick tour". The full user guide is available in [English](docs/user-guide.md) and [Vietnamese](docs/user-guide.vi.md).

## Files it writes

- **Dashboard notes.** One Markdown note per dashboard in the dashboard folder, `Pie Dashboard/` by default. You can change the folder in the settings.
- **Data tables and records.** Tables you create inside the plugin are stored in the `Bảng dữ liệu/` subfolder of the dashboard folder. When you add a record to a note-based source, the plugin creates a note for it.
- **A check note.** When a dashboard note is edited outside the plugin (by hand or by another tool), the plugin checks it and writes the result to `Kiểm dashboard.md` in the dashboard folder.
- **Plugin folder.** Settings and connection details are kept in `data.json`. The plugin also keeps backups next to it (`data.json.bak`, and a `*.pre-v<N>.bak` copy before each data migration), a cache of remote data in `remote-cache/`, and `connection-history.json`.

The plugin does not read or write files outside your vault, with one exception: Google sign-in briefly opens a local web server on `127.0.0.1`. See below.

## Network use

Pie Dashboard works offline with vault data. It only uses the network for features you turn on:

| Feature | Service contacted | What is sent |
|---|---|---|
| Remote data sources you add | The NocoDB, Airtable, Supabase, Notion, Google or Garmin Connect account you connect, or the JSON API URL you enter | Your API token or sign-in, and the table or query you choose |
| Google sign-in | `accounts.google.com`, `oauth2.googleapis.com` | The standard OAuth sign-in. On desktop the plugin opens your browser and listens once on `127.0.0.1` for the redirect. |
| Weather widget | `open-meteo.com` | The city name you enter |
| Search bar: currency, stock and Wikipedia lookups | `open.er-api.com`, `query1.finance.yahoo.com`, `wikipedia.org` | Only the currency pair, ticker or search term you type, and only for those query types |
| Spotify widget and image widgets | `open.spotify.com`, or the image URL you enter | Loads the embed or the image |

API tokens and sign-in tokens are stored in the plugin's `data.json` in your vault. They are sent only to the service they belong to.

The plugin has no telemetry, no ads, and no account of its own. Connecting an outside source requires your own account with that service.

## Desktop and mobile

Everything except Google sign-in works on mobile. Google sign-in needs the desktop app, because it uses a local redirect server. A Google source connected on desktop keeps working on mobile.

## Install

Settings → Community plugins → Browse → search "Pie Dashboard". Or copy `main.js`, `manifest.json` and `styles.css` from a [release](../../releases) into `.obsidian/plugins/pie-dashboard/`.

## Build from source

```bash
npm ci
npm run build
```

`npm run lint` runs the same rules as the Obsidian community review.

## Credits

- [gridstack.js](https://gridstackjs.com/), MIT License, is bundled for the grid layout.
- The bundled fonts (Be Vietnam Pro, Dancing Script, Inter, Lora, Montserrat, Nunito, Pangolin, Playfair Display) are under the SIL Open Font License. Their license texts are in `assets/fonts/`.

## License

[MIT](LICENSE)
