// Scrapes HowLongToBeat game pages for the ids in the Google Sheet -> hltb.json
// Usage: node fetch-hltb.mjs   (only fetches ids missing from hltb.json; --force refetches all)
import fs from 'node:fs';
const SHEET = '1JEI1dxbdv_UhdBHqfJu8O17i0SkJZv4L1kQN0LKk4yU';
const force = process.argv.includes('--force');
const cache = fs.existsSync('hltb.json') ? JSON.parse(fs.readFileSync('hltb.json', 'utf8')) : {};

const csv = await (await fetch(`https://docs.google.com/spreadsheets/d/${SHEET}/gviz/tq?tqx=out:csv`)).text();
const ids = [...new Set([...csv.matchAll(/howlongtobeat\.com\/game\/(\d+)/g)].map(m => m[1]))];
const hrs = s => (s ? Math.round((s / 3600) * 10) / 10 : null);

for (const id of ids) {
  if (cache[id] && !force) continue;
  const res = await fetch(`https://howlongtobeat.com/game/${id}`, { headers: { 'user-agent': 'Mozilla/5.0' } });
  const html = await res.text();
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  if (!m) { console.warn(id, 'no data, status', res.status); continue; }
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
