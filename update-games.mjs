// Adds cover + playtime for new games in the Google Sheet to hltb.json using the RAWG API.
// Existing entries (the original HowLongToBeat data) are left untouched.
// Usage: RAWG_KEY=xxxx node update-games.mjs
import fs from 'node:fs';
const SHEET = '1JEI1dxbdv_UhdBHqfJu8O17i0SkJZv4L1kQN0LKk4yU';
const KEY = process.env.RAWG_KEY;
if (!KEY) { console.error('RAWG_KEY is not set'); process.exit(1); }
const cache = fs.existsSync('hltb.json') ? JSON.parse(fs.readFileSync('hltb.json', 'utf8')) : {};

function parseCSV(t) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

const csv = await (await fetch(`https://docs.google.com/spreadsheets/d/${SHEET}/gviz/tq?tqx=out:csv`)).text();
let failed = 0;
for (const r of parseCSV(csv).slice(1)) {
  const id = (r[1] || '').match(/game\/(\d+)/)?.[1];
  const name = (r[3] || '').trim();
  if (!id || cache[id]) continue;
  if (!name) { console.error(id, 'no game name in sheet'); failed++; continue; }
  const url = `https://api.rawg.io/api/games?key=${KEY}&search=${encodeURIComponent(name)}&page_size=1`;
  const res = await fetch(url);
  if (!res.ok) { console.error(name, 'RAWG error', res.status); failed++; continue; }
  const g = (await res.json()).results?.[0];
  if (!g) { console.error(name, 'not found on RAWG'); failed++; continue; }
  cache[id] = { name: g.name, image: g.background_image, main: g.playtime || null, full: null, source: 'rawg' };
  console.log(id, '->', g.name, g.playtime);
}
fs.writeFileSync('hltb.json', JSON.stringify(cache, null, 2));
if (failed) process.exit(1);
