'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {makeRow, summarize, formatSize, filterRows, sortRows, csvText, csvHeader, csvRow} = require('../core.js');

const select = (rows, view) => filterRows(sortRows(rows, view), view);
const fixture = (name, size, lastModified, type = '', webkitRelativePath = '') =>
  ({name, size, lastModified, type, webkitRelativePath});
const files = [
  fixture('clip10.MOV', 100, 0, '', 'Shoot/Day 2/clip10.MOV'),
  fixture('clip2.mov', 20, 500, 'video/quicktime', 'Shoot/Day 1/clip2.mov'),
  fixture('Café.CR3', 4000, 200, '', 'Shoot/Day 1/Café.CR3'),
  fixture('mix.WAV', 1010, 100),
  fixture('.project', 0, NaN)
];
const rows = files.map((file, id) => makeRow(file, id));
const ids = result => result.map(row => row.id);

test('keeps relative paths, uses bare names for individual files, and accepts dropped paths', () => {
  assert.equal(rows[0].path, 'Shoot/Day 2/clip10.MOV');
  assert.equal(rows[3].path, 'mix.WAV');
  assert.equal(makeRow(files[3], 6, 'Sound/mix.WAV').path, 'Sound/mix.WAV');
  assert.equal(rows[4].ext, '');
});

test('reads only metadata and retains no file object or file methods', () => {
  const input = {...files[0], get contents() { throw Error('content accessed'); }};
  const row = makeRow(input, 0);
  assert.deepEqual(row, rows[0]);
  assert(!Object.values(row).includes(input));
});

test('prefers a media MIME type, falls back to extension, and handles odd filenames', () => {
  assert.deepEqual(rows.map(r => r.kind), ['Video', 'Video', 'Image', 'Audio', 'Other']);
  assert.equal(makeRow(fixture('example.MP4', 1, 2, 'audio/mp4'), 1).kind, 'Audio');
  assert.equal(makeRow(fixture('FRAME.r3D', 1, 2, 'application/octet-stream'), 1).kind, 'Video');
  assert.equal(makeRow(fixture('noext', 0, 1, 'image/png'), 1).kind, 'Image');
  for (const name of ['file.constructor', 'file.__proto__', 'movie.', '.wav']) {
    assert.equal(makeRow(fixture(name, 1), 1).kind, 'Other');
  }
});

test('rejects invalid metadata and tolerates missing, invalid or epoch dates', () => {
  for (const size of [-1, undefined, Infinity, 3.14, 2 ** 53]) {
    assert.throws(() => makeRow(fixture('x', size), 0), TypeError);
  }
  assert.throws(() => makeRow(fixture('', 1), 0), TypeError);
  for (const timestamp of [NaN, 1e30, undefined, null]) {
    const row = makeRow(fixture('x', 1, timestamp), 0);
    assert.equal(row.modified, null);
    assert(csvRow(row).endsWith(',""\r\n'));
  }
  assert.equal(rows[0].modified, 0);
});

test('summarizes bytes, case-insensitive formats and category totals', () => {
  assert.deepEqual(summarize(rows), {
    bytes: 5130, counts: {Video: 2, Image: 1, Audio: 1, Other: 1}, formats: ['', 'cr3', 'mov', 'wav']
  });
  assert.equal(summarize([]).bytes, 0);
  assert.equal(summarize([rows[3], rows[3]]).counts.Audio, 2);
});

test('formats decimal units, including zero and large media', () => {
  assert.deepEqual([0, 999, 1000, 1250, 1245678, 5e9, 4e12].map(formatSize),
    ['0 B', '999 B', '1 KB', '1.25 KB', '1.25 MB', '5 GB', '4 TB']);
});

test('combines normalized path search, type and extension, including no extension', () => {
  assert.deepEqual(ids(select(rows, {query: ' DAY 1/', kind: 'Video', ext: 'mov'})), [1]);
  assert.deepEqual(ids(select(rows, {query: 'cafe\u0301'})), [2]);
  assert.deepEqual(ids(select(rows, {ext: ''})), [4]);
  assert.deepEqual(select(rows, {ext: 'wav', kind: 'Image'}), []);
});

test('natural name order, stable ties, path and type sorting preserve source order', () => {
  const result = ids(select(rows));
  assert(result.indexOf(1) < result.indexOf(0));
  assert.deepEqual(ids(select(rows, {sort: 'name', desc: true})), result.reverse());
  assert.deepEqual(ids(select(rows.slice(0, 2), {sort: 'path'})), [1, 0]);
  assert.deepEqual(ids(select(rows, {sort: 'kind'})), [3, 2, 4, 1, 0]);
  assert.deepEqual(ids(select([{...rows[0], id: 10}, rows[0]], {desc: true})), [0, 10]);
  assert.deepEqual(ids(rows), [0, 1, 2, 3, 4]);
});

test('sorts numbers and timestamps numerically, with unknown dates last either way', () => {
  assert.deepEqual(ids(select(rows, {sort: 'size'})), [4, 1, 0, 3, 2]);
  assert.deepEqual(ids(select(rows, {sort: 'modified'})), [0, 3, 2, 1, 4]);
  assert.deepEqual(ids(select(rows, {sort: 'modified', desc: true})), [1, 2, 3, 0, 4]);
});

test('CSV has UTF-8 BOM, CRLF, UTC, integer bytes and escaped separators', () => {
  assert(csvHeader.startsWith('\uFEFFName,Relative path,'));
  assert(csvHeader.endsWith('\r\n'));
  assert.equal(csvRow(rows[0]), '"clip10.MOV","Shoot/Day 2/clip10.MOV","Video","mov","",100,"1970-01-01T00:00:00.000Z"\r\n');
  assert.equal(csvText('a,"b"\r\nc'), '"a,""b""\r\nc"');
  assert.equal(csvText('Café 💿'), '"Café 💿"');
});

test('CSV guards formula triggers, full-width forms, controls and invisible prefixes', () => {
  for (const lead of ['=', '+', '-', '@', '＝', '＋', '－', '＠', '\t', '\r', '\n']) {
    for (const pad of ['', '  ', '\uFEFF', '\u200B', '\u0000 ', '\u202E']) {
      const text = pad + lead + '1';
      assert.equal(csvText(text), '"' + "'" + text + '"');
    }
  }
  assert.equal(csvText('take-2+3.mov'), '"take-2+3.mov"');
  assert.equal(csvText('",=7'), '""",=7"');
});

test('CSV protects all untrusted columns independently', () => {
  const row = makeRow(fixture('=name.+x', 1, 0, '@mime', '-dir/=name.+x'), 3);
  assert(csvRow(row).startsWith(`"'=name.+x","'-dir/=name.+x","Other","'+x","'@mime",1,`));
});

test('50,000 synthetic rows retain counts, filters and order across page boundaries', () => {
  const many = Array.from({length: 50000}, (_, i) => makeRow(fixture('frame' + i + (i % 2 ? '.png' : '.mov'), i, i), i));
  assert.equal(summarize(many).bytes, 1249975000);
  const images = select(many, {kind: 'Image', sort: 'size', desc: true});
  assert.equal(images.length, 25000);
  assert.equal(images[50].name, 'frame49899.png');
  assert.equal(images.at(-1).size, 1);
});
