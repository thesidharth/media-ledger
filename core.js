/* Pure inventory operations. Classic scripts also work on file:// origins. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Ledger = factory();
})(globalThis, function () {
  'use strict';

  const kinds = ['Video', 'Image', 'Audio', 'Other'];
  const byExtension = new Map();
  const groups = {
    Video: '3g2 3gp ari arx asf avi braw cine crm dv flv h264 h265 hevc insv lrv m2t m2ts m4v mkv mov mp4 mpeg mpg mts mxf ogv r3d rm ts vob webm wmv',
    Image: '3fr ai arw avif bmp cr2 cr3 crw dng erf exr gif heic heif ico iiq jpeg jpg jpe jxl nef nrw orf pef png psb psd raf raw rw2 sr2 srf svg tif tiff webp x3f',
    Audio: 'aac ac3 aif aiff alac amr ape au bwf caf flac m4a m4b mid midi mp2 mp3 oga ogg opus pcm wav wave wma'
  };
  for (const [kind, extensions] of Object.entries(groups)) {
    for (const ext of extensions.split(' ')) byExtension.set(ext, kind);
  }
  const mimeKinds = new Map([['video', 'Video'], ['audio', 'Audio'], ['image', 'Image']]);
  const collator = new Intl.Collator('en', {numeric: true, sensitivity: 'base'});
  const fold = text => text.normalize('NFC').toLowerCase();

  function makeRow(file, id, droppedPath) {
    const {name, type, size, lastModified} = file;
    if (typeof name !== 'string' || !name || !Number.isSafeInteger(size) || size < 0) {
      throw new TypeError('Missing file metadata');
    }
    const path = droppedPath || file.webkitRelativePath || name;
    const dot = name.lastIndexOf('.');
    const ext = dot > 0 ? fold(name.slice(dot + 1)) : '';
    const mime = typeof type === 'string' ? type.toLowerCase() : '';
    const kind = mimeKinds.get(mime.split('/')[0]) || byExtension.get(ext) || 'Other';
    const modified = Number.isFinite(lastModified) && Number.isFinite(new Date(lastModified).getTime())
      ? lastModified : null;
    return {id, name, path, kind, ext, mime, size, modified, search: fold(path)};
  }

  function formatSize(bytes) {
    if (bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'];
    let i = 0;
    while (bytes >= 1000 && i < units.length - 1) { bytes /= 1000; i++; }
    return Number(bytes.toFixed(i === 0 ? 0 : 2)) + ' ' + units[i];
  }

  function summarize(rows) {
    const counts = {Video: 0, Image: 0, Audio: 0, Other: 0};
    const formats = new Set();
    let bytes = 0;
    for (const row of rows) {
      counts[row.kind]++;
      bytes += row.size;
      formats.add(row.ext);
    }
    return {bytes, counts, formats: Array.from(formats).sort(collator.compare)};
  }

  function filterRows(rows, {query = '', kind = '', ext = null} = {}) {
    const needle = fold(query.trim());
    if (!needle && !kind && ext === null) return rows;
    return rows.filter(row => (!kind || row.kind === kind) &&
      (ext === null || row.ext === ext) && row.search.includes(needle));
  }

  function sortRows(rows, {sort = 'name', desc = false} = {}) {
    const sign = desc ? -1 : 1;
    return rows.slice().sort((a, b) => {
      let delta;
      if (sort === 'modified' || sort === 'size') {
        if (a[sort] === null || b[sort] === null) {
          return Number(a[sort] === null) - Number(b[sort] === null) || a.id - b.id;
        }
        delta = a[sort] - b[sort];
      } else if (sort === 'kind') {
        delta = collator.compare(a.kind, b.kind) || collator.compare(a.ext, b.ext);
      } else {
        delta = collator.compare(a[sort], b[sort]);
      }
      return sign * (delta || collator.compare(a.path, b.path)) || a.id - b.id;
    });
  }

  // Escape the entire field, including embedded separators and line breaks.
  // Guard text even when a spreadsheet strips leading whitespace or controls.
  function csvText(value) {
    let text = String(value);
    if (/^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋－＠\t\r\n]/u.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  const csvHeader = '\uFEFFName,Relative path,Type,Extension,MIME type,Size (bytes),Modified (UTC)\r\n';
  function csvRow(row) {
    const date = row.modified === null ? '' : new Date(row.modified).toISOString();
    return [row.name, row.path, row.kind, row.ext, row.mime].map(csvText).join(',') +
      ',' + row.size + ',' + csvText(date) + '\r\n';
  }

  return {kinds, makeRow, formatSize, summarize, filterRows, sortRows, csvText, csvHeader, csvRow};
});
