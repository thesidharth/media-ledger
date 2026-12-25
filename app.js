(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const {kinds, makeRow, formatSize, summarize, filterRows, sortRows, csvHeader, csvRow} = Ledger;
  const pageSize = 50;
  const columns = [...document.querySelectorAll('th')];
  const number = new Intl.NumberFormat('en-US');
  const date = new Intl.DateTimeFormat('en-US', {dateStyle: 'medium', timeStyle: 'short'});
  const defaults = () => ({query: '', ext: null, kind: '', sort: 'name', desc: false});
  let view = defaults(), rows = [], matches = [], totals = summarize(rows);
  let sorted = [], sortKey = '';
  let nextId = 0, page = 0, job = null, debounce;
  const folderOK = 'webkitdirectory' in $('folders');
  const delay = () => new Promise(resolve => setTimeout(resolve, 0));
  const countText = n => number.format(n) + (n === 1 ? ' file' : ' files');
  const categoryButtons = new Map();

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function tile(kind) {
    const icon = node('span', '', 'tile ' + kind);
    // Only internal symbol names from the fixed kinds list are used here.
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '#' + kind);
    svg.append(use);
    icon.append(svg);
    return icon;
  }
  for (const kind of kinds) {
    const button = node('button', '', 'metric');
    const label = node('div', ({Video: 'Videos', Image: 'Images', Audio: 'Audio', Other: 'Other'})[kind]);
    label.append(node('strong', '0'));
    button.append(tile(kind), label);
    button.title = 'Toggle ' + kind.toLowerCase() + ' filter';
    button.addEventListener('click', () => {
      view.kind = view.kind === kind ? '' : kind;
      refresh();
    });
    categoryButtons.set(kind, button);
    $('stats').append(button);
  }

  function updateTotals() {
    sortKey = '';
    totals = summarize(rows);
    $('count').textContent = number.format(rows.length);
    $('bytes').textContent = formatSize(totals.bytes);
    $('bytes').title = number.format(totals.bytes) + ' bytes';
    for (const [kind, button] of categoryButtons) {
      button.disabled = !rows.length;
      button.querySelector('strong').textContent = number.format(totals.counts[kind]);
    }
    const options = document.createDocumentFragment();
    options.append(new Option('All formats', ''));
    for (const ext of totals.formats) {
      options.append(new Option(ext ? '.' + ext : 'No extension', ext));
    }
    $('format').replaceChildren(options);
    $('format').selectedIndex = view.ext === null ? 0 : totals.formats.indexOf(view.ext) + 1;
    document.body.classList.toggle('compact', rows.length > 0);
    $('prompt').textContent = rows.length ? 'Drop more files or folders here' : 'Drop files or folders here';
  }

  function renderPage() {
    const start = page * pageSize, stop = Math.min(start + pageSize, matches.length);
    const fragment = document.createDocumentFragment();
    for (let i = start; i < stop; i++) {
      const row = matches[i];
      const tr = node('tr');
      const name = node('div', '', 'filename');
      name.append(tile(row.kind), node('bdi', row.name));
      tr.insertCell().append(name);
      tr.insertCell().append(node('bdi', row.path));
      const type = tr.insertCell();
      type.append(node('span', row.kind, 'badge ' + row.kind));
      type.title = row.mime || 'MIME type unavailable';
      const size = tr.insertCell();
      size.textContent = formatSize(row.size);
      size.title = number.format(row.size) + ' bytes';
      const modified = tr.insertCell();
      modified.textContent = row.modified === null ? 'Unknown' : date.format(row.modified);
      if (row.modified !== null) modified.title = new Date(row.modified).toISOString();
      fragment.append(tr);
    }
    $('rows').replaceChildren(fragment);
    $('pages').hidden = matches.length <= pageSize;
    $('range').textContent = number.format(start + 1) + '–' + number.format(stop) + ' of ' + number.format(matches.length);
    $('prev').disabled = page === 0;
    $('next').disabled = stop >= matches.length;
    $('empty').hidden = matches.length > 0;
    $('empty').querySelector('span').textContent = rows.length ? 'No matches. Try resetting the view.' : 'No files added yet';
  }

  function controls() {
    $('choose').disabled = $('directory').disabled = !!job;
    $('clear').disabled = !rows.length || !!job;
    $('export').disabled = !matches.length || !!job;
    $('export').title = 'Export ' + countText(matches.length) + ' across all matching pages';
    $('progress').hidden = !job;
  }
  function refresh() {
    clearTimeout(debounce);
    view.query = $('query').value;
    // Reuse the ordered list while searching and changing filters.
    const key = view.sort + view.desc;
    if (sortKey !== key) {
      sorted = sortRows(rows, view);
      sortKey = key;
    }
    matches = filterRows(sorted, view);
    page = 0;
    for (const [kind, button] of categoryButtons) {
      button.setAttribute('aria-pressed', view.kind === kind);
    }
    const filtered = !!(view.query.trim() || view.kind || view.ext !== null);
    $('reset').hidden = !filtered && view.sort === 'name' && !view.desc;
    $('showing').textContent = filtered
      ? number.format(matches.length) + ' of ' + countText(rows.length) + ' · ' +
        formatSize(matches.reduce((sum, row) => sum + row.size, 0))
      : countText(rows.length);
    for (const th of columns) {
      const active = th.dataset.sort === view.sort;
      if (active) th.setAttribute('aria-sort', view.desc ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
      th.querySelector('use').setAttribute('href', active ? '#arrow' : '#sort');
    }
    $('sortBy').value = view.sort + (view.desc ? '-' : '+');
    renderPage();
    controls();
  }
  function resetView() {
    view = defaults();
    $('query').value = '';
    $('format').selectedIndex = 0;
    refresh();
  }
  for (const th of columns) {
    const key = th.dataset.sort;
    th.setAttribute('aria-label', th.textContent.trim());
    for (const dir of ['+', '-']) {
      $('sortBy').add(new Option(th.textContent.trim() + (dir === '+' ? ' ↑' : ' ↓'), key + dir));
    }
    th.querySelector('button').onclick = () => {
      view.desc = view.sort === key ? !view.desc : false;
      view.sort = key;
      refresh();
    };
  }
  $('sortBy').onchange = event => {
    view.sort = event.target.value.slice(0, -1);
    view.desc = event.target.value.endsWith('-');
    refresh();
  };
  $('query').oninput = () => {
    clearTimeout(debounce);
    debounce = setTimeout(refresh, 130);
  };
  $('format').onchange = event => {
    view.ext = event.target.selectedIndex ? event.target.value : null;
    refresh();
  };
  $('reset').onclick = () => { resetView(); $('query').focus(); };
  for (const [id, step] of [['prev', -1], ['next', 1]]) {
    $(id).onclick = () => {
      page += step;
      renderPage();
      $('query').focus({preventScroll: true});
      document.querySelector('.results').scrollIntoView({block: 'start'});
    };
  }
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey ||
        event.target.matches('input,select') || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    $('query').focus();
  });
  $('guide').onclick = () => $('instructions').showModal();
  $('instructions').querySelector('button').onclick = () => $('instructions').close();
  $('clear').onclick = () => {
    $('warning').textContent = 'Remove ' + countText(rows.length) + ' from this list, including hidden results? Your original files will stay on your device.';
    $('confirmation').showModal();
  };
  $('keep').onclick = () => $('confirmation').close();
  $('confirm').onclick = () => {
    $('confirmation').close();
    rows = [];
    nextId = 0;
    $('notice').hidden = true;
    $('message').textContent = '';
    updateTotals();
    resetView();
    $('choose').focus();
  };

  function warn(text, advisory = false) {
    $('notice').classList.toggle('advisory', advisory);
    $('notice').hidden = false;
    $('message').textContent = text;
  }
  $('dismiss').onclick = () => { $('notice').hidden = true; };
  function start(text) {
    $('notice').hidden = true;
    job = {cancelled: false, skipped: 0};
    $('status').textContent = text;
    controls();
    return job;
  }
  $('cancel').onclick = () => {
    if (job) job.cancelled = true;
    job = null;
    controls();
    $('choose').focus();
  };
  function finish(task) {
    if (job !== task) return;
    const restoreFocus = document.activeElement === $('cancel');
    job = null;
    controls();
    if (restoreFocus) $('choose').focus();
  }

  // File references are transient. Commit a batch only after reading all its entries.
  async function importItems(source) {
    if (job) return;
    const task = start('Reading file details…');
    const pending = [];
    const progress = () => { $('status').textContent = 'Reading file details… ' + countText(pending.length); };
    try {
      await delay();
      let previous = performance.now();
      for await (const {file, path} of source(task)) {
        if (task.cancelled) return;
        try { pending.push(makeRow(file, nextId++, path)); }
        catch { task.skipped++; }
        if (performance.now() - previous > 30) {
          progress();
          await delay();
          previous = performance.now();
        }
      }
      if (task.cancelled) return;
      if (pending.length) {
        rows = rows.concat(pending);
        updateTotals();
        refresh();
      }
      if (task.skipped) {
        warn('Added ' + countText(pending.length) + '. Could not read ' + number.format(task.skipped) +
          (task.skipped === 1 ? ' item.' : ' items.') + ' Try the file or folder picker.');
      } else if (!pending.length) {
        warn('No files found. For a dropped folder, try Choose folder instead.');
      } else if (task.droppedFolder) {
        warn('Some browsers skip files in dropped folders. Use Choose folder for the most complete list. Repeated selections add duplicates.', true);
      }
    } catch {
      if (!task.cancelled) warn('Could not finish reading the selection. Check access and try a smaller batch.');
    } finally { finish(task); }
  }
  $('choose').onclick = () => $('files').click();
  $('directory').onclick = () => {
    if (folderOK) $('folders').click();
    else warn('Folder selection is unavailable in this browser. Choose individual files instead.');
  };
  for (const input of [$('files'), $('folders')]) {
    input.onchange = () => {
      // Snapshot before clearing the control so reselecting a file fires change.
      const batch = Array.from(input.files);
      input.value = '';
      importItems(function* () {
        for (const file of batch) yield {file};
      });
    };
  }

  // Snapshot both APIs during the event. Some file:// origins expose an
  // older directory entry but fail when the browser tries to read it.
  function capture(item) {
    let entry, file, handle;
    try { entry = item.webkitGetAsEntry?.(); } catch {}
    try { file = item.getAsFile(); } catch {}
    if (!entry?.isFile) {
      try { handle = item.getAsFileSystemHandle?.().catch(() => null); } catch {}
    }
    return {entry, file, handle};
  }

  async function expandDirectory(queue, handle, entry, prefix, task) {
    const base = prefix + (handle || entry).name + '/';
    if (handle) {
      const initialLength = queue.length;
      try {
        for await (const child of handle.values()) {
          if (task.cancelled) return;
          queue.push({handle: child, prefix: base});
        }
        return;
      } catch (error) {
        if (!entry?.isDirectory) throw error;
        queue.length = initialLength;
      }
    }
    const reader = entry.createReader();
    while (!task.cancelled) {
      const children = await new Promise((ok, fail) => reader.readEntries(ok, fail));
      if (!children.length) return;
      for (const child of children) queue.push({entry: child, prefix: base});
    }
  }

  async function readItem(item, queue, task) {
    const {entry, file, prefix = ''} = item;
    const handle = await item.handle;
    if (handle?.kind === 'directory' || entry?.isDirectory) {
      task.droppedFolder = true;
      await expandDirectory(queue, handle, entry, prefix, task);
      return;
    }
    const result = file || (handle ? await handle.getFile() :
      await new Promise((ok, fail) => entry.file(ok, fail)));
    return {file: result, path: prefix + result.name};
  }

  async function* walk(items, task) {
    const queue = items.slice();
    while (queue.length && !task.cancelled) {
      const batch = queue.splice(-32);
      // Use separate child lists so a fallback never discards sibling entries.
      const groups = batch.map(() => []);
      const results = await Promise.allSettled(batch.map((item, i) => readItem(item, groups[i], task)));
      for (const [i, result] of results.entries()) {
        if (task.cancelled) return;
        for (const child of groups[i]) queue.push(child);
        if (result.status === 'rejected') task.skipped++;
        else if (result.value) yield result.value;
      }
    }
  }
  const isFiles = event => Array.from(event.dataTransfer.types).includes('Files');
  let depth = 0;
  document.addEventListener('dragenter', event => {
    if (!isFiles(event)) return;
    event.preventDefault();
    depth++;
    if (!job) $('drop').classList.add('drag');
  });
  document.addEventListener('dragover', event => {
    event.preventDefault();
    event.dataTransfer.dropEffect = job || !isFiles(event) ? 'none' : 'copy';
  });
  document.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (!depth) $('drop').classList.remove('drag');
  });
  document.addEventListener('drop', event => {
    event.preventDefault();
    depth = 0;
    $('drop').classList.remove('drag');
    if (job || document.querySelector('dialog[open]')) return;
    // Capture handles synchronously, before the drop event's data store closes.
    const data = event.dataTransfer;
    const items = [];
    for (const item of Array.from(data.items || [])) {
      if (item.kind !== 'file') continue;
      items.push(capture(item));
    }
    if (!items.length) for (const file of data.files) items.push({file});
    if (items.length) importItems(task => walk(items, task));
    else warn('Drop files from your device, or use the pickers.');
  });

  $('export').onclick = async () => {
    if (job) return;
    if (view.query !== $('query').value) refresh();
    const snapshot = matches;
    if (!snapshot.length) return;
    const task = start('Preparing CSV…');
    try {
      const parts = [csvHeader];
      for (let start = 0; start < snapshot.length; start += 2000) {
        parts.push(snapshot.slice(start, start + 2000).map(csvRow).join(''));
        if (snapshot.length > 2000) {
          $('status').textContent = 'Preparing CSV… ' + countText(Math.min(start + 2000, snapshot.length));
          await delay();
          if (task.cancelled) return;
        }
      }
      const url = URL.createObjectURL(new Blob(parts, {type: 'text/csv;charset=utf-8'}));
      const link = node('a');
      link.href = url;
      link.download = 'media-ledger-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch { warn('Could not prepare the CSV. Try filtering to fewer files.'); }
    finally { finish(task); }
  };
  updateTotals();
  resetView();
})();
