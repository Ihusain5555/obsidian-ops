// Bootstrap: menus, settings, pointer lock, game lifecycle.
import { Game } from './game.js';
import { HUD } from './hud.js';
import { setVolume, unlockAudio } from './audio.js';
import { META, META_UPGRADES } from './meta.js';

const $ = (id) => document.getElementById(id);
const canvas = $('gl');

// ---------- Settings ----------
const settings = { sens: 1, fov: 75, vol: 0.7 };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('obsidian-ops-settings') || '{}'));
} catch { /* fresh start */ }

function saveSettings() {
  localStorage.setItem('obsidian-ops-settings', JSON.stringify(settings));
}

function bindSlider(id, valId, key, fmt) {
  const el = $(id), val = $(valId);
  el.value = settings[key];
  val.textContent = fmt(settings[key]);
  el.addEventListener('input', () => {
    settings[key] = parseFloat(el.value);
    val.textContent = fmt(settings[key]);
    saveSettings();
    if (key === 'vol') setVolume(settings.vol);
    if (key === 'fov' && game && !game.state?.adsT) {
      game.camera.fov = settings.fov;
      game.camera.updateProjectionMatrix();
    }
  });
}
bindSlider('set-sens', 'val-sens', 'sens', (v) => v.toFixed(2));
bindSlider('set-fov', 'val-fov', 'fov', (v) => Math.round(v));
bindSlider('set-vol', 'val-vol', 'vol', (v) => Math.round(v * 100) + '%');
setVolume(settings.vol);

// ---------- Screens ----------
const screens = ['menu', 'upgrades', 'howto', 'settings', 'pause', 'dead', 'nomobile'];
let settingsReturnTo = 'menu';

function show(id) {
  for (const s of screens) $(s).classList.toggle('hidden', s !== id);
}
function hideAll() {
  for (const s of screens) $(s).classList.add('hidden');
}

// ---------- Gold upgrades (permanent, bought with Gold Coins) ----------
function renderUpgrades() {
  $('up-gold').textContent = META.gold.toLocaleString();
  const list = $('up-list');
  list.innerHTML = '';
  for (const u of META_UPGRADES) {
    const owned = META.has(u.id);
    const afford = META.gold >= u.cost;
    const card = document.createElement('div');
    card.className = 'up-card' + (owned ? ' owned' : '');
    card.innerHTML = `<div class="up-info"><div class="up-name">${u.name}</div><div class="up-desc">${u.desc}</div></div>`;
    const btn = document.createElement('button');
    btn.className = 'up-buy';
    if (owned) {
      btn.textContent = 'OWNED';
      btn.disabled = true;
    } else {
      btn.innerHTML = `◈ ${u.cost.toLocaleString()}`;
      if (!afford) { btn.disabled = true; btn.classList.add('cant'); }
      btn.addEventListener('click', () => { if (META.buy(u.id)) renderUpgrades(); });
    }
    card.appendChild(btn);
    list.appendChild(card);
  }
}

// ---------- Game lifecycle ----------
let game = null;
let inRun = false; // a run exists (may be paused)

function startRun() {
  unlockAudio();
  META.save();
  if (!game) {
    game = new Game(canvas, settings, {
      onDead: (stats) => {
        inRun = false;
        HUD.hide();
        HUD.showDeath(stats.round, stats.kills, stats.points, stats.gold, stats.goldTotal);
      },
    });
  }
  hideAll();
  game.start();
  inRun = true;
  window.__game = game; // debug/QA handle
  canvas.requestPointerLock();
}

function resumeRun() {
  hideAll();
  HUD.show();
  game.setPaused(false);
  canvas.requestPointerLock();
}

function quitToMenu() {
  META.save();
  if (game) {
    game.playing = false;
    game.setPaused(true);
  }
  inRun = false;
  HUD.hide();
  show('menu');
}

// Pointer-lock loss while playing → pause menu
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (!locked && game && game.playing && inRun && !game.player.dead) {
    game.setPaused(true);
    show('pause');
  }
});

// ---------- Buttons ----------
$('btn-play').addEventListener('click', startRun);
$('btn-howto').addEventListener('click', () => { settingsReturnTo = 'menu'; show('howto'); });
$('btn-settings').addEventListener('click', () => { settingsReturnTo = 'menu'; show('settings'); });
$('btn-upgrades').addEventListener('click', () => { settingsReturnTo = 'menu'; renderUpgrades(); show('upgrades'); });

document.querySelectorAll('[data-back]').forEach((b) =>
  b.addEventListener('click', () => {
    if (settingsReturnTo === 'pause' && inRun) show('pause');
    else show('menu');
  })
);

$('btn-resume').addEventListener('click', resumeRun);
$('btn-pause-settings').addEventListener('click', () => { settingsReturnTo = 'pause'; show('settings'); });
$('btn-restart').addEventListener('click', startRun);
$('btn-quit').addEventListener('click', quitToMenu);
$('btn-retry').addEventListener('click', startRun);
$('btn-dead-menu').addEventListener('click', quitToMenu);

// ---------- Mobile check ----------
if (window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches) {
  show('nomobile');
} else {
  show('menu');
}
