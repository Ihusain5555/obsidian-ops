// Persistent meta progression — GOLD COINS + permanent upgrades.
// Gold Coins are earned every run (10-100 per regular kill, 500 per boss) and
// kept forever; they buy one-time permanent upgrades from the menu. Stored under
// a NEW localStorage key so the existing settings schema is never touched.
const KEY = 'obsidian-city-meta';

// One-time permanent upgrades. Each maps to an existing run field applied in
// game.start(); keep costs on a gentle curve (~1-2 runs of Gold each).
export const META_UPGRADES = [
  { id: 'headstart', name: 'HEAD START', desc: '+300 starting Points',            cost: 500 },
  { id: 'vitality',  name: 'VITALITY',   desc: '+50 max health',                  cost: 750 },
  { id: 'munitions', name: 'MUNITIONS',  desc: '+2 grenades at spawn',            cost: 850 },
  { id: 'fortune',   name: 'FORTUNE',    desc: 'Begin each run holding a Chip',   cost: 1000 },
  { id: 'scavenger', name: 'SCAVENGER',  desc: '+25% Gold Coins from every kill', cost: 1400 },
];

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      gold: Math.max(0, raw.gold | 0),
      upgrades: raw.upgrades && typeof raw.upgrades === 'object' ? raw.upgrades : {},
    };
  } catch {
    return { gold: 0, upgrades: {} };
  }
}

const _d = load();

export const META = {
  gold: _d.gold,
  upgrades: _d.upgrades, // { [id]: true }

  has(id) { return !!this.upgrades[id]; },

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ gold: this.gold, upgrades: this.upgrades }));
    } catch { /* storage unavailable — keep running from memory */ }
  },

  // Gold earned for one kill, honoring the SCAVENGER upgrade.
  killGold(boss) {
    let n = boss ? 500 : 10 + Math.floor(Math.random() * 91); // 10..100
    if (this.has('scavenger')) n = Math.round(n * 1.25);
    return n;
  },

  buy(id) {
    const u = META_UPGRADES.find((x) => x.id === id);
    if (!u || this.has(id) || this.gold < u.cost) return false;
    this.gold -= u.cost;
    this.upgrades[id] = true;
    this.save();
    return true;
  },
};
