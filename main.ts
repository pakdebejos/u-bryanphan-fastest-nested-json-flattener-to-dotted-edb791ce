import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
// Flatten nested JSON objects into dotted-column CSV, least CPU wins.
// Columns are every flattened name, sorted by JS default string order.
// Arrays stay compact JSON text; null and missing fields are empty cells.
// Fields are quoted only for comma, quote, LF or CR; quotes are doubled.
// Every line ends with LF, including the header and the last row.
let inPath, outPath;
if (process.argv[2]) { inPath = process.argv[2]; outPath = process.argv[3]; }
else { const n = readdirSync('/input')[0]; inPath = '/input/' + n; outPath = '/output/' + n.replace(/\.in$/, '') + '.out'; }
const rows = JSON.parse(readFileSync(inPath, 'utf8'));

// Variant C: column index in a null-prototype map, sparse per-row cells.
// Each row stores flat [columnIndex, formattedCell, ...] pairs discovered
// in one pass; after sorting, indices are remapped to header positions
// and each row is placed into a sparse array (holes join as empty)
// and appended to the output string piece by piece.
// Quoting is decided by a regex scan; inner quotes are doubled only
// when the field actually contains one.
const NEED = /[",\n\r]/;
function fmt(v) {
  if (v === null) return '';
  const t = typeof v;
  if (t === 'string') {
    if (!NEED.test(v)) return v;
    return v.indexOf('"') < 0 ? '"' + v + '"' : '"' + v.replaceAll('"', '""') + '"';
  }
  if (t === 'object') {
    const s = JSON.stringify(v);
    if (!NEED.test(s)) return s;
    return s.indexOf('"') < 0 ? '"' + s + '"' : '"' + s.replaceAll('"', '""') + '"';
  }
  return String(v);
}
const colIndex = Object.create(null);
const colNames = [];
function walk(obj, prefix, cells) {
  for (const k in obj) {
    const v = obj[k];
    const key = prefix ? prefix + '.' + k : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) walk(v, key, cells);
    else {
      let idx = colIndex[key];
      if (idx === undefined) { idx = colNames.length; colIndex[key] = idx; colNames.push(key); }
      cells.push(idx, fmt(v));
    }
  }
}
const flat = new Array(rows.length);
for (let i = 0; i < rows.length; i++) { const cells = []; walk(rows[i], '', cells); flat[i] = cells; }
const sorted = colNames.slice().sort();
const remap = new Int32Array(colNames.length);
const header = new Array(colNames.length);
for (let j = 0; j < sorted.length; j++) {
  remap[colIndex[sorted[j]]] = j;
  const c = sorted[j];
  header[j] = NEED.test(c) ? '"' + c.replaceAll('"', '""') + '"' : c;
}
let out = header.join(',') + '\n';
const n = colNames.length;
for (let i = 0; i < rows.length; i++) {
  const cells = flat[i];
  const row = new Array(n);
  for (let j = 0; j < cells.length; j += 2) row[remap[cells[j]]] = cells[j + 1];
  out += row.join(',') + '\n';
}
writeFileSync(outPath, out);
