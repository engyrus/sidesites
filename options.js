import {
  getSites, saveSites, getPairs, savePairs, getSettings, saveSettings, newId, normalizeUrl,
  hostnameOf, canonicalHost, faviconUrl, isMobile, isFit, unsupportedReason, SITES_KEY, PAIRS_KEY,
  SITE_FIT_KEY, SETTINGS_KEY, DEFAULT_SETTINGS, UA_DESKTOP, UA_MOBILE,
} from './sites.js';

const versionEl = document.getElementById('version');
if (versionEl) versionEl.textContent = `v${chrome.runtime.getManifest().version}`;

const list = document.getElementById('sites');
const template = document.getElementById('row-template');
const addForm = document.getElementById('add');
const addTitle = document.getElementById('add-title');
const addUrl = document.getElementById('add-url');
const addUa = document.getElementById('add-ua');
const addFit = document.getElementById('add-fit');
const addError = document.getElementById('add-error');

let sites = await getSites();
let pairs = await getPairs();

// ---- Tabs ----

const tabButtons = [...document.querySelectorAll('.tab[data-tab]')];
const tabPanels = new Map(
  tabButtons.map((btn) => [btn.dataset.tab, document.getElementById(`tab-${btn.dataset.tab}`)])
);

function selectTab(name, { focus = false } = {}) {
  if (!tabPanels.has(name)) name = 'sites';
  for (const btn of tabButtons) {
    const active = btn.dataset.tab === name;
    btn.setAttribute('aria-selected', String(active));
    btn.tabIndex = active ? 0 : -1;
    tabPanels.get(btn.dataset.tab).hidden = !active;
    if (active && focus) btn.focus();
  }
  if (location.hash !== `#${name}`) history.replaceState(null, '', `#${name}`);
}

for (const btn of tabButtons) {
  btn.addEventListener('click', () => selectTab(btn.dataset.tab));
  btn.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const idx = tabButtons.indexOf(btn);
    const next = (idx + (event.key === 'ArrowRight' ? 1 : -1) + tabButtons.length) % tabButtons.length;
    selectTab(tabButtons[next].dataset.tab, { focus: true });
  });
}

selectTab(location.hash.slice(1) || 'sites');

// Suggestions for the "Popular sites" section, grouped by category. userAgent is the version that
// suits a narrow sidebar best.
const POPULAR_CATEGORIES = [
  {
    name: 'Chat',
    sites: [
      { title: 'Messages', url: 'https://messages.google.com/web/' },
      { title: 'WhatsApp', url: 'https://web.whatsapp.com/' },
      { title: 'Telegram', url: 'https://web.telegram.org/' },
      { title: 'Discord', url: 'https://discord.com/app' },
      { title: 'Slack', url: 'https://app.slack.com/client' },
    ],
  },
  {
    name: 'Music',
    sites: [
      { title: 'Spotify', url: 'https://open.spotify.com/' },
      { title: 'YouTube Music', url: 'https://music.youtube.com/' },
    ],
  },
  {
    name: 'AI assistants',
    sites: [
      { title: 'Gemini', url: 'https://gemini.google.com/' },
      { title: 'ChatGPT', url: 'https://chatgpt.com/' },
      { title: 'Claude', url: 'https://claude.ai/' },
      { title: 'Perplexity', url: 'https://www.perplexity.ai/' },
    ],
  },
  {
    name: 'Productivity',
    sites: [
      { title: 'Google Calendar', url: 'https://calendar.google.com/' },
      { title: 'Google Keep', url: 'https://keep.google.com/', fit: true },
    ],
  },
  {
    name: 'Reference',
    sites: [
      { title: 'Wikipedia', url: 'https://en.wikipedia.org/', userAgent: UA_MOBILE },
      { title: 'Dictionary', url: 'https://www.merriam-webster.com/' },
      { title: 'Thesaurus', url: 'https://www.merriam-webster.com/thesaurus' },
      { title: 'Google Translate', url: 'https://translate.google.com/' },
    ],
  },
  {
    name: 'Social',
    sites: [
      { title: 'Reddit', url: 'https://www.reddit.com/', userAgent: UA_MOBILE },
      { title: 'Bluesky', url: 'https://bsky.app/' },
      { title: 'Facebook', url: 'https://www.facebook.com/', userAgent: UA_MOBILE, fit: true },
      { title: 'Xitter', url: 'https://x.com/', userAgent: UA_MOBILE },
    ],
  },
  {
    name: 'Shopping',
    sites: [
      { title: 'Shop', url: 'https://shop.app/' },
    ],
  },
];

/**
 * True if the user already has this popular site. When a popular entry represents the root of a
 * site, any URL on that host counts unless another popular entry on the same host has a more
 * specific path that matches instead (e.g. Dictionary vs Thesaurus).
 */
const ALL_POPULAR = POPULAR_CATEGORIES.flatMap((c) => c.sites);

function hasSite(popular) {
  const p = new URL(popular.url);
  const pHost = canonicalHost(p.hostname);
  return sites.some((s) => {
    try {
      const u = new URL(s.url);
      if (canonicalHost(u.hostname) !== pHost || !u.pathname.startsWith(p.pathname)) return false;
      return !ALL_POPULAR.some((other) => {
        if (other === popular) return false;
        const o = new URL(other.url);
        return (
          canonicalHost(o.hostname) === pHost &&
          o.pathname.length > p.pathname.length &&
          u.pathname.startsWith(o.pathname)
        );
      });
    } catch {
      return false;
    }
  });
}

function renderPopular() {
  const container = document.getElementById('popular');
  container.replaceChildren(
    ...POPULAR_CATEGORIES.map((category) => {
      const group = document.createElement('div');
      group.className = 'popular-group';

      const heading = document.createElement('h3');
      heading.textContent = category.name;

      const row = document.createElement('div');
      row.className = 'popular';
      row.append(
        ...category.sites.map((popular) => {
          const button = document.createElement('button');
          button.type = 'button';
          const icon = document.createElement('img');
          icon.alt = '';
          icon.src = faviconUrl(popular.url, 16);
          const label = document.createElement('span');
          label.textContent = popular.title;
          button.append(icon, label);

          const added = hasSite(popular);
          button.disabled = added;
          button.title = added ? `${popular.title} is already in your list` : `Add ${popular.url}`;
          button.addEventListener('click', () => {
            sites.push({
              id: newId(),
              title: popular.title,
              url: popular.url,
              userAgent: popular.userAgent ?? UA_DESKTOP,
              fit: Boolean(popular.fit),
            });
            render();
            commit();
          });
          return button;
        })
      );

      group.append(heading, row);
      return group;
    })
  );
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const UA_ICONS = {
  // Monitor on a stand
  [UA_DESKTOP]: 'M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v9h16V6z',
  // Phone
  [UA_MOBILE]: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 3v13h8V5zm4 14.25a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5z',
};

/** Shows a Desktop/Mobile toggle button's current state. */
function renderUaButton(button, mode) {
  const mobile = mode === UA_MOBILE;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', UA_ICONS[mobile ? UA_MOBILE : UA_DESKTOP]);
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  const label = document.createElement('span');
  label.textContent = mobile ? 'Mobile' : 'Desktop';
  button.replaceChildren(svg, label);
  button.dataset.mode = mobile ? UA_MOBILE : UA_DESKTOP;
  button.setAttribute('aria-pressed', String(mobile));
  button.setAttribute('aria-label', 'Use mobile version');
  button.title = mobile
    ? 'Requesting the mobile version of this site. Click to request the desktop version.'
    : 'Requesting the desktop version of this site. Click to request the mobile version.';
}

function toggledMode(mode) {
  return mode === UA_MOBILE ? UA_DESKTOP : UA_MOBILE;
}

async function commit() {
  renderPairs();
  await saveSites(sites);
}

function move(from, to) {
  if (to < 0 || to >= sites.length || from === to) return;
  const [site] = sites.splice(from, 1);
  sites.splice(to, 0, site);
  render();
  commit();
}

function render() {
  // Preserve focus across re-renders where possible.
  const focused = document.activeElement;
  const focusId = focused?.closest?.('.site')?.dataset.id;
  const focusClass = focused?.className.split(' ')[0];

  list.replaceChildren();
  document.getElementById('empty').hidden = sites.length > 0;

  sites.forEach((site, index) => {
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.id = site.id;
    row.dataset.index = String(index);

    const favicon = row.querySelector('.favicon');
    const title = row.querySelector('.title');
    const url = row.querySelector('.url');
    favicon.src = faviconUrl(site.url, 16);
    title.value = site.title;
    title.placeholder = hostnameOf(site.url);
    url.value = site.url;

    title.addEventListener('change', () => {
      site.title = title.value.trim();
      commit();
    });

    url.addEventListener('input', () => {
      const normalized = normalizeUrl(url.value);
      const unsupported = normalized ? unsupportedReason(normalized) : null;
      url.classList.toggle('invalid', !normalized || Boolean(unsupported));
      url.title = unsupported ?? '';
    });
    url.addEventListener('change', () => {
      const normalized = normalizeUrl(url.value);
      const unsupported = normalized ? unsupportedReason(normalized) : null;
      if (!normalized || unsupported) {
        url.classList.add('invalid');
        url.title = unsupported ?? '';
        return; // leave the invalid/unsupported text in place, marked red, without saving
      }
      site.url = normalized;
      url.value = normalized;
      url.title = '';
      title.placeholder = hostnameOf(normalized);
      favicon.src = faviconUrl(normalized, 16);
      renderPopular();
      commit();
    });

    const ua = row.querySelector('.ua');
    renderUaButton(ua, isMobile(site) ? UA_MOBILE : UA_DESKTOP);
    ua.addEventListener('click', () => {
      site.userAgent = toggledMode(ua.dataset.mode);
      renderUaButton(ua, site.userAgent);
      commit();
    });

    const fit = row.querySelector('.fit');
    fit.checked = isFit(site);
    fit.addEventListener('change', () => {
      site.fit = fit.checked;
      commit();
    });

    const up = row.querySelector('.up');
    const down = row.querySelector('.down');
    up.disabled = index === 0;
    down.disabled = index === sites.length - 1;
    up.addEventListener('click', () => move(index, index - 1));
    down.addEventListener('click', () => move(index, index + 1));

    row.querySelector('.remove').addEventListener('click', () => {
      const label = site.title || hostnameOf(site.url);
      if (!confirm(`Remove "${label}" from SideSites?`)) return;
      sites.splice(index, 1);
      render();
      commit();
    });

    // Alt+Up / Alt+Down within a row also reorders it.
    row.addEventListener('keydown', (event) => {
      if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
      event.preventDefault();
      move(index, event.key === 'ArrowUp' ? index - 1 : index + 1);
    });

    setUpDrag(row, index);
    list.append(row);
  });

  if (focusId && focusClass) {
    list.querySelector(`.site[data-id="${CSS.escape(focusId)}"] .${CSS.escape(focusClass)}`)?.focus();
  }
  renderPopular();
}

// ---- Drag and drop reordering (drag by the handle only, so text in the inputs stays selectable) ----

let dragIndex = null;

function clearDropMarkers() {
  list.querySelectorAll('.drop-before, .drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
}

function setUpDrag(row, index) {
  const handle = row.querySelector('.handle');
  handle.addEventListener('mousedown', () => (row.draggable = true));
  handle.addEventListener('mouseup', () => (row.draggable = false));

  row.addEventListener('dragstart', (event) => {
    dragIndex = index;
    row.classList.add('dragging');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
  });

  row.addEventListener('dragend', () => {
    row.draggable = false;
    row.classList.remove('dragging');
    clearDropMarkers();
    dragIndex = null;
  });

  row.addEventListener('dragover', (event) => {
    if (dragIndex === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const { top, height } = row.getBoundingClientRect();
    const after = event.clientY > top + height / 2;
    clearDropMarkers();
    row.classList.add(after ? 'drop-after' : 'drop-before');
  });

  row.addEventListener('drop', (event) => {
    if (dragIndex === null) return;
    event.preventDefault();
    const { top, height } = row.getBoundingClientRect();
    const after = event.clientY > top + height / 2;
    let target = index + (after ? 1 : 0);
    if (dragIndex < target) target -= 1;
    move(dragIndex, target);
  });
}

// ---- Adding sites ----

function showAddError(message) {
  addError.textContent = message;
  addError.hidden = !message;
}

addUrl.addEventListener('input', () => {
  addUrl.classList.remove('invalid');
  showAddError('');
});

addUa.addEventListener('click', () => renderUaButton(addUa, toggledMode(addUa.dataset.mode)));
renderUaButton(addUa, UA_DESKTOP);

addForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const url = normalizeUrl(addUrl.value);
  if (!url) {
    addUrl.classList.add('invalid');
    showAddError('Please enter a valid web address starting with http:// or https://.');
    addUrl.focus();
    return;
  }
  const unsupported = unsupportedReason(url);
  if (unsupported) {
    addUrl.classList.add('invalid');
    showAddError(unsupported);
    addUrl.focus();
    return;
  }
  sites.push({
    id: newId(),
    title: addTitle.value.trim() || hostnameOf(url),
    url,
    userAgent: addUa.dataset.mode,
    fit: addFit.checked,
  });
  addForm.reset();
  renderUaButton(addUa, UA_DESKTOP);
  showAddError('');
  render();
  commit();
  addTitle.focus();
});

// ---- Bookmark picker ----

const fromBookmarkBtn = document.getElementById('from-bookmark');
const bookmarkDialog = document.getElementById('bookmark-dialog');
const bookmarkClose = document.getElementById('bookmark-close');
const bookmarkSearch = document.getElementById('bookmark-search');
const bookmarkList = document.getElementById('bookmark-list');

let bookmarkTree = [];

function createBookmarkButton(node) {
  const url = normalizeUrl(node.url);
  if (!url) return null;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'bookmark-item';
  btn.title = url;

  const img = document.createElement('img');
  img.alt = '';
  img.src = faviconUrl(url, 32);

  const title = document.createElement('span');
  title.className = 'bookmark-title';
  title.textContent = node.title?.trim() || hostnameOf(url);

  const host = document.createElement('span');
  host.className = 'bookmark-url';
  host.textContent = hostnameOf(url);

  const unsupported = unsupportedReason(url);
  btn.append(img, title, host);
  if (unsupported) {
    btn.disabled = true;
    btn.title = unsupported;
    return btn;
  }
  btn.addEventListener('click', () => {
    sites.push({
      id: newId(),
      title: node.title?.trim() || hostnameOf(url),
      url,
      userAgent: UA_DESKTOP,
      fit: false,
    });
    render();
    commit();
    bookmarkDialog.close();
  });
  return btn;
}

function buildBookmarkNodes(nodes) {
  const frag = document.createDocumentFragment();
  for (const node of nodes) {
    if (node.url) {
      const btn = createBookmarkButton(node);
      if (btn) frag.append(btn);
    } else if (node.children?.length) {
      const childFrag = buildBookmarkNodes(node.children);
      if (!childFrag.childNodes.length) continue;
      if (!node.title) {
        frag.append(childFrag);
        continue;
      }
      const details = document.createElement('details');
      details.className = 'bookmark-folder';
      details.open = true;
      const summary = document.createElement('summary');
      summary.textContent = node.title;
      const childrenWrap = document.createElement('div');
      childrenWrap.className = 'bookmark-folder-children';
      childrenWrap.append(childFrag);
      details.append(summary, childrenWrap);
      frag.append(details);
    }
  }
  return frag;
}

function collectBookmarks(nodes, out = []) {
  for (const node of nodes) {
    if (node.url && /^https?:/i.test(node.url)) out.push(node);
    if (node.children?.length) collectBookmarks(node.children, out);
  }
  return out;
}

function renderBookmarks() {
  bookmarkList.replaceChildren();
  const q = bookmarkSearch.value.trim().toLowerCase();
  if (q) {
    const matches = collectBookmarks(bookmarkTree).filter(
      (n) => (n.title ?? '').toLowerCase().includes(q) || (n.url ?? '').toLowerCase().includes(q)
    );
    for (const node of matches) {
      const btn = createBookmarkButton(node);
      if (btn) bookmarkList.append(btn);
    }
  } else {
    bookmarkList.append(buildBookmarkNodes(bookmarkTree));
  }
  if (!bookmarkList.childNodes.length) {
    const emptyMsg = document.createElement('p');
    emptyMsg.className = 'muted';
    emptyMsg.textContent = q ? 'No matching bookmarks.' : 'No bookmarks found.';
    bookmarkList.append(emptyMsg);
  }
}

fromBookmarkBtn.addEventListener('click', async () => {
  bookmarkTree = await chrome.bookmarks.getTree();
  bookmarkSearch.value = '';
  renderBookmarks();
  bookmarkDialog.showModal();
  bookmarkSearch.focus();
});

bookmarkSearch.addEventListener('input', renderBookmarks);
bookmarkClose.addEventListener('click', () => bookmarkDialog.close());
bookmarkDialog.addEventListener('click', (event) => {
  if (event.target === bookmarkDialog) bookmarkDialog.close();
});

// ---- Pairs ----

const pairsList = document.getElementById('pairs');
const pairsEmpty = document.getElementById('pairs-empty');
const pairRowTemplate = document.getElementById('pair-row-template');
const addPairForm = document.getElementById('add-pair');
const pairTopSelect = document.getElementById('pair-top');
const pairBottomSelect = document.getElementById('pair-bottom');
const addPairBtn = document.getElementById('add-pair-btn');
const pairError = document.getElementById('pair-error');

function toPayload(site) {
  return {
    id: site.id,
    title: site.title,
    url: site.url,
    userAgent: site.userAgent ?? UA_DESKTOP,
    fit: Boolean(site.fit),
  };
}

function pairSiteLabel(entry) {
  const saved = sites.find((s) => s.id === entry?.id);
  if (saved?.title) return saved.title;
  return hostnameOf(entry?.url) || entry?.title || entry?.url || '';
}

function samePairSide(a, b) {
  if (!a || !b) return false;
  const aAdhoc = !a.id || String(a.id).startsWith('adhoc:');
  const bAdhoc = !b.id || String(b.id).startsWith('adhoc:');
  if (!aAdhoc && !bAdhoc) return a.id === b.id;
  return a.url === b.url;
}

function renderPairSelects() {
  const prevTop = pairTopSelect.value;
  const prevBottom = pairBottomSelect.value;
  for (const select of [pairTopSelect, pairBottomSelect]) {
    select.replaceChildren(
      ...sites.map((s) => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = s.title || hostnameOf(s.url);
        return opt;
      })
    );
    select.disabled = !sites.length;
  }
  addPairBtn.disabled = !sites.length;
  if (sites.some((s) => s.id === prevTop)) pairTopSelect.value = prevTop;
  if (sites.some((s) => s.id === prevBottom)) pairBottomSelect.value = prevBottom;
  else if (sites.length > 1 && pairBottomSelect.selectedIndex === 0) pairBottomSelect.selectedIndex = 1;
}

function renderPairs() {
  pairsList.replaceChildren();
  pairsEmpty.hidden = pairs.length > 0;
  renderPairSelects();

  pairs.forEach((pair, index) => {
    const row = pairRowTemplate.content.firstElementChild.cloneNode(true);
    row.querySelector('.pair-favicon-top').src = faviconUrl(pair.top.url, 32);
    row.querySelector('.pair-favicon-bottom').src = faviconUrl(pair.bottom.url, 32);
    row.querySelector('.pair-label').textContent = `${pairSiteLabel(pair.top)} + ${pairSiteLabel(pair.bottom)}`;
    row.querySelector('.pair-label').title = `${pair.top.url} + ${pair.bottom.url}`;

    row.querySelector('.swap').addEventListener('click', () => {
      const oldTop = pair.top;
      const oldBottom = pair.bottom;
      [pair.top, pair.bottom] = [pair.bottom, pair.top];
      savePairs(pairs);
      renderPairs();
      chrome.storage.session.get(null).then((all) => {
        const updates = {};
        for (const [key, req] of Object.entries(all)) {
          if (!key.startsWith('win:') || req?.mode !== 'split') continue;
          if (!samePairSide(req.top, oldTop) || !samePairSide(req.bottom, oldBottom)) continue;
          updates[key] = {
            ...req,
            focused: req.focused === 'top' ? 'bottom' : 'top',
            top: req.bottom,
            bottom: req.top,
            swap: true,
            ts: Date.now(),
          };
        }
        if (Object.keys(updates).length) chrome.storage.session.set(updates);
      }).catch(() => {});
    });
    const up = row.querySelector('.up');
    const down = row.querySelector('.down');
    up.disabled = index === 0;
    down.disabled = index === pairs.length - 1;
    up.addEventListener('click', () => {
      if (index === 0) return;
      [pairs[index - 1], pairs[index]] = [pairs[index], pairs[index - 1]];
      savePairs(pairs);
      renderPairs();
    });
    down.addEventListener('click', () => {
      if (index >= pairs.length - 1) return;
      [pairs[index + 1], pairs[index]] = [pairs[index], pairs[index + 1]];
      savePairs(pairs);
      renderPairs();
    });
    row.querySelector('.remove').addEventListener('click', () => {
      pairs.splice(index, 1);
      savePairs(pairs);
      renderPairs();
    });

    pairsList.append(row);
  });
}

addPairForm.addEventListener('submit', (event) => {
  event.preventDefault();
  pairError.hidden = true;
  const topSite = sites.find((s) => s.id === pairTopSelect.value);
  const bottomSite = sites.find((s) => s.id === pairBottomSelect.value);
  if (!topSite || !bottomSite) {
    pairError.textContent = 'Add at least one site in the Sites tab first.';
    pairError.hidden = false;
    return;
  }
  if (pairs.some((p) => samePairSide(p.top, topSite) && samePairSide(p.bottom, bottomSite))) {
    pairError.textContent = 'That pair is already in your list.';
    pairError.hidden = false;
    return;
  }
  pairs.push({ id: newId(), top: toPayload(topSite), bottom: toPayload(bottomSite) });
  savePairs(pairs);
  renderPairs();
});

// ---- Settings & maintenance ----

const REMEMBER_SPLIT_PANE_KEY = 'rememberSplitPane';
const rememberSplitBox = document.getElementById('remember-split-pane');
chrome.storage.local.get(REMEMBER_SPLIT_PANE_KEY).then(({ [REMEMBER_SPLIT_PANE_KEY]: val }) => {
  rememberSplitBox.checked = Boolean(val);
});
rememberSplitBox.addEventListener('change', () => {
  chrome.storage.local.set({ [REMEMBER_SPLIT_PANE_KEY]: rememberSplitBox.checked });
});

const settingToolbarRestore = document.getElementById('setting-toolbar-restore');
const settingRestoreLastUrl = document.getElementById('setting-restore-last-url');
const settingHoverFocus = document.getElementById('setting-hover-focus');
const settingCloseCorner = document.getElementById('setting-close-corner');
const settingContextMenus = document.getElementById('setting-context-menus');
const settingAdhocUa = document.getElementById('setting-adhoc-ua');
const settingAdhocFit = document.getElementById('setting-adhoc-fit');
const pairsFocusNote = document.getElementById('pairs-focus-note');
const pairsCornerNote = document.getElementById('pairs-corner-note');

let settings = await getSettings();

function renderSettings() {
  settingToolbarRestore.checked = Boolean(settings.toolbarRestore);
  settingRestoreLastUrl.checked = Boolean(settings.restoreLastUrl);
  settingHoverFocus.checked = Boolean(settings.hoverFocus);
  settingCloseCorner.value = settings.closeButtonCorner === 'left' ? 'left' : 'right';
  settingContextMenus.checked = Boolean(settings.showContextMenus);
  renderUaButton(settingAdhocUa, settings.defaultAdhocUa);
  settingAdhocFit.checked = Boolean(settings.defaultAdhocFit);
  pairsFocusNote.textContent = settings.hoverFocus ? 'hover over' : 'click in';
  pairsCornerNote.textContent = settings.closeButtonCorner === 'left' ? 'upper-left' : 'upper-right';
}

async function updateSetting(partial) {
  settings = await saveSettings(partial);
  renderSettings();
}

settingToolbarRestore.addEventListener('change', () => updateSetting({ toolbarRestore: settingToolbarRestore.checked }));
settingRestoreLastUrl.addEventListener('change', () => updateSetting({ restoreLastUrl: settingRestoreLastUrl.checked }));
settingHoverFocus.addEventListener('change', () => updateSetting({ hoverFocus: settingHoverFocus.checked }));
settingCloseCorner.addEventListener('change', () => updateSetting({ closeButtonCorner: settingCloseCorner.value }));
settingContextMenus.addEventListener('change', () => updateSetting({ showContextMenus: settingContextMenus.checked }));
settingAdhocUa.addEventListener('click', () => updateSetting({ defaultAdhocUa: toggledMode(settingAdhocUa.dataset.mode) }));
settingAdhocFit.addEventListener('change', () => updateSetting({ defaultAdhocFit: settingAdhocFit.checked }));

const maintenanceStatus = document.getElementById('maintenance-status');
function showMaintenanceStatus(message, isError = false) {
  maintenanceStatus.textContent = message;
  maintenanceStatus.className = isError ? 'error' : 'muted';
  maintenanceStatus.hidden = !message;
}

document.getElementById('export-data').addEventListener('click', () => {
  const data = { version: 1, sites, pairs };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sidesites-backup.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showMaintenanceStatus(`Exported ${sites.length} site(s) and ${pairs.length} pair(s).`);
});

const importFile = document.getElementById('import-file');
document.getElementById('import-data').addEventListener('click', () => {
  importFile.value = '';
  importFile.click();
});

importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || !Array.isArray(parsed.sites)) {
      throw new Error('File must contain a "sites" array.');
    }
    const nextSites = [];
    for (const raw of parsed.sites) {
      const url = normalizeUrl(raw?.url);
      if (!url || unsupportedReason(url)) continue;
      nextSites.push({
        id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
        title: String(raw.title ?? '').trim() || hostnameOf(url),
        url,
        userAgent: raw.userAgent === UA_MOBILE ? UA_MOBILE : UA_DESKTOP,
        fit: Boolean(raw.fit),
      });
    }
    const siteById = new Map(nextSites.map((s) => [s.id, s]));
    const nextPairs = [];
    if (Array.isArray(parsed.pairs)) {
      for (const raw of parsed.pairs) {
        const top = siteById.get(raw?.top?.id);
        const bottom = siteById.get(raw?.bottom?.id);
        if (!top || !bottom) continue;
        nextPairs.push({
          id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
          top: toPayload(top),
          bottom: toPayload(bottom),
        });
      }
    }
    sites = nextSites;
    pairs = nextPairs;
    await Promise.all([saveSites(sites), savePairs(pairs)]);
    render();
    renderPairs();
    showMaintenanceStatus(`Imported ${sites.length} site(s) and ${pairs.length} pair(s).`);
  } catch (err) {
    showMaintenanceStatus(`Import failed: ${err?.message || 'invalid JSON file.'}`, true);
  }
});

document.getElementById('reset-fit').addEventListener('click', async () => {
  await chrome.storage.local.remove(SITE_FIT_KEY);
  showMaintenanceStatus('Cleared remembered Fit widths.');
});

for (const id of ['shortcuts', 'shortcuts-settings']) {
  document.getElementById(id)?.addEventListener('click', (event) => {
    event.preventDefault();
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  });
}

// Pick up changes made elsewhere (another settings tab, or sync from another device).
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') {
    if (changes[REMEMBER_SPLIT_PANE_KEY]) {
      rememberSplitBox.checked = Boolean(changes[REMEMBER_SPLIT_PANE_KEY].newValue);
    }
    if (changes[SETTINGS_KEY]) {
      settings = { ...DEFAULT_SETTINGS, ...(changes[SETTINGS_KEY].newValue ?? {}) };
      renderSettings();
    }
    return;
  }
  if (area !== 'sync') return;
  if (changes[SITES_KEY]) {
    const incoming = changes[SITES_KEY].newValue ?? [];
    if (JSON.stringify(incoming) !== JSON.stringify(sites)) {
      sites = incoming;
      render();
      renderPairs();
    }
  }
  if (changes[PAIRS_KEY]) {
    const incoming = changes[PAIRS_KEY].newValue ?? [];
    if (JSON.stringify(incoming) !== JSON.stringify(pairs)) {
      pairs = incoming;
      renderPairs();
    }
  }
});

render();
renderPairs();
renderSettings();
