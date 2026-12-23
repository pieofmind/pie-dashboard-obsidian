# Pie Dashboard user guide

[Tiếng Việt](user-guide.vi.md)

To see this inside the app, open the Command Palette and run **Pie Dashboard: Quick tour**.

## 1. Getting started

Open the dashboard from the ribbon icon, or run **Pie Dashboard: Open home page**. There are three ways to build your first dashboard:

| Way | Use it when | Where |
|---|---|---|
| **Install a Pack** | You want a ready-made dashboard with its data folders and a guide note. Three Packs are included: Study, Life OS and TaskNotes. | The command **Install dashboard Pack…** |
| **Answer 3 questions** | You want the plugin to suggest widgets for your purpose. | **More…** › **New dashboard** |
| **Add widgets yourself** | You already know what you need. | The **Add Widget** button |

Packs contain no sample numbers. Widgets show data once there are notes in the Pack's folders.

## 2. Buttons on the dashboard

The bar on the left (at the bottom on narrow screens):

- **Switch dashboard**: search, pin or switch between dashboards.
- **Add Widget**: open the widget list.
- **Data**: connect sources, add an Entity (a shared type of record) or a View (a saved way of looking at it).
- **Appearance**: theme, colors, fonts, card style, density, background and layout.
- **Lock layout**: prevent accidental edits.
- **More…**: new dashboard, import, export, delete.

The **Edit** button at the bottom right turns on edit mode. Click **Done** to go back to view mode.

## 3. Editing a dashboard

In edit mode:

- Drag a widget to move it. Drag an edge or corner to resize it.
- Click the settings icon on a widget to choose its data source and display.
- Click × to delete a widget. The notice that appears has an **Undo** button.
- **Cmd/Ctrl+Z** undoes one step and **Cmd/Ctrl+Shift+Z** redoes it. This history is cleared when you click **Done**.

## 4. Connecting data

Click **Data** › **Connect a data source**, or choose the source in the widget's settings.

**In your vault:** folder, tag, property, tasks, `.base` files and CSV files. Dataview sources need the Dataview plugin installed and enabled.

**Outside services:** NocoDB, Airtable, Supabase, Notion, Google Sheets, Google Calendar, Google Tasks, Garmin Connect and JSON APIs.

1. Go to **Settings** › **Pie Dashboard** › **Connections** › **Add connection**.
2. Choose the service, fill in the details and save.
3. Go back to the dashboard and choose that connection as the widget's source.

> **About tokens:** tokens are stored in the plugin's `data.json`, inside your vault. If you sync the vault or push it to Git, the tokens go with it. Use a read-only token where you can.

Signing in to Google needs the desktop app.

## 5. Cross-filtering

Click a value in a chart or list, and widgets that use related data filter by it. Switching dashboards clears the filter.

## 6. Files and recovery

- Each dashboard is one Markdown file in the `Pie Dashboard/` folder. Change the folder in **Settings** › **General**.
- **Deleted a dashboard by mistake?** The file is deleted according to Obsidian's "Deleted files" setting, which is the system trash by default. Move the file back into the dashboard folder to restore it. If Obsidian is set to "Permanently delete", you can't get it back this way.
- **Back up everything:** **Settings** › **Privacy** › **Backup** › **Export**. Backups don't include tokens.
- **Move one dashboard to another vault:** **More…** › **Export dashboard**, then **Import dashboard…** in the other vault.

The plugin writes a note named `Kiểm dashboard.md` ("Dashboard check") in the dashboard folder. It lists widgets that have problems. You can ignore it; manual edits are overwritten.

## 7. When a widget shows an error or is empty

| The widget shows | What to do |
|---|---|
| No rows yet | Click **Edit widget** and check the folder, tag or filter. |
| All values are empty | Click **Edit widget** and choose another Field for the Measure. |
| A reason with 401 or 403 | The token is wrong, expired or lacks permission. Fix it in **Settings** › **Connections**. |
| A reason with 404 | The table name or ID is wrong. Choose the source again in the widget. |
| Install and enable the Dataview plugin | Install Dataview, or switch to a folder or tag source. |
| Couldn't load the source | Read the reason below it, check your network, then click **Retry**. |

Still stuck? [Report it on GitHub](https://github.com/pieofmind/pie-dashboard-obsidian/issues). Include a screenshot, and hide any tokens first.
