// DOM-based HUD updates.
const $ = (id) => document.getElementById(id);

const PERK_META = {
  stim: { letter: 'S', color: '#d92b2b' },
  hands: { letter: 'H', color: '#37d3e0' },
  hollow: { letter: 'P', color: '#ffc02a' },
  light: { letter: 'L', color: '#a96cff' },
  mule: { letter: 'M', color: '#2a9d5c' },
  nettle: { letter: 'N', color: '#88c057' },
  second: { letter: 'R', color: '#e8e8e8' },
};

let announceTimer = null;

export const HUD = {
  show() { $('hud').classList.remove('hidden'); },
  hide() { $('hud').classList.add('hidden'); },

  setHealth(hp, max) {
    const pct = Math.max(0, hp / max) * 100;
    const fill = $('health-fill');
    fill.style.width = pct + '%';
    fill.classList.toggle('low', pct < 35);
    $('lowhp').style.opacity = pct < 35 ? String(0.4 + (1 - pct / 35) * 0.5) : '0';
  },

  damageFlash(strength = 0.8) {
    const v = $('vignette');
    v.style.opacity = String(strength);
    clearTimeout(v._t);
    v._t = setTimeout(() => (v.style.opacity = '0'), 220);
  },

  setPoints(p) { $('points').textContent = p.toLocaleString(); },

  setGold(total) {
    const el = $('gold-amt');
    if (!el) return;
    el.textContent = total.toLocaleString();
    const box = $('gold-box');
    box.classList.remove('bump');
    void box.offsetWidth;
    box.classList.add('bump');
  },

  pointsFeed(amount) {
    const el = document.createElement('div');
    el.className = 'pf-item' + (amount < 0 ? ' neg' : '');
    el.textContent = (amount > 0 ? '+' : '') + amount;
    $('points-feed').appendChild(el);
    setTimeout(() => el.remove(), 900);
  },

  setRound(r) {
    const el = $('round-num');
    el.textContent = r;
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
  },

  setWeapon(name, mag, res, isMkii) {
    $('wpn-name').innerHTML = isMkii ? `<span class="mkii">${name}</span>` : name;
    $('ammo-mag').textContent = mag === Infinity ? '∞' : mag;
    $('ammo-res').textContent = res === Infinity ? '∞' : res;
    $('ammo').classList.toggle('dry', mag === 0);
  },

  setFuel(f) { $('fuel-fill').style.width = Math.round(f * 100) + '%'; },

  setGrenades(n) {
    $('nade-count').textContent = '✸ ' + n;
    $('nade-count').style.opacity = n > 0 ? '1' : '0.35';
  },

  setChip(chip) {
    const el = $('chip-box');
    if (!chip) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    $('chip-name').textContent = chip.name;
    $('chip-desc').textContent = chip.desc;
  },

  setDowned(on, text) {
    const el = $('downed-box');
    el.classList.toggle('hidden', !on);
    if (on) $('downed-text').textContent = text;
  },

  hitmarker(head) {
    const el = $('hitmarker');
    el.classList.remove('show', 'head');
    void el.offsetWidth;
    if (head) el.classList.add('head');
    el.classList.add('show');
  },

  interact(text, canAfford = true) {
    const el = $('interact');
    if (!text) { el.classList.remove('show'); return; }
    el.innerHTML = `<span class="key">E</span>${text}`;
    el.classList.toggle('cant', !canAfford);
    el.classList.add('show');
  },

  announce(main, sub = '', dur = 2600) {
    const a = $('announce'), s = $('subannounce');
    a.textContent = main;
    s.textContent = sub;
    a.classList.add('show');
    if (sub) s.classList.add('show');
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      a.classList.remove('show');
      s.classList.remove('show');
    }, dur);
  },

  setPerks(perkIds) {
    const row = $('perk-row');
    row.innerHTML = '';
    for (const id of perkIds) {
      const meta = PERK_META[id];
      if (!meta) continue;
      const d = document.createElement('div');
      d.className = 'perk-ico';
      d.style.background = meta.color;
      d.style.color = meta.color;
      d.textContent = meta.letter;
      row.appendChild(d);
    }
  },

  setPowerups(list) {
    const row = $('powerup-row');
    row.innerHTML = '';
    for (const p of list) {
      const d = document.createElement('div');
      d.className = 'pu-chip' + (p.red ? ' red' : '');
      d.textContent = p.timeLeft != null ? `${p.label} ${Math.ceil(p.timeLeft)}` : p.label;
      row.appendChild(d);
    }
  },

  setCrosshairSpread(px) {
    document.getElementById('crosshair').style.setProperty('--sp', px + 'px');
  },

  showDeath(round, kills, points, gold = 0, goldTotal = 0) {
    $('stat-round').textContent = round;
    $('stat-kills').textContent = kills;
    $('stat-points').textContent = points.toLocaleString();
    $('stat-gold-run').textContent = gold.toLocaleString();
    $('stat-gold').textContent = goldTotal.toLocaleString();
    $('dead').classList.remove('hidden');
  },
};
