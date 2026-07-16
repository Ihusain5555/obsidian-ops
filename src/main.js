// Bootstrap: menus, settings, pointer lock, game lifecycle.
import { Game } from './game.js';
import { HUD } from './hud.js';
import { setVolume, unlockAudio } from './audio.js';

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
const screens = ['menu', 'howto', 'settings', 'pause', 'dead', 'nomobile'];
let settingsReturnTo = 'menu';

function show(id) {
  for (const s of screens) $(s).classList.toggle('hidden', s !== id);
}
function hideAll() {
  for (const s of screens) $(s).classList.add('hidden');
}

// ---------- Game lifecycle ----------
let game = null;
let inRun = false; // a run exists (may be paused)

function startRun() {
  unlockAudio();
  if (!game) {
    game = new Game(canvas, settings, {
      onDead: (stats) => {
        inRun = false;
        HUD.hide();
        HUD.showDeath(stats.round, stats.kills, stats.points);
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
