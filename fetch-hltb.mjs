// Only fetch missing games by default. --force refreshes all; --probe tests one without writing.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const SHEET = '1JEI1dxbdv_UhdBHqfJu8O17i0SkJZv4L1kQN0LKk4yU';
const force = process.argv.includes('--force');
const probe = process.argv.includes('--probe');
const cache = fs.existsSync('hltb.json') ? JSON.parse(fs.readFileSync('hltb.json', 'utf8')) : {};

const response = await fetch(`https://docs.google.com/spreadsheets/d/${SHEET}/gviz/tq?tqx=out:csv`, {
  signal: AbortSignal.timeout(20000),
});
if (!response.ok) throw new Error(`Sheet returned HTTP ${response.status}`);
const csv = await response.text();
if (!csv.includes(',') || csv.trimStart().startsWith('<')) throw new Error('Invalid sheet response');
const ids = [...new Set([...csv.matchAll(/howlongtobeat\.com\/game\/(\d+)/gi)].map(m => m[1]))];
const pending = probe ? ids.slice(0, 1) : ids.filter(id => force || !cache[id]);
console.log(`${ids.length} distinct games, ${pending.length} to fetch.`);
const hrs = s => (s ? Math.round((s / 3600) * 10) / 10 : null);

function fetchGame(id) {
  const html = execFileSync('curl', [
    '-fsSL', '--max-time', '20', '-A', 'Mozilla/5.0', `https://howlongtobeat.com/game/${id}`,
  ], { encoding: 'utf8', maxBuffer: 20e6 });
  const data = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  if (!data) throw new Error('No game data in response');
  const g = JSON.parse(data[1]).props.pageProps.game.data.game[0];
  if (!g?.game_name) throw new Error('Missing game name');
  return {
    name: g.game_name,
    image: g.game_image ? `https://howlongtobeat.com/games/${g.game_image}` : null,
    main: hrs(g.comp_main), extra: hrs(g.comp_plus), full: hrs(g.comp_100), all: hrs(g.comp_all),
  };
}

let updated = 0;
for (const id of pending) {
  try {
    cache[id] = fetchGame(id);
    updated++;
    console.log('Fetched game', id);
  } catch (error) {
    console.error(`Game ${id}: ${error.message}`);
  }
  await new Promise(resolve => setTimeout(resolve, 500));
}
if (!probe && updated) fs.writeFileSync('hltb.json', JSON.stringify(cache, null, 2));
if (updated < pending.length || (probe && !updated)) process.exitCode = 1;
