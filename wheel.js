// HowLongToBeat sometimes returns an HTML page instead of the cover.
const steamCovers = {
  5905: 235460, 8516: 3920, 9119: 6000, 10387: 206440,
  30385: 391540, 57514: 601150, 61882: 653530, 108941: 2186680
};

// A short impact with two damped resonances. Reuse the samples for every tick.
function makeWheelTick(audio) {
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * .026), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const t = i / audio.sampleRate;
    samples[i] = .192 * Math.sin(2 * Math.PI * 1250 * t) * Math.exp(-260 * t)
               + .12 * Math.sin(2 * Math.PI * 3210 * t) * Math.exp(-580 * t);
  }
  return buffer;
}

const historyKey = 'gamePicks.spinHistory';
let spinHistory = [];
let historyInMemory = false;

function readSpins() {
  if (historyInMemory) return spinHistory;
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey) || '[]');
    if (Array.isArray(saved)) spinHistory = saved.filter(item => item && typeof item.name === 'string');
  } catch { historyInMemory = true; }
  return spinHistory;
}

function recordSpin(game, count, duration) {
  const spins = readSpins();
  const { name, url, id, image } = game;
  spins.unshift({ name, url, id, image, count, duration, date: Date.now() });
  try {
    localStorage.setItem(historyKey, JSON.stringify(spins));
    historyInMemory = false;
  } catch { historyInMemory = true; }
}

function openPicker(gamesOnOpen) {
  const list = gamesOnOpen.slice();
  const dialog = document.getElementById('picker');
  const get = id => dialog.querySelector('#' + id);
  const canvas = dialog.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const spin = get('spin');
  const spinTime = get('spinTime');
  const settingsButton = get('openSettings');
  settingsButton.disabled = false;
  const randomTime = get('randomTime');
  const minTime = get('minTime'), maxTime = get('maxTime');
  const range = get('timeRange');
  settingsButton.onclick = () => {
    get('wheelSettings').showModal();
    (randomTime.checked ? minTime : spinTime).focus();
  };
  const timeKey = 'gamePicks.spinSeconds';
  const rangeKey = 'gamePicks.spinRange';
  const soundKey = 'gamePicks.tickSound';
  const sound = get('tickSound');
  try {
    sound.checked = localStorage.getItem(soundKey) !== 'off';
    const saved = localStorage.getItem(timeKey);
    if (Number(saved) >= Number(spinTime.min) && Number(saved) <= Number(spinTime.max)) spinTime.value = saved;
    const prefs = JSON.parse(localStorage.getItem(rangeKey));
    if (prefs && Number.isInteger(prefs.low) && Number.isInteger(prefs.high)
        && prefs.low >= 5 && prefs.high <= 60 && prefs.low < prefs.high) {
      minTime.value = prefs.low;
      maxTime.value = prefs.high;
      randomTime.checked = prefs.enabled === true;
    }
  } catch { /* Storage may be blocked. Keep the current selection. */ }
  function updateTime(event) {
    if (minTime.valueAsNumber >= maxTime.valueAsNumber) {
      if (event.target === minTime) minTime.value = maxTime.valueAsNumber - 1;
      else maxTime.value = minTime.valueAsNumber + 1;
    }
    const low = minTime.valueAsNumber, high = maxTime.valueAsNumber;
    const enabled = randomTime.checked;
    spinTime.hidden = enabled;
    range.hidden = !enabled;
    get('seconds').value = (enabled ? `${low}–${high}` : spinTime.value) + ' sec';
    for (const input of [spinTime, minTime, maxTime]) {
      input.setAttribute('aria-valuetext', input.value + ' seconds');
    }
    const fraction = value => (value - 5) / 55;
    const mid = fraction((low + high) / 2);
    range.style.setProperty('--low', fraction(low) * 100 + '%');
    range.style.setProperty('--high', fraction(high) * 100 + '%');
    // The thumb centers travel between 9px and the track width minus 9px.
    range.style.setProperty('--mid', `calc(${mid * 100}% + ${9 - 18 * mid}px)`);
    if (event) {
      try {
        localStorage.setItem(timeKey, spinTime.value);
        localStorage.setItem(rangeKey, JSON.stringify({ enabled, low, high }));
      } catch { /* Session only. */ }
    }
  }
  get('wheelSettings').oninput = event => {
    if (event.target !== sound) updateTime(event);
  };
  updateTime();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let step = 360 / list.length;
  let half = Math.PI / list.length;
  const radius = canvas.width / 2;
  const color = i => `hsl(${(i * 137 + 195) % 360} 45% 32%)`;
  let angle = 0, selected = -1, frame, rolling = false;
  let audio, tickBuffer;
  function enableAudio() {
    if (!sound.checked || list.length < 2 || !window.AudioContext) return;
    try {
      audio ??= new AudioContext({ latencyHint: 'interactive' });
      tickBuffer ??= makeWheelTick(audio);
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch { /* The wheel still works without an audio device. */ }
  }
  sound.onchange = () => {
    try { localStorage.setItem(soundKey, sound.checked ? 'on' : 'off'); } catch { /* Session only. */ }
  };

  // Draw each cover once, pointing outwards. Only the canvas transform animates.
  function paint(i, image) {
    ctx.save();
    ctx.translate(radius, radius);
    ctx.rotate(i * half * 2);
    ctx.beginPath();
    if (list.length > 1) ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, -Math.PI / 2 - half, -Math.PI / 2 + half);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = color(i);
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    const width = 2 * radius * Math.sin(Math.min(half, Math.PI / 2));
    const height = list.length === 1 ? 2 * radius : radius;
    if (image) {
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      ctx.drawImage(image, -w / 2, -radius + (height - h) / 2, w, h);
    } else {
      ctx.fillStyle = 'white';
      ctx.textAlign = 'center';
      ctx.font = 'bold 54px system-ui';
      const lines = [''];
      for (const word of list[i].name.split(' ')) {
        const line = (lines.at(-1) + ' ' + word).trim();
        if (lines.at(-1) && lines.length < 4 && ctx.measureText(line).width > width * .56) lines.push(word);
        else lines[lines.length - 1] = line;
      }
      lines.forEach((line, n) => ctx.fillText(line, 0, -radius * .68 + (n - (lines.length - 1) / 2) * 62, width * .56));
    }
    // Keep the divider narrower than the landing clearance at the rim.
    ctx.lineWidth = Math.min(14, 2 * half * radius * .016);
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.restore();
  }

  function createCover(game, i, forWheel = false) {
    const img = new Image();
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.style.backgroundColor = color(i);
    if (forWheel) img.onload = () => {
      const current = covers.indexOf(img);
      if (current >= 0) paint(current, img);
    };
    else img.loading = 'lazy';
    let steam = steamCovers[game.id];
    img.onerror = () => {
      if (steam) {
        img.src = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${steam}/library_600x900.jpg`;
        steam = null;
        return;
      }
      img.onload = img.onerror = null;
      const initials = game.name.split(/\s+/).slice(0, 3).map(w => w[0]).join('').toUpperCase();
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400">
        <path fill="#fff" opacity=".1" d="M0 280L300 40V140L0 380Z"/>
        <text x="150" y="225" text-anchor="middle" fill="white" font-family="sans-serif" font-weight="bold" font-size="80">${esc(initials)}</text></svg>`;
      img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
    };
    if (game.image) img.src = game.image;
    else img.onerror();
    return img;
  }

  const covers = list.map((game, i) => {
    paint(i);
    return createCover(game, i, true);
  });

  get('count').textContent = 'On the wheel · ' + list.length;
  get('entries').innerHTML = list.map((g, i) => `
    <div class="wheelEntry">
      <button class="previewGame" title="${esc(g.name)}"><small>${i + 1}</small>
        <span>${esc(g.name)}</span><small>${fmt(g.main)}</small>
      </button>
      <button class="removeGame" aria-label="Remove ${esc(g.name)} from wheel" title="Remove from wheel">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7"/>
        </svg>
      </button>
    </div>`).join('');
  const rows = Array.from(get('entries').children);
  rows.forEach((row, i) => {
    const cover = covers[i];
    const thumb = cover.cloneNode();
    row.querySelector('small').after(thumb);
    cover.addEventListener('load', () => thumb.src = cover.src);
    row.querySelector('.previewGame').onclick = () => {
      if (rolling) return;
      if (dialog.classList.contains('landed')) resetPreview();
      preview(rows.indexOf(row));
    };
    row.querySelector('.removeGame').onclick = () => removeGame(rows.indexOf(row));
  });

  function resetPreview() {
    dialog.classList.remove('landed');
    get('phase').textContent = 'Game preview';
    spin.textContent = 'Spin';
    idle();
  }

  function removeGame(index) {
    if (rolling || index < 0 || list.length <= 1) return;
    const current = list[selected];
    const [removed] = list.splice(index, 1);
    covers.splice(index, 1);
    rows.splice(index, 1)[0].remove();
    step = 360 / list.length;
    half = Math.PI / list.length;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    rows.forEach((row, i) => {
      row.querySelector('small').textContent = i + 1;
      row.classList.remove('active');
      const img = covers[i];
      paint(i, img.naturalWidth && !img.src.startsWith('data:') ? img : null);
    });
    const next = Math.min(index, list.length - 1);
    selected = -1;
    preview(current === removed ? next : list.indexOf(current));
    get('count').textContent = 'On the wheel · ' + list.length;
    get('winner').textContent = removed.name + ' removed from wheel.';
    resetPreview();
    rows[next].querySelector('.previewGame').focus({ preventScroll:true });
  }

  function preview(i) {
    if (selected === i) return;
    rows[selected]?.classList.remove('active');
    selected = i;
    rows[i].classList.add('active');
    const g = list[i];
    get('preview').innerHTML = `
      <h3>${esc(g.name)}</h3>
      <div class="facts">
        <div>${g.source === 'rawg' ? 'Avg. playtime' : 'Main story'} <b>${fmt(g.main)}</b></div>
        ${g.source === 'rawg' ? '' : `<div>Completionist <b>${fmt(g.full)}</b></div>`}
        <div>Added by <b>${esc(g.by || '—')}</b></div>
      </div>
      ${/^https?:\/\//i.test(g.url) ? `<a href="${esc(g.url)}" target="_blank" rel="noopener">View game ↗</a>` : ''}`;
    get('preview').querySelector('h3').after(covers[i]);
  }

  // Keep whole revolutions when counting dividers. Zero degrees is a slice center.
  const divider = degrees => Math.floor(degrees / step + .5);
  function rotate(degrees) {
    const crossed = divider(degrees) - divider(angle);
    angle = degrees;
    canvas.style.transform = `rotate(${angle % 360}deg)`;
    if (!rolling || !crossed || !sound.checked || !tickBuffer || audio.state !== 'running' ||
        motion.matches || document.hidden || !dialog.open) return;
    // Space out crossings on slow frames, without replaying a background tab's backlog.
    const count = Math.min(crossed, 6);
    for (let i = 0; i < count; i++) {
      const source = audio.createBufferSource();
      source.buffer = tickBuffer;
      source.connect(audio.destination);
      source.start(audio.currentTime + i * .006);
    }
  }

  function renderHistory() {
    const spins = readSpins();
    const storage = historyInMemory ? 'Available until you reload this page.' : 'Saved in this browser.';
    get('historyNote').textContent = spins.length
      ? `${spins.length} completed ${spins.length === 1 ? 'spin' : 'spins'} · ${storage}`
      : 'No spins yet. Spin the wheel to see your first game here.';
    const format = new Intl.DateTimeFormat(undefined, { dateStyle:'medium', timeStyle:'medium' });
    get('spinResults').innerHTML = spins.map((item, index) => {
      const title = /^https?:\/\//i.test(item.url)
        ? `<a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.name)} ↗</a>`
        : esc(item.name);
      const date = new Date(item.date);
      return `<li>
        <span class="number">#${spins.length - index}</span>
        <div><strong>${title}</strong>
          <small>${esc(item.count)} ${item.count === 1 ? 'game' : 'games'} · ${esc(item.duration)} sec</small>
        </div>
        <time>${Number.isFinite(date.getTime()) ? esc(format.format(date)) : ''}</time>
      </li>`;
    }).join('');
    // Older spins only have a URL. Look them up across the unfiltered catalog.
    const catalog = new Map(games.map(game => [game.url, game]));
    const loaded = new Map(list.map((game, i) => [game.url, covers[i]]));
    get('spinResults').querySelectorAll('.number').forEach((number, i) => {
      const item = spins[i];
      const cover = loaded.get(item.url);
      number.after(cover?.naturalWidth ? cover.cloneNode() : createCover(catalog.get(item.url) || item, i));
    });
  }

  const tabs = [get('wheelTab'), get('historyTab')];
  function showTab(active) {
    if (rolling) return;
    for (const tab of tabs) {
      const selected = tab === active;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      get(tab.getAttribute('aria-controls')).hidden = !selected;
    }
    dialog.scrollTop = 0;
    if (active === get('historyTab')) {
      cancelAnimationFrame(frame);
      renderHistory();
      get('historyPanel').scrollTop = 0;
    } else if (dialog.open) idle();
  }
  for (const tab of tabs) {
    tab.onclick = () => showTab(tab);
    tab.onkeydown = event => {
      if (rolling || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[1] : tabs.find(t => t !== tab);
      showTab(next);
      next.focus();
    };
  }

  function idle() {
    if (rolling) return;
    cancelAnimationFrame(frame);
    if (motion.matches || get('wheelPanel').hidden || dialog.classList.contains('landed')) return;
    const start = performance.now(), from = angle;
    function drift(now) {
      rotate(from + (now - start) * .006);
      frame = requestAnimationFrame(drift);
    }
    frame = requestAnimationFrame(drift);
  }

  spin.onclick = () => {
    if (rolling) return;
    enableAudio();
    angle %= 360;
    cancelAnimationFrame(frame);
    rolling = true;
    get('historyTab').disabled = true;
    settingsButton.disabled = true;
    spin.disabled = true;
    spin.textContent = '•••';
    dialog.classList.remove('landed');
    get('phase').textContent = 'Spinning…';
    get('winner').textContent = '';
    get('entries').inert = true;
    const pick = Math.floor(Math.random() * list.length);
    // Split 80% of stops evenly between the two edge bands (1–10% in).
    const roll = Math.random();
    const edgeRoll = 2 * Math.min(roll, 1 - roll);
    const gap = edgeRoll < .8
      ? .01 + .09 * (edgeRoll / .8) ** 2
      : .10 + .40 * ((edgeRoll - .8) / .2);
    const offset = (roll < .5 ? -1 : 1) * (.5 - gap) * step;
    // Near the entering edge, reserve the crossing for a short final push.
    const nudge = list.length > 1 && roll < .22 ? gap * step + Math.min(2, step * .04) : 0;
    const from = angle, target = (360 - pick * step + offset) % 360;
    const low = minTime.valueAsNumber;
    const duration = randomTime.checked
      ? low + Math.floor(Math.random() * (maxTime.valueAsNumber - low + 1))
      : spinTime.valueAsNumber;
    const ramp = .65;
    const turns = Math.floor(duration * (.9 + Math.random() * .25));
    const distance = turns * 360 + (target - from + 360) % 360;
    // Blend quadratic travel into a cubic finish over the last few seconds.
    // Both velocity and deceleration reach zero at the pointer.
    const softness = 6;
    const remaining = seconds => seconds ** 3 / (seconds + softness);
    const coast = duration - ramp;
    // Match the launch speed to the slope of remaining travel at the join.
    const slope = coast ** 2 * (2 * coast + 3 * softness) / (coast + softness) ** 2;
    const scale = (distance - nudge) / (remaining(coast) + slope * ramp / 2);
    const peakSpeed = scale * slope;
    const start = performance.now();
    function tick(now) {
      if (!dialog.open) return;
      const t = motion.matches ? duration : Math.max(0, now - start) / 1000;
      if (t < duration) {
        if (t < ramp) rotate(from + peakSpeed * t ** 2 / (2 * ramp));
        else {
          const left = duration - t;
          // Smoothly release the reserved angle over the last 360 ms.
          const u = Math.min(1, left / .36);
          rotate(from + distance - scale * remaining(left) - nudge * u * u * (3 - 2 * u));
        }
        frame = requestAnimationFrame(tick);
        return;
      }
      rotate(from + distance);
      recordSpin(list[pick], list.length, duration);
      get('historyTab').disabled = false;
      preview(pick);
      const entries = get('entries');
      entries.inert = false;
      entries.scrollTop += rows[pick].getBoundingClientRect().top - entries.getBoundingClientRect().top
        - (entries.clientHeight - rows[pick].offsetHeight) / 2;
      get('phase').textContent = 'Your pick';
      get('winner').textContent = 'Your pick: ' + list[pick].name;
      dialog.classList.add('landed');
      rolling = false;
      settingsButton.disabled = false;
      spin.disabled = false;
      spin.textContent = 'Again';
    }
    frame = requestAnimationFrame(tick);
  };

  dialog.classList.remove('landed');
  get('entries').inert = false;
  get('entries').scrollTop = 0;
  get('winner').textContent = '';
  get('phase').textContent = 'Game preview';
  spin.disabled = false;
  spin.textContent = 'Spin';
  preview(0);
  get('closeWheel').onclick = () => dialog.close();
  dialog.onclose = () => {
    cancelAnimationFrame(frame);
    audio?.close();
    motion.removeEventListener('change', idle);
    covers.forEach(img => img.onload = null);
  };
  get('historyTab').disabled = false;
  showTab(get('wheelTab'));
  dialog.showModal();
  dialog.scrollTop = 0;
  spin.focus({preventScroll:true});
  motion.addEventListener('change', idle);
  rotate(0);
  idle();
}
