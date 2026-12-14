# SideSites v1.0

**SideSites** is a browser extension for Chrome and Chromium-based browsers that loads any web site you choose into the
browser's native side panel, including sites that normally refuse to be shown in a frame.

## Features

- **Any site in the side panel**: Click the SideSites toolbar icon (or press **`Alt+Shift+S`**) to open the menu of your sites.
  Choosing one opens the side panel and loads that site. If you close the side panel or switch to another sidebar after opening a site (or split pair) in the current session, clicking the toolbar icon returns directly to your previous SideSites view (restoring the last navigated URL if it was closed); click it again while SideSites is visible to open the menu.
- **Configurable site list**: The settings page lets you add, edit, remove, and rearrange sites (drag and drop, arrow buttons,
  or **`Alt+↑`/`Alt+↓`**). Each site has a title and a URL. The list syncs across your devices with your browser profile.
- **Desktop or mobile version**: Each site has a **Desktop**/**Mobile** toggle. **Mobile** makes the site see your browser as
  Chrome on an Android phone (in the `User-Agent` and client-hint headers, and in `navigator.userAgent` and friends), which
  often gets you a layout better suited to the narrow side panel. If the site is already open in the side panel, it reloads
  in the new mode.
- **Fit to sidebar width**: Each site has a **Fit** checkbox. When checked, if a site's minimum layout width is wider than the
  side panel, SideSites scales the frame down to fit and smoothly scales it back up toward 100% as you widen the side panel
  (remembering the discovered width across reloads).
- **Sidebar toolbar in the menu**: The top bar of the SideSites menu includes quick controls for the active side panel site:
  - **Desktop / Mobile** toggle (switches the current site between Desktop and Mobile mode and reloads it).
  - **Fit** toggle (toggles zoom-to-fit on the current site immediately without reloading).
  - **Split** toggle (splits the sidebar into Top and Bottom panes, or exits split view).
  - **Back**, **Forward**, and **Reload** buttons to navigate the sidebar's history or reload the current page in place (without resetting to the site's starting URL).
- **One-click popular sites & bookmarks**: The settings page includes categorized buttons (Chat, Music, AI assistants, Productivity,
  Reference, Social, Shopping) to add popular sites with sensible defaults, plus a **From bookmark…** picker under **Add a site** to add any browser bookmark.
- **Context menus**: Right-click any link, page, or frame (`<iframe>`) and open the **SideSites** menu to choose **Open in SideSites**, **Open in Top Panel**, or **Open in Bottom Panel**.
- **Keyboard friendly**: In the menu, press **`1`**–**`9`** to open the corresponding site, or use the arrow keys and **`Enter`**.
- **Manage sites and settings…**: Located below your saved sites (and pairs) to open the three-tabbed settings page (**Sites**, **Pairs**, and **Settings**). The **Settings** tab lets you configure toolbar restore behavior, restoring the last navigated URL, split-pane hover vs. click focus, close (`×`) button position (top-right or top-left), right-click context menus, default Desktop/Mobile & Fit mode for ad-hoc URLs and links, JSON export/import of sites and pairs, resetting remembered Fit widths, and keyboard shortcuts.
- **Open any URL**: Below **Manage sites and settings…**, you'll find:
  - **Open side site in a new tab**: opens the page the sidebar is currently showing in a regular tab.
  - **Open current tab as side site**: shows the current tab's page in the sidebar.
  - A URL field (which fills in the current tab's address when you click into it) with inline **Desktop/Mobile** and **Fit**
    icon toggles, a name field that appears once you enter a URL (enter a name to also save the site to the extension menu), and a **`→`** submit button (or press **`Enter`**).
- **Per-window**: Each browser window's side panel can show a different site (or split pair).
- **Remembers your last site**: When a side panel opens without you choosing a site (e.g. from the browser's own side
  panel menu), it shows the site you used last.

## Split pane

SideSites can display two sites at once in a top/bottom split inside the side panel:

- **Starting a split:**
  - Click the **Split** button in the menu header to keep the current site on **Top** and open a site picker in the **Bottom** pane (or **right-click** the **Split** button to put the current site on **Bottom** and the picker on **Top**).
  - Or **right-click** any saved site, **Open current tab as side site**, or the **`→`** submit button and choose **Open in Top** or **Open in Bottom**.
- **Filling the second pane:** Use the ad-hoc URL bar at the top of the in-pane picker (with its own Desktop/Mobile and Fit toggles), pick any saved site below it, or choose a site from the extension menu. Check **Remember last site opened in this pane** at the bottom of the picker to automatically reopen your last second-pane site instead of showing the picker each time you split (you can turn this off later in **Manage sites and settings…**).
- **Pane focus:** Hovering over a pane or loading a site into it focuses that pane, indicated by an **×** close button in its top-right corner. Left-clicking a site in the menu, pressing **`1`**–**`9`**, using the header controls (**Desktop/Mobile**, **Fit**, **Back/Forward/Reload**), and **Open side site in a new tab** all apply to the focused pane.
- **Saved pairs:** When split view is active with two saved sites or when pairs are defined, a **Pairs** section appears in the menu (`site1 + site2`). Click `+` on an unsaved active split to save it, click `×` on a saved pair to remove it, or click any saved pair to open both sites in split view. You can also add, swap Top/Bottom, reorder, and remove pairs in the **Pairs** tab of **Manage sites and settings…**.
- **Resizing, swapping, and exiting:**
  - Drag the divider between panes to resize (persisted across sessions), or **double-click** the divider to snap back to 50/50.
  - **Right-click** the **Split** button while already in split mode to swap the Top and Bottom panes without reloading either site.
  - **Click** the **×** close button in the top-right corner of the focused pane to close that pane and expand the other pane to full height without reloading it.
  - **Right-click** (or **Ctrl+click**) the **×** close button, **left-click** the **Split** button, or right-click a menu item and choose **Open Full** to close the other pane and expand the focused pane to full height without reloading it.

## How it works

Many sites send `X-Frame-Options` or `Content-Security-Policy: frame-ancestors` headers, or inspect the `Sec-Fetch-*`
request headers, to keep themselves from being embedded in other pages. SideSites uses `declarativeNetRequest` session
rules to:

1. Make frame requests from the side panel look like ordinary top-level navigations (`Sec-Fetch-Dest: document`,
   `Sec-Fetch-Site: none`, `Sec-Fetch-Mode: navigate`).
2. Remove the response headers that forbid framing (`X-Frame-Options`, `Content-Security-Policy`, and the
   `Cross-Origin-*-Policy` headers).

These rules only apply to requests that **don't belong to a browser tab** (tab ID −1), which is where the side panel lives,
so ordinary browsing in tabs is not affected. SideSites also clears cached service workers and caches for your configured
sites (when you add them or change their Desktop/Mobile setting, and on browser startup), because a page served by a
previously installed service worker would bypass the header rewriting.

For sites set to **Mobile**, additional session rules (again limited to non-tab requests) rewrite the `User-Agent` and
`Sec-CH-UA-*` request headers, and a content script (`mobile-ua.js`) that only activates when the page is framed by an
extension page overrides the page's `navigator` properties to match.

A small content script (`frame-reporter.js`) runs in every page but does nothing unless the page is framed directly by
SideSites' side panel. There, it reports the page's current URL to the side panel (which can't read a cross-origin frame's
address itself) so **Open side site in a new tab** opens the page you're actually looking at, measures the page's content
width when **Fit** is enabled, hides the frame's scrollbar gutter so `100vw` layouts aren't overlapped, and handles
Back/Forward/Reload navigation from the menu.

### Permissions justification (Chrome Web Store)

- **`sidePanel`**: Opens and manages the browser's native side panel where user-selected sites are displayed.
- **`declarativeNetRequest`**: Installs session rules (scoped to `tabIds: [-1]` so normal browser tabs are untouched) that strip
  anti-framing response headers (`X-Frame-Options`, `Content-Security-Policy`, `Cross-Origin-*-Policy`), adjust `Sec-Fetch-*`
  request headers so framed sites don't reject requests as cross-site/iframe loads, and rewrite `User-Agent` / `Sec-CH-UA-*`
  headers for sites configured to use Mobile mode.
- **`browsingData`**: Clears cached Service Workers, CacheStorage, and HTTP cache for configured sites when added, when their
  Desktop/Mobile mode changes, and on startup, so previously cached responses don't bypass `declarativeNetRequest` rules.
- **`scripting`**: Dynamically registers `mobile-ua.js` on sites configured to use Mobile mode so client-side `navigator`
  properties match the mobile `User-Agent` header inside the side panel.
- **`storage`**: Stores the user's configured site list (`chrome.storage.sync`), UI preferences and per-site fit dimensions
  (`chrome.storage.local`), and per-window active sidebar state (`chrome.storage.session`).
- **`favicon`**: Displays site favicons in the extension popup menu and settings page using Chrome's built-in `/_favicon/` cache.
- **`contextMenus`**: Adds **Open in SideSites**, **Open in Top Panel**, and **Open in Bottom Panel** options to the right-click context menu for links, pages, and frames.
- **`bookmarks`**: Reads the user's browser bookmarks for the **From bookmark…** picker in the settings page.
- **`host_permissions` (`<all_urls>`)**: Required because users can add any URL to the side panel (and sites frequently redirect
  across authentication domains), which is needed by `declarativeNetRequest`, `browsingData`, `scripting`, and the
  `frame-reporter.js` content script.

## Installation (Unpacked Extension)

1. Clone or download this repository.
2. Open your Chromium browser and navigate to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `sidesites` folder.
5. Click the SideSites toolbar icon and choose **Manage sites and settings…** to add some sites (or open any URL directly
   from the menu).

## Limitations

- **Gmail** is not supported and cannot be loaded in the side panel (its client-side JavaScript requires running as the
  top-level window, which Chrome Manifest V3 extensions cannot override inside an `<iframe>`).
- Some sites detect that they're framed using JavaScript, or refuse to let you sign in inside a frame. If signing in doesn't
  work in the side panel, sign in using a regular tab, then reopen the site in the side panel.
- Mobile mode changes what the site is *told*, not the device: touch-only features and `pointer: coarse` media queries
  still reflect your real mouse and keyboard. Requests a site's service worker makes in the background also aren't tied to
  a tab, so a Mobile site's service worker may fetch mobile content even while you're using that site in a regular tab.

## Development

The toolbar icons are rendered from a description that mirrors `icons/icon.svg`. To regenerate them on Windows:

```powershell
powershell -ExecutionPolicy Bypass -File tools\make-icons.ps1
```
