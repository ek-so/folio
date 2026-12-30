# Architecture

App flow: **Auth → RepoSetup → FileBrowser / Editor / FileViewer**. `App.jsx` is layout and UI actions; the dialogs that change the views are `components/ViewDialogs.jsx`, Profile and Sign out `components/AccountDialogs.jsx`.

## Code map
**`lib/` (pure logic, tested where noted)**
- `github.js` — every GitHub API call (`init(token)`, `setRepo`), by route through Octokit's core with paging (`@octokit/core`, `plugin-paginate-rest`; not `@octokit/rest`, whose method per endpoint would weigh on the main file); blob reads and a commit's files go through the offline cache; a blob's text is UTF-8 or a `notText` error (`isNotText`; never shown changed, so never saved back changed); `fileOn` reads a file's sha and mode from its folder's git tree (a symlink's own, not what it points to); failures are tagged with the step they happened at.
- `later.js` — `later(load)`: a component the first screen doesn't need (Documentation, Assets, Broken links, Graph, each widget kind's Widget and Setup, the date picker's calendar) as a file of its own, fetched once the browser is idle after starting (cached by the service worker, so offline too) or at once when shown first; rendered inside a `Later` (components/Later.jsx: a Suspense, App's page area and a widget showing `Loading`, and an error boundary: code that can't be fetched shows why, offline or not, with Try again, which fetches it anew, the rest of the app staying as it is). It keeps the main file small.
- `merge.js` — what changed both here and on GitHub, merged: text line by line, a note's properties one by one, other files kept both (`mergeText`, `resolveConflicts`). Tested.
- `mergeSettings.js` — the same for the app's settings files (`.folio/*.json`), by what they hold. Tested.
- `changes.js` — the model of local changes (edits, uploads, renames, deletes, new files) layered over the remote tree; `editNote` applies an edit to one note. Tested.
- `markdown.js` — preview rendering (blocks tagged with their source range, accordions, markdown inside HTML, date spots), every date rewritten after editing, in the text and the properties (`withFixedDates`), where the preview shows dates (`dateSpans`) and one moved to another day (`withDay`, `valueDate`), tap-to-source, task checkboxes, editor highlighting, image paths.
- `previewLinks.js` — links in rendered markdown: `decorateLinks`, `inlineHtml`, `openLink`.
- `dates.js` — dates typed in a note's text: finding them in any clear format (`findDates`) and their one written form "17 Oct 2026, 14:30" (`formatDate`), and how a badge shows one: without the year when it's this year (`dateLabel`). Tested; `markdown.js`'s `withFixedDates` rewrites a note with it.
- `frontmatter.js` — a note's properties (read, add and remove keys, set, rename and remove values, colors of values, title, and `valueActions`: what a values dialog does over a set of notes, shared by the preview and the board). Tested.
- `tagColors.js` — picked value colors in `.folio/colors.json`. Tested.
- `undo.js` — the note editor's undo history: `startHistory`, `recorded` (a burst of typing is one step), `undone`, `redone`, `changedAt` (where the cursor goes). Tested.
- `history.js` — Recent updates: a commit's files as listed (`shownFiles`, `commitEntry`), the unsynced changes (`unsyncedFiles`), pages of commits merged (`mergedHistory`), those with files to show (`shownCommits`), when each was made (`whenLabel`). Tested.
- `versions.js` — Version history: a note's version from a commit's files (`versionOf`), a page of them following renames back (`versionsIn`), what changed from the one before as blocks to color (`diffNote`). Tested.
- `revert.js` — Recent updates' Undo: an update's files back to how they were before it, as local changes, keeping what changed since (`reverted`, `sides`). Tested.
- `tables.js` — notes' table columns: types (`detectType`, `cellValue`), sorting and filtering (`sortedRows`, `cellPasses`), writing cells and the rows' and columns' order back into the table's markdown (`tableRows`, `tableCell`, `withCells`, `reorderTableRows`, `reorderTableColumns`), and the picked types and colors, the columns' own values (`options`) the tables' sorts and their counted columns (`columnCount`) in `.folio/tables.json`. Tested. `tableFollow.js` — those settings following a note's tables when their columns are renamed, added or removed (`followTables`; tested), with `noteTables.js` reading a text's tables as the preview does.
- `notePart.js` — an accordion or a table's cell edited alone, in its place in the preview: its text in the note and the note with it written. Tested.
- `noteTables.js` (a note's tables as its preview reads them; tested) and `tablePreview.js` (the spots put into a rendered table for its menus, cells and counts, `tableColumns`, and its rows' and columns' grips, `placeRowGrips`).
- `reminders.js` — a date property's reminder in the note (`due-reminder: 1h`: `parseReminder`, `reminderText`; only beside its date, `isReminderOf`; none in hidden folders, `canRemind`), when it's due (`reminderAt`), every one the notes hold (`remindersIn`), and for Notifications those come due and not dismissed (`dueReminders`, which the nav counts) and those missed while away (`missedReminders`). Tested.
- `locks.js` — files locked against editing, `.folio/locks.json` (`toggledLock`, `movedLocks`, `removedLocks`). Tested.
- `roles.js` — who can only read the repo in Folio, `.folio/roles.json` (`parseRoles`, `withRole`, `isReadOnly`, `asReader`). Tested.
- `icons.js` — the emoji that replaces a file's or folder's icon, `.folio/icons.json` (`iconOf`, `withIcon`, `movedIcons`, `removedIcons`), and `leadingEmoji` / `withoutEmoji` for names that start with one. Tested.
- `search.js` — notes found by what they say, with a snippet (`searchNotes`). Tested.
- `assets.js` — what the Assets page lists and when each file was added, `.folio/assets.json` (`assetList`, `withAdded`). `pathMap.js` — settings keyed by path that follow moves and deletes (icons, assets). Tested.
- `archive.js` — the archive: what's removed moves into `.archive/<day>/` (`archiveDay`, `inArchive`), `markedDone` (a planner card's `status: done`) and `staleArchiveDays` (day folders older than 30 days: App removes them when Folio opens, as local changes). Tested.
- `links.js` — internal links: backlink and broken-link index (each note's links kept by its text between builds, so a change reads only the notes that changed), rewriting links on moves, fixing a broken link (`suggestFix`, `fixCandidates`, `retargetLink`, `unlinked`, `missingNotePath`), `resolveSymlink`. Tested.
- `viewsConfig.js` — views and their widgets in `.folio/views.json`, `isConfigPath`. Tested.
- `views.js` — each main page's trail (`openView`, `currentView`, `trailTo`). Tested.
- `shortcuts.js` — keyboard shortcuts: Search is ⌘K on a Mac, Ctrl+K elsewhere (`isSearchShortcut`, `searchKeys`, `IS_MAC`). Tested.
- `graph.js` — the Graph page's dots and lines: files and folders, folder lines and links (`graphData`). Tested.
- `pages.js` — page ids and the title and icon of every page.
- `columns.js` (File manager's Columns), `url.js` (address bar), `resize.js`, `files.js`, `cache.js` (IndexedDB), `storage.js` (localStorage), `syncErrors.js`, `updates.js`, `viewport.js`, `plural.js` ("3 notes").

**`hooks/`** (the sync flow is tested end to end through `useRepo` against a GitHub faked in memory: `useRepo.test.jsx`)
- `useFileActions` handles file moves, renames, duplication and GitHub URLs. `widgets/services.js` supplies file operations to widgets. App supplies navigation.
- `useAuth`, `useRepo` (remote tree, local changes, sync; GitHub's trees are shown in the order they were asked for, a push's newest, so a slow answer never shows an older state over a newer one), `useNote` (a note's text, saved as you type; `beginEdit` / `endEdit`; one that can't be read says why, `loadError`: offline, opened once back online; not UTF-8 text; GitHub didn't send it; a later version that fails leaves the note shown), `useLinkIndex`, `useSymlinks`, `useBlob`, `useRepoImages`, `useTheme`, `useIsDesktop`, `useSingleOpen`, `useOverlayOpen` (a popover's or menu's open state; a scroll by touch closes it).
- `useConfig` — reads every `.folio/` file (`read(path)` → `{ ready, text }`, `readIn(ch, path)`); `write` and `erase` are changes (`ch => ch`) for `update`, so a config change can go in one step with others. Nothing can be changed until it's read, so an unreadable config is never overwritten; a failed fetch is retried on coming online or returning.
- `useTagColors` — `colors`, `canEdit`, `set(key, value, color)` as a change.
- `useLocks` — `isLocked(path)`, `canEdit`, and `toggle`, `moved`, `removed` as changes.
- `useRoles` — `readOnly`, `isOwner`, `roleOf(login)`, `listed`, `canEdit`, and `set(login, role)` as a change; `ReadOnlyContext` (App) and `useReadOnly` tell every component to hide what a reader can't do.
- `useIcons` — `iconOf(path)`, `canEdit`, and `set`, `moved`, `removed` as changes; `IconsContext` (App) gives every `FileIcon` and `ItemMenu` the icons and `onSet`. `ItemActionsContext` (App, `components/ItemMenu.jsx`) gives every file's and folder's ⋯ what it does (rename, move, duplicate, remove, lock, show in folder, its GitHub address, Version history).
- `useTableViews` — a note preview's tables: sorts, filters and counts, moving and removing rows and columns, changing cells and columns' values. `components/NoteTables.jsx` draws what's in them, `MarkdownPreview` the grips.
- `useRetry` — contents that couldn't be fetched (config files, symlinks, a note's images) asked for again on coming online or returning.
- `useConfigFile` — one `.folio` settings file read and written through parse and serialize (never saved over when unreadable): `useLocks`, `useIcons`, `useAssets`, `useTables` are built on it.
- `useAssets` — `added`, and `record`, `moved`, `removed` as changes.
- `useUndo` — the editor's undo and redo over a note's text: `onChange`, `undo()`, `redo()` (each giving where the cursor goes), `canUndo`, `canRedo`.
- `useHistory` — Recent updates' commits with their files: the cached list at once, the latest 20 from GitHub (`commitPage`), `more()`, `status` (loading, more, offline, failed, idle), `retry()`.
- `useFileHistory` — Version history's versions of a note on GitHub: the cached list at once, the latest 20 (`commitPage` with its path), `more()`, `status`, `busy`, `retry()`, `textOf(version)`, `textBefore(sha)`.
- `useNav` — `NavContext`: what App gives the title bar, its folder tree and what acts on the open repo (share links, RepoMenu).
- `useUploads` — files dropped or picked, stored on the device and recorded as uploads (`add`, the name `clash` asked meanwhile, `errors`).
- `useArchive` — Remove: to the archive and back (`archive`, `unarchive`), deleted for good in the archive with what Folio kept about it, nothing locked, and the archive's old days removed on opening.
- `useWidgetPlaces` — each widget's place in the address (`placeOf`, `placesOn`, `setPlace`), for Back and Forward inside a widget.
- `useRevert` — Recent updates' Undo: `revert(sha)` reads each file before and after the commit from GitHub (`commitParent`, `fileOn`), then records `reverted` through `update`.
- `useEmojis` — the emoji picker's whole list (`unicode-emoji-json`, its own chunk, loaded once), without what the device can't draw.
- `useAddressBar` — the browser's address follows the main page and its view (a history entry each); Back / Forward show what it names (`replaceNext()` after a rename or delete).
- `useSearchShortcut` — ⌘K / Ctrl+K anywhere opens Search (App, once signed in to a repo), never over an open dialog or sheet.
- `useEscape` — Escape anywhere on the page, unless it closes something open over it: ends editing a note (`MarkdownEditor`).
- `useGraphCanvas` — the Graph page's canvas: d3-force layout, drawing with the theme's tokens, drag, pan, zoom, tap to open.
- `useDragSensors` — how every drag starts (mouse after 5px, touch after holding 0.25s): board, planner, a note's lists, Edit list, link cards.
- `useFolderNotes` — what a board or planner does with its folder's notes (values, properties: `showProperties`, `renameProperty`, `removeProperty`; a card's title, description, removal).

**`widgets/`** — one folder each, registered in `widgets/index.js`. A kind is one object: `type`, `label`, `icon`, `Widget`, `Setup`, `moved`, `removed`, optionally `title`, `place` (where a widget of it starts before its page's address names one: a planner's view and day; App keeps every widget's place in the address, `services.place(id)` / `setPlace(id, text)`, so moving inside one is a Back step), `fileMoves` and `valueScope` (for a note that's one of its cards: where its values come from, the properties that come back when missing (`required`), can't be edited in the markdown (`locked`) and show as the widget's own badge (`badges`), and the order they come in (`order`); App joins every widget's). A widget gets only `services` (App's `widgetServices`), so all its changes go through the app's pipeline; App and `ViewPage` never name a kind. See [views-and-boards](views-and-boards.md).

## Security
- A note is someone else's text (a collaborator's, a merged pull request's): every piece of note HTML goes through `safeHtml` (`lib/sanitize.js`): DOMPurify (no scripts, handlers or javascript: links), and no forms or controls (only a task's checkbox), no style sheets (`<style>`), no class but those Folio's rendering gives (callouts, a list item's gap, date spots, a code block's language: `ownClasses`; the app's utilities would place it anywhere) and no style that lifts it out of the note (position, place on screen, layer: `contained`, which drops comments and any property name not written plainly, so `position/**/:` or `p\osition` can't slip through; tested), so a note can't imitate the app or ask for the token.
- The built app carries a Content Security Policy and `no-referrer` (`vite.config.js`, `securityHeaders`): only its own scripts (no inline, no eval; WebAssembly for the PDF viewer), data only to itself and `api.github.com`, no forms sent anywhere, no plugins or frames; images from any https site, data: and blob:. The dev server has none (its hot reload needs more).
- On a startup 401, Folio removes the rejected token and keeps local edits. Pending work must be synced with the original account before switching accounts.
- The token is kept in localStorage on the device (sign-out removes it, with every cached file, every repo's local changes, which its confirmation counts, and the reminders' history); the policy above is what keeps scripts from reaching it.

