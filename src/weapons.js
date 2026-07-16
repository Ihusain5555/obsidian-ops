// Original weapon roster + procedural first-person viewmodels.
import * as THREE from 'three';

export const WEAPONS = {
  mk1: {
    id: 'mk1', name: 'MK-1 SIDEARM', auto: false, rpm: 330, dmg: 45, headMult: 2,
    mag: 8, reserve: 72, reloadTime: 1.25, spread: 0.014, adsSpread: 0.003,
    pellets: 1, recoil: 0.014, moveMult: 1, adsFov: 62, sound: 'pistol',
    vm: { len: 0.34, h: 0.16, w: 0.07, color: 0x33363c },
  },
  viper: {
    id: 'viper', name: 'VIPER SMG', auto: true, rpm: 820, dmg: 24, headMult: 1.8,
    mag: 36, reserve: 252, reloadTime: 1.7, spread: 0.022, adsSpread: 0.007,
    pellets: 1, recoil: 0.009, moveMult: 1, adsFov: 60, sound: 'smg',
    vm: { len: 0.52, h: 0.15, w: 0.075, color: 0x2c3138 },
  },
  ronin: {
    id: 'ronin', name: 'RONIN-7', auto: true, rpm: 640, dmg: 34, headMult: 2,
    mag: 30, reserve: 240, reloadTime: 1.9, spread: 0.015, adsSpread: 0.004,
    pellets: 1, recoil: 0.012, moveMult: 0.97, adsFov: 56, sound: 'ar',
    vm: { len: 0.62, h: 0.16, w: 0.075, color: 0x3a3630 },
  },
  bulwark: {
    id: 'bulwark', name: 'BULWARK-12', auto: false, rpm: 78, dmg: 17, headMult: 1.5,
    mag: 6, reserve: 54, reloadTime: 2.6, spread: 0.055, adsSpread: 0.038,
    pellets: 9, recoil: 0.035, moveMult: 0.95, adsFov: 64, sound: 'shotgun',
    vm: { len: 0.68, h: 0.17, w: 0.08, color: 0x40342a },
  },
  havoc: {
    id: 'havoc', name: 'HAVOC LMG', auto: true, rpm: 560, dmg: 32, headMult: 1.8,
    mag: 75, reserve: 300, reloadTime: 3.4, spread: 0.024, adsSpread: 0.008,
    pellets: 1, recoil: 0.013, moveMult: 0.86, adsFov: 58, sound: 'ar',
    vm: { len: 0.7, h: 0.2, w: 0.095, color: 0x2f3b2f },
  },
  photon: {
    id: 'photon', name: 'PHOTON LANCE', auto: false, rpm: 210, dmg: 950, headMult: 1.2,
    mag: 12, reserve: 48, reloadTime: 2.2, spread: 0.005, adsSpread: 0.001,
    pellets: 1, recoil: 0.022, moveMult: 1, adsFov: 60, sound: 'photon', beam: true, boxOnly: true,
    vm: { len: 0.55, h: 0.18, w: 0.1, color: 0x1b3a40, emissive: 0x37d3e0 },
  },
};

// Temporary power-up weapon (not in the box pool, not buyable)
export const DEATH_MACHINE = {
  id: 'dm', name: 'SHREDDER', auto: true, rpm: 1100, dmg: 30, headMult: 1.5,
  mag: Infinity, reserve: Infinity, reloadTime: 0, spread: 0.035, adsSpread: 0.03,
  pellets: 1, recoil: 0.006, moveMult: 0.8, adsFov: 70, sound: 'ar',
  vm: { len: 0.8, h: 0.24, w: 0.13, color: 0x23282e, emissive: 0xff5522 },
};

// Mystery crate pool: [id, weight]
export const BOX_POOL = [
  ['viper', 1], ['ronin', 1.1], ['bulwark', 1], ['havoc', 0.9], ['photon', 0.35],
];

export function rollBox(excludeId) {
  const pool = BOX_POOL.filter(([id]) => id !== excludeId);
  const total = pool.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [id, w] of pool) {
    r -= w;
    if (r <= 0) return id;
  }
  return pool[pool.length - 1][0];
}

export function makeWeaponState(id) {
  const def = WEAPONS[id];
  return { id, def, mag: def.mag, reserve: def.reserve, mkii: false };
}

export function displayName(w) {
  return w.mkii ? w.def.name + ' Ω' : w.def.name;
}

// Build a simple procedural viewmodel mesh for a weapon definition.
export function buildViewmodel(def) {
  const g = new THREE.Group();
  const { len, h, w, color, emissive } = def.vm;
  const bodyMat = new THREE.MeshStandardMaterial({
    color, roughness: 0.55, metalness: 0.35,
    emissive: emissive || 0x000000, emissiveIntensity: emissive ? 0.6 : 0,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x191b1e, roughness: 0.6, metalness: 0.3 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), bodyMat);
  g.add(body);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.22, w * 0.22, len * 0.55, 8),
    darkMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, h * 0.18, -len * 0.65);
  g.add(barrel);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, h * 1.1, w * 1.1), darkMat);
  grip.position.set(0, -h * 0.9, len * 0.28);
  grip.rotation.x = 0.28;
  g.add(grip);

  if (def.pellets > 1) {
    const pump = new THREE.Mesh(new THREE.BoxGeometry(w * 1.3, h * 0.5, len * 0.3), darkMat);
    pump.position.set(0, -h * 0.5, -len * 0.28);
    g.add(pump);
  } else if (def.mag >= 30) {
    const mag = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, h * 1.4, w * 1.6), darkMat);
    mag.position.set(0, -h * 1.1, -len * 0.08);
    mag.rotation.x = 0.12;
    g.add(mag);
  }

  const sight = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, h * 0.35, w * 0.5), darkMat);
  sight.position.set(0, h * 0.65, len * 0.1);
  g.add(sight);

  // muzzle reference point (world position lookups for flash/tracers)
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, h * 0.18, -len * 0.95);
  g.add(muzzle);
  g.userData.muzzle = muzzle;

  return g;
}
