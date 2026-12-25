# Media Ledger

Make a searchable shot list or delivery inventory from files on your device. Media Ledger runs entirely in a browser tab. The application has no package dependencies, build step, server, sign-in, external assets, telemetry, or upload endpoint.

## Open the app

Keep the project directory together and double-click **index.html**, or use your browser’s **Open File** command. The address should start with `file://`. Use a recent desktop browser with JavaScript enabled. Chrome on macOS was used for local browser checks. Node is only needed to run the developer tests.

## Build an inventory

1. **Choose files** adds one or more items. **Choose folder** includes nested files and their relative paths. You can also drop files or folders onto the page. The browser might label its folder confirmation “Upload.” This only gives the local page access to the selection.
2. Review the full inventory totals. The four media counts also act as filters. Select a category again to turn it off. Search matches any part of the path or filename without case sensitivity. **All formats** lets you narrow by extension. Filters combine.
3. Select a column heading to sort, then select it again to reverse the order. A sort menu replaces the headings on narrow screens. Results show 50 files per page. The count beside the search controls reflects the filtered list.
4. **Export CSV** downloads every matching row in the current order, including rows on other pages. **Reset view** restores the full list and ascending filename order. **Clear all** asks for confirmation and removes the entire inventory, including filtered-out rows. It never deletes the originals.

Use Tab and Shift+Tab to navigate, Enter or Space to activate buttons, and arrow keys in menus. Press `/` outside a field to focus search. Escape closes dialogs. The pickers provide a keyboard alternative to dragging.

## Privacy and data lifetime

The app uses file names, browser-supplied relative paths, MIME types, sizes and modification dates. It never opens media streams, parses embedded tags, or writes to source files. The inventory exists only in memory. Reloading or closing the page loses it. A CSV you download is a separate local file and remains after clearing the page.

All scripts, styles and graphics are bundled. The page’s Content Security Policy blocks outbound connections and form submission. No local storage, cookies, service worker, network calls or analytics are used by the app. Browser extensions, the OS and cloud-backed file providers operate independently. Use an offline local folder if you want to avoid cloud-provider access.

## Reading the CSV

The file uses UTF-8 with a byte order mark, commas, double-quoted text, doubled internal quotes and CRLF record endings. Embedded newlines stay inside quoted fields.

| Column | Meaning |
| --- | --- |
| Name | Filename including extension |
| Relative path | Folder path including filename, or the name alone |
| Type | Video, Image, Audio or Other |
| Extension | Lowercase suffix without the dot, blank if unavailable |
| MIME type | Browser-reported type when available |
| Size (bytes) | Integer byte count |
| Modified (UTC) | ISO 8601 timestamp, blank for an invalid date |

Text beginning with a formula marker (`=`, `+`, `-`, `@` or full-width equivalents), tab, carriage return or line feed is prefixed with an apostrophe. The check accounts for leading whitespace, control characters and invisible formatting characters. The protective prefix may appear in imported values. Spreadsheet importers differ and re-saving can strip protections. For untrusted names, use the comma-delimited import workflow and explicitly treat text columns as text. Review path and filename details before sharing a CSV.

## Limitations

- Prefer **Choose folder** for complete inventories. Folder APIs, drag-and-drop and opening local HTML vary by browser and mobile file manager. Some previews cannot run scripts. Use a full browser. If directory selection is unavailable, choose files individually.
- Browsers may silently omit restricted, hidden or unsupported names. In a Chrome test the drop API skipped names containing quotes or angle brackets that the folder picker included. Empty directories have no file rows. Reported read failures show a warning. Check counts against the source when completeness matters.
- Absolute paths are unavailable. Individual files expose only their names. Separate selections are appended, even if names or metadata match. Existing filters remain active as items are added. There is no content hashing, duplicate detection, live synchronization, or inventory import.
- Media categories use MIME information first, then common file extensions. Results are estimates. A renamed file, ambiguous extension or missing metadata may lead to an unexpected category. Dates reflect the browser’s file modification time in the local zone, not the recording time. Sizes use decimal units, where 1 KB equals 1,000 bytes.
- Large imports yield between batches and exports are prepared in chunks. Cancel discards a pending batch. The browser may still spend time enumerating a folder before returning it. Sorting is in memory on the main thread. Available memory limits list size and CSV export. Use smaller batches or filters if needed. Aggregate byte counts beyond JavaScript’s safe integer range may lose precision.
- An export starts a normal browser download. The browser controls saving and can block downloads. The page cannot verify a completed save.

## Verification

From the project directory, run the following with a recent Node.js version supporting the built-in test runner.

```sh
node --test tests/core.test.cjs
```

Tests generate metadata in memory. They cover file validation, media classification, search, combined filters, sorting, duplicate rows, totals, UTF-8 CSV escaping, spreadsheet formula defenses and a 50,000-row inventory. No real media is required.

For a manual smoke test, create a disposable folder with a nested directory and a few empty files such as `clip2.mov`, `clip10.mov`, `=1+2.jpg` and `mix.wav`. Choose the folder, check natural filename order, select Videos, and export. Expect the two clips. Reset the view and export again. Inspect the result in a plain-text editor for four rows and an apostrophe before the formula-like filename. Clear the list and verify that the disposable files remain intact.

## Project files

- `index.html`, `style.css`, `mark.svg` and `folder.svg` provide the interface and original local artwork.
- `app.js` handles browser selection, dropped entries, controls, rendering and downloads.
- `core.js` provides pure metadata, filter, sorting, summary and CSV functions shared with the tests.
- `tests/core.test.cjs` exercises the core with Node’s standard library.

## License review

[LICENSE-PROPOSAL.md](LICENSE-PROPOSAL.md) contains a draft MIT license with placeholders for the year and copyright holder. No license has been adopted.
