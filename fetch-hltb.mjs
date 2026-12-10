// Scrapes HowLongToBeat game pages for the ids in the Google Sheet -> hltb.json
// Usage: node fetch-hltb.mjs   (only fetches ids missing from hltb.json; --force refetches all)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const SHEET = '1JEI1dxbdv_UhdBHqfJu8O17i0SkJZv4L1kQN0LKk4yU';
const force = process.argv.includes('--force');
const cache = fs.existsSync('hltb.json') ? JSON.parse(fs.readFileSync('hltb.json', 'utf8')) : {};

const csv = await (await fetch(`https://docs.google.com/spreadsheets/d/${SHEET}/gviz/tq?tqx=out:csv`)).text();
const ids = [...new Set([...csv.matchAll(/howlongtobeat\.com\/game\/(\d+)/g)].map(m => m[1]))];
let failed = 0;
const hrs = s => (s ? Math.round((s / 3600) * 10) / 10 : null);

for (const id of ids) {
  if (cache[id] && !force) continue;
  // curl gets the real page where Node's fetch gets a challenge page
  const html = execFileSync('curl', ['-sL', '-A', 'Mozilla/5.0', `https://howlongtobeat.com/game/${id}`], { encoding: 'utf8', maxBuffer: 20e6 });
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  if (!m) { console.error(id, 'no data (blocked?)'); failed++; continue; }
  const g = JSON.parse(m[1]).props.pageProps.game.data.game[0];
  cache[id] = {
    name: g.game_name,
    image: `https://howlongtobeat.com/games/${g.game_image}`,
    main: hrs(g.comp_main), extra: hrs(g.comp_plus), full: hrs(g.comp_100), all: hrs(g.comp_all),
  };
  console.log(id, cache[id].name, cache[id].main, cache[id].image);
  await new Promise(r => setTimeout(r, 500));
}
fs.writeFileSync('hltb.json', JSON.stringify(cache, null, 2));
if (failed) process.exit(1);
