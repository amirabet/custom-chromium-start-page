# Custom Chromium Start Page

![Project preview](images/screenshot.png)

**Languages:** English | [Español](README_es.md)

**Install** from [Edge Complements](https://microsoftedge.microsoft.com/addons/detail/custom-chromium-start-pag/apacncjlankbnemfkfflnoeibgkpcihk)

A customizable new tab page for Chromium-based browsers: color or image backgrounds with a color overlay,
search, shortcuts in a grid with gaps, access and editing modes, light/dark themes, and JSON backup.

## Package contents

```
manifest.json     Manifest V3: replaces the new-tab page and declares permissions
_locales/         Locale index and interface/manifest translations (English, Spanish, Catalan)
background.js     Service worker: the extension icon opens the page
newtab.html       Start page
newtab.css        Styles and themes
newtab.js         Application logic (grid, modes, settings, import/export)
icon16/48/128.png Extension icons (also used for the new-tab page)
README.md         This file
README_es.md      Spanish documentation
CHANGELOG.md      Version history
LICENSE           MIT license
```

Permissions: `storage` for settings and shortcut metadata, `search` for the default search engine, and
`favicon` for site icons. Uploaded background images and shortcut icons are stored locally in IndexedDB.
The extension has no website access permissions or remote code.
The `_locales/<locale>/messages.json` files contain all translations and localize the manifest metadata
so extension stores can detect the package's supported locales. `_locales/index.json` lists the languages
available in the app's language selector.

## Load the extension for testing

1. Extract the ZIP into a dedicated folder (the files must be at the root of the archive).
2. Open the extensions page: `chrome://extensions`, `edge://extensions`, or `brave://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the folder containing `manifest.json`.
5. Open a new tab.

Notes for testing without mixing versions:

- Each loaded folder is a separate extension with its own ID and its own data, so it starts empty.
- If you already have another copy loaded, disable or remove it to prevent conflicts over the new-tab page.
- To move your configuration between copies: use **Settings → Backup → Export JSON** in the
  old copy, then **Import JSON** in the new copy.
- If you change files in the folder, click ↻ on the extension card to reload it.

The same ZIP can be uploaded to an extension store: `manifest.json` must be in the package root.

## Usage

- **Search:** type in the bar and press Enter or select the magnifying glass. The default search engine is used.
  When a new tab opens, the search field can receive focus.
- **Access mode (default):** shortcuts open their link according to the selected setting: in a new tab or in the
  current tab. They can be reordered by dragging.
- **Edit mode** (pencil button beside Settings): the entire grid becomes visible. Select **+** in an empty cell
  to add a shortcut. Hover over a shortcut to edit (✎) or delete (✕) it, or click a shortcut to open its editing
  dialog.
- **Reorder:** drag a shortcut to another cell (empty = move, occupied = swap). Leave gaps to separate groups.
- **Settings** (button beside the pencil):
  - use the page as the new-tab page and focus search when it opens;
  - light or dark theme (search field, icon containers, buttons, and settings dialog);
  - background: color or image (local file or URL) with a color overlay (black by default) and adjustable intensity;
  - grid columns and minimum rows;
  - shortcut text: show or hide names and choose their color (white by default; hiding names makes the grid more compact);
  - open installed web apps in their app window, or always in a new tab;
  - export and import configuration, shortcuts, and positions as JSON (local images are encoded in Base64).
- **Open the page when “Use as new-tab page” is disabled:** select the extension icon in the browser toolbar.
- **Enable lock mode** with the lock button to hide editing and settings controls and prevent shortcut movement.

- Uploaded background images and shortcut icons are stored in IndexedDB and included in compatible JSON backups.
  Background uploads are limited to 20 MB before resizing, and shortcut icons to 2 MB before resizing.
  Remote image/icon URLs remain references to their external URLs.

## Support

If you find this extension useful, you can [buy me a coffee](https://ko-fi.com/amirabet_dev).

## Limitations

- To move the cursor to the search field, the page reloads once after opening and the address bar shows the
  extension address. This behavior can be disabled in Settings.
- Installed PWAs cannot be listed by an extension; add them as shortcuts instead.
- Disabling **Use as the new-tab page** redirects to `edge://newtab/` in Edge and
  `chrome://new-tab-page/` in Chrome. Other Chromium browsers may require separate testing.
