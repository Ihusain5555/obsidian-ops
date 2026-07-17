// Builds the arena "OBSIDIAN CITY (surface)": an open two-district city block
// split by a buyable barrier, with a street grid of buildings, perimeter spawn
// alleys, perk/weapon kiosks, power switch and mystery crate spots. Keeps the
// Obsidian Ops night sky. All geometry/colliders/interactables originate here.
//
// NOTE (milestone roadmap): the subway level lives BELOW y=0. player.js clamps
// pos.y>=0 and zombies.supportY() floors at 0, so the underground is a separate
// milestone that edits those two vertical models. This file is surface-only and
// preserves the exact buildMap() return interface game.js / zombies.js consume.
import * as THREE from 'three';

const ARENA_HALF = 60;

function makeNoiseTexture({ base = '#15171b', speck = 'rgba(255,255,255,0.05)', cracks = 0, size = 256, repeat = 16 }) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  g.fillStyle = speck;
  for (let i = 0; i < 900; i++) {
    g.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < cracks; i++) {
    g.beginPath();
    let x = Math.random() * size, y = Math.random() * size;
    g.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (Math.random() - 0.5) * 60;
      y += (Math.random() - 0.5) * 60;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

// A dark building facade with a grid of windows, some lit warm. Used as both the
// color map and the emissive map so only the lit windows glow.
function makeBuildingTexture(seed = 0) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  const facades = ['#1b1e24', '#20222a', '#191b21'];
  g.fillStyle = facades[seed % facades.length];
  g.fillRect(0, 0, 128, 256);
  // faint concrete speckle
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = 0; i < 260; i++) g.fillRect(Math.random() * 128, Math.random() * 256, 2, 2);
  // window grid
  const cols = 4, rows = 9, mx = 12, my = 10;
  const ww = (128 - mx * (cols + 1)) / cols;
  const wh = (256 - my * (rows + 1)) / rows;
  const lit = ['#ffd08a', '#ffc06a', '#e8d5a8', '#cfe0ff'];
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = mx + col * (ww + mx);
      const y = my + r * (wh + my);
      const on = ((r * 7 + col * 3 + seed * 5) % 10) < 4;
      if (on) {
        g.fillStyle = lit[(r + col + seed) % lit.length];
        g.fillRect(x, y, ww, wh);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x + ww / 2 - 0.5, y, 1, wh);
        g.fillRect(x, y + wh / 2 - 0.5, ww, 1);
      } else {
        g.fillStyle = '#0c0e12';
        g.fillRect(x, y, ww, wh);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function drawGunSilhouette(g, kind, x, y, w) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = 'rgba(240,240,235,0.9)';
  g.lineWidth = 5;
  g.lineCap = 'round';
  const u = w / 100;
  g.beginPath();
  if (kind === 'shotgun') {
    g.moveTo(0, 0); g.lineTo(78 * u, 0);
    g.moveTo(10 * u, 8 * u); g.lineTo(55 * u, 8 * u);
    g.moveTo(20 * u, 0); g.lineTo(14 * u, 22 * u);
    g.moveTo(0, 0); g.lineTo(-14 * u, 14 * u);
  } else if (kind === 'lmg') {
    g.moveTo(-12 * u, 0); g.lineTo(85 * u, 0);
    g.moveTo(30 * u, 0); g.lineTo(30 * u, 20 * u); g.lineTo(44 * u, 20 * u); g.lineTo(44 * u, 2 * u);
    g.moveTo(12 * u, 0); g.lineTo(6 * u, 20 * u);
    g.moveTo(70 * u, 0); g.lineTo(70 * u, 12 * u);
  } else if (kind === 'smg') {
    g.moveTo(-6 * u, 0); g.lineTo(62 * u, 0);
    g.moveTo(26 * u, 0); g.lineTo(24 * u, 26 * u);
    g.moveTo(10 * u, 0); g.lineTo(4 * u, 18 * u);
  } else if (kind === 'frag') {
    g.arc(30 * u, 8 * u, 16 * u, 0, Math.PI * 2);
    g.moveTo(30 * u, -8 * u); g.lineTo(30 * u, -18 * u);
    g.moveTo(22 * u, -14 * u); g.lineTo(40 * u, -14 * u);
  } else { // rifle
    g.moveTo(-14 * u, 4 * u); g.lineTo(-2 * u, 0); g.lineTo(80 * u, 0);
    g.moveTo(34 * u, 0); g.lineTo(28 * u, 24 * u);
    g.moveTo(14 * u, 0); g.lineTo(8 * u, 18 * u);
    g.moveTo(46 * u, -4 * u); g.lineTo(60 * u, -4 * u);
  }
  g.stroke();
  g.restore();
}

function makeBuyTexture(name, price, kind) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(12,14,17,0.85)';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = 'rgba(255,138,30,0.75)';
  g.lineWidth = 4;
  g.strokeRect(8, 8, 496, 240);
  drawGunSilhouette(g, kind, 150, 96, 220);
  g.fillStyle = '#f0f0ea';
  g.font = '700 40px Orbitron, monospace';
  g.textAlign = 'center';
  g.fillText(name, 256, 182);
  g.fillStyle = '#ff8a1e';
  g.font = '700 34px Orbitron, monospace';
  g.fillText('§ ' + price, 256, 228);
  return new THREE.CanvasTexture(c);
}

function makeTextSprite(text, color = '#ffffff', size = 42) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.font = `700 ${size}px Orbitron, monospace`;
  g.textAlign = 'center';
  g.fillStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 18;
  g.fillText(text, 256, 78);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(4, 1, 1);
  return sp;
}

export function buildMap(scene) {
  const colliders = [];
  const solidMeshes = [];
  const interactables = [];

  const addCollider = (mesh, cx, cy, cz, sx, sy, sz) => {
    const c = {
      min: new THREE.Vector3(cx - sx / 2, cy - sy / 2, cz - sz / 2),
      max: new THREE.Vector3(cx + sx / 2, cy + sy / 2, cz + sz / 2),
    };
    colliders.push(c);
    if (mesh) solidMeshes.push(mesh);
    return c;
  };

  // --- Atmosphere (Obsidian Ops night sky — kept as owner requested) ---
  scene.background = new THREE.Color(0x0d1119);
  scene.fog = new THREE.FogExp2(0x0d1119, 0.011);
  scene.add(new THREE.HemisphereLight(0x5a6d8e, 0x181820, 1.6));
  scene.add(new THREE.AmbientLight(0x30343e, 0.9));
  const moon = new THREE.DirectionalLight(0xa8c0ea, 1.0);
  moon.position.set(40, 70, 30);
  scene.add(moon);

  // Star field
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 550; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 120 + Math.random() * 80;
    const y = 30 + Math.random() * 120;
    starPos.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xbfd0ee, size: 0.6, sizeAttenuation: true })));

  // --- Ground (asphalt) ---
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 320),
    new THREE.MeshStandardMaterial({ map: makeNoiseTexture({ base: '#141518', cracks: 30, repeat: 34 }), roughness: 0.96 })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  solidMeshes.push(ground);

  const wallMat = new THREE.MeshStandardMaterial({
    map: makeNoiseTexture({ base: '#2b2f36', repeat: 8, cracks: 10 }), roughness: 0.9,
  });
  const barrierMat = new THREE.MeshStandardMaterial({
    map: makeNoiseTexture({ base: '#3a2e22', repeat: 6, cracks: 6 }), roughness: 0.92,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    map: makeNoiseTexture({ base: '#33402f', repeat: 2 }), roughness: 0.85,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.9 });
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x6e5636, roughness: 0.95 });
  const bldTex = [0, 1, 2].map((i) => makeBuildingTexture(i));
  const bldMats = bldTex.map((t) => new THREE.MeshStandardMaterial({
    map: t, emissive: 0xffb861, emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.92,
  }));

  const box = (mat, cx, cy, cz, sx, sy, sz, collide = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(cx, cy, cz);
    scene.add(m);
    if (collide) addCollider(m, cx, cy, cz, sx, sy, sz);
    else solidMeshes.push(m);
    return m;
  };

  const A = ARENA_HALF, H = 6, T = 1.2;
  const wallX = (z, x0, x1) => box(wallMat, (x0 + x1) / 2, H / 2, z, Math.abs(x1 - x0), H, T);
  const wallZ = (x, z0, z1) => box(wallMat, x, H / 2, (z0 + z1) / 2, T, H, Math.abs(z1 - z0));

  // --- Perimeter walls (city edge) with 4 spawn-alley gaps ---
  // North z=-A gap x[-3,3]; South z=A gap x[-3,3]
  wallX(-A, -A, -3); wallX(-A, 3, A);
  wallX(A, -A, -3); wallX(A, 3, A);
  // West x=-A gap z[27,33]; East x=A gap z[-33,-27]
  wallZ(-A, -A, 27); wallZ(-A, 33, A);
  wallZ(A, -A, -33); wallZ(A, -27, A);

  // --- District barrier (z=0) with two buyable gates at x=+/-20 ---
  const DH = 3.5;
  box(barrierMat, -41, DH / 2, 0, 38, DH, T);   // x -60..-22
  box(barrierMat, 0, DH / 2, 0, 36, DH, T);     // x -18..18 (blocks the avenue)
  box(barrierMat, 41, DH / 2, 0, 38, DH, T);    // x  22..60

  const doorMat = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.6, metalness: 0.5, emissive: 0xff8a1e, emissiveIntensity: 0.08 });
  const doors = [];
  for (const dx of [-20, 20]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, DH, 0.4), doorMat);
    mesh.position.set(dx, DH / 2, 0);
    scene.add(mesh);
    const collider = addCollider(mesh, dx, DH / 2, 0, 4, DH, 0.4);
    const label = makeTextSprite('OPEN GATE — § 750', '#ff8a1e', 30);
    label.position.set(dx, DH + 0.7, 0);
    scene.add(label);
    const door = { id: dx < 0 ? 'doorW' : 'doorE', mesh, collider, label, open: false };
    doors.push(door);
    interactables.push({ kind: 'door', door, price: 750, pos: new THREE.Vector3(dx, 0, 0), radius: 3.2 });
  }

  // --- Buildings (street grid; boxes are colliders + ray targets) ---
  const buildings = [
    // south district (spawn side, z>0)
    [-33, 45, 26, 12, 13], [33, 45, 26, 12, 15],
    [-33, 15, 22, 12, 19], [33, 15, 22, 12, 16],
    [-15, 46, 6, 8, 9], [15, 46, 6, 8, 10],
    [-16, 12, 8, 8, 12], [16, 12, 8, 8, 11],
    // north district (locked side, z<0)
    [-33, -22, 26, 12, 17], [33, -22, 26, 12, 14],
    [-33, -46, 22, 12, 21], [33, -46, 22, 12, 18],
    [-15, -46, 6, 8, 11], [15, -44, 7, 8, 13],
    [-16, -12, 8, 8, 12], [16, -12, 8, 8, 10],
  ];
  buildings.forEach(([x, z, w, d, h], i) => {
    box(bldMats[i % bldMats.length], x, h / 2, z, w, h, d);
    // rooftop lip (non-colliding) for silhouette
    box(darkMat, x, h + 0.15, z, w + 0.5, 0.3, d + 0.5, false);
  });

  // --- Spawn alleys with barricades (5 planks each) ---
  const gateGlowMat = new THREE.MeshBasicMaterial({ color: 0xff2211, transparent: true, opacity: 0.35 });
  const gates = [];
  const gateDefs = [
    { id: 'gateN', x: 0, z: -A, inward: new THREE.Vector3(0, 0, 1), zone: 'north', horizontal: true },
    { id: 'gateS', x: 0, z: A, inward: new THREE.Vector3(0, 0, -1), zone: 'south', horizontal: true },
    { id: 'gateW', x: -A, z: 30, inward: new THREE.Vector3(1, 0, 0), zone: 'south', horizontal: false },
    { id: 'gateE', x: A, z: -30, inward: new THREE.Vector3(-1, 0, 0), zone: 'north', horizontal: false },
  ];
  for (const gd of gateDefs) {
    if (gd.horizontal) {
      box(darkMat, gd.x, 0.5, gd.z, 6, 1.0, T);
      colliders.push({ min: new THREE.Vector3(gd.x - 3, 1.0, gd.z - T / 2), max: new THREE.Vector3(gd.x + 3, H, gd.z + T / 2) });
    } else {
      box(darkMat, gd.x, 0.5, gd.z, T, 1.0, 6);
      colliders.push({ min: new THREE.Vector3(gd.x - T / 2, 1.0, gd.z - 3), max: new THREE.Vector3(gd.x + T / 2, H, gd.z + 3) });
    }
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3), gateGlowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(gd.x + gd.inward.x * 1.4, 0.02, gd.z + gd.inward.z * 1.4);
    scene.add(glow);
    const l = new THREE.PointLight(0xff2a1a, 14, 14, 2);
    l.position.set(gd.x, 1.6, gd.z);
    scene.add(l);
    const planks = [];
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(gd.horizontal ? 4.6 : 0.18, 0.24, gd.horizontal ? 0.18 : 4.6), plankMat);
      p.position.set(gd.x, 1.15 + i * 0.42, gd.z);
      p.rotation[gd.horizontal ? 'z' : 'x'] = (Math.random() - 0.5) * 0.18;
      scene.add(p);
      planks.push(p);
    }
    const pos = new THREE.Vector3(gd.x, 0, gd.z);
    const gate = {
      id: gd.id,
      zone: gd.zone,
      pos,
      outside: pos.clone().addScaledVector(gd.inward, -1.7),
      inside: pos.clone().addScaledVector(gd.inward, 2.6),
      boards: 5,
      planks,
      syncPlanks() { planks.forEach((p, i) => (p.visible = i < this.boards)); },
    };
    gates.push(gate);
    interactables.push({ kind: 'gate', gate, pos: gate.inside.clone(), radius: 2.6 });
  }

  // --- Rise spawns (manholes, one per district, on the ring road) ---
  const riseSpawns = [];
  for (const [x, z, zone] of [[-48, 30, 'south'], [48, -30, 'north']]) {
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.8, 16), gateGlowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(x, 0.02, z);
    scene.add(glow);
    riseSpawns.push({ pos: new THREE.Vector3(x, 0, z), zone });
  }

  // --- Street cover (crate stacks) ---
  const crates = [
    [-9, 1, 36, 2, 2, 2], [9, 1, 36, 2, 2, 2], [-7.5, 2.4, 36.4, 1.4, 1, 1.4],
    [9, 1, -36, 2.4, 2, 2.4], [-9, 1, -36, 2, 2, 2],
    [3, 0.9, 6, 1.8, 1.8, 1.8], [-3, 0.9, -6, 1.8, 1.8, 1.8],
    [-9, 1, 48, 2.2, 2, 2.2], [9, 0.85, -48, 1.7, 1.7, 1.7],
  ];
  for (const [x, y, z, sx, sy, sz] of crates) box(crateMat, x, y, z, sx, sy, sz);

  // --- Street lamps ---
  const postMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.8 });
  for (const [x, z] of [[-11, 48], [11, 48], [-11, 30], [11, 30], [-11, 10], [11, 10], [-11, -10], [11, -10], [-11, -30], [11, -30], [-11, -48], [11, -48]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 7, 6), postMat);
    post.position.set(x, 3.5, z);
    scene.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffb45e }));
    bulb.position.set(x, 6.9, z);
    scene.add(bulb);
    const l = new THREE.PointLight(0xff9a3c, 34, 32, 2);
    l.position.set(x, 6.5, z);
    scene.add(l);
  }

  // --- Wall-buy weapon kiosks (free-standing lit panels on posts) ---
  const wallBuys = [
    { id: 'viper', name: 'VIPER SMG', price: 1000, kind: 'smg', pos: [-7, 20], face: Math.PI / 2 },
    { id: 'bulwark', name: 'BULWARK-12', price: 1500, kind: 'shotgun', pos: [7, 20], face: -Math.PI / 2 },
    { id: 'ronin', name: 'RONIN-7', price: 1750, kind: 'rifle', pos: [-7, -24], face: Math.PI / 2 },
    { id: 'havoc', name: 'HAVOC LMG', price: 3500, kind: 'lmg', pos: [7, -24], face: -Math.PI / 2 },
  ];
  for (const wb of wallBuys) {
    box(darkMat, wb.pos[0], 1.1, wb.pos[1], 0.5, 2.2, 1.6);
    const tex = makeBuyTexture(wb.name, wb.price, wb.kind);
    for (const s of [1, -1]) {
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(3.0, 1.5),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
      );
      panel.position.set(wb.pos[0] + s * 0.32, 2.4, wb.pos[1]);
      panel.rotation.y = wb.face + (s < 0 ? Math.PI : 0);
      scene.add(panel);
    }
    interactables.push({
      kind: 'weapon', weaponId: wb.id, price: wb.price,
      pos: new THREE.Vector3(wb.pos[0], 0, wb.pos[1]), radius: 3.0,
    });
  }

  // --- Frag wall-buy (near spawn) ---
  box(darkMat, 7, 1.0, 10, 0.5, 2.0, 1.2);
  const fragPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 1.0),
    new THREE.MeshBasicMaterial({ map: makeBuyTexture('FRAGS x4', 250, 'frag'), transparent: true, side: THREE.DoubleSide })
  );
  fragPanel.position.set(7, 2.3, 10.35);
  scene.add(fragPanel);
  interactables.push({ kind: 'frags', price: 250, pos: new THREE.Vector3(7, 0, 10), radius: 2.6 });

  // --- Overclock station (needs power) ---
  const ocMat = new THREE.MeshStandardMaterial({ color: 0x181c22, emissive: 0x37d3e0, emissiveIntensity: 0.05, roughness: 0.5 });
  box(ocMat, 0, 1.0, 24, 1.6, 2.0, 1.1);
  const ocLight = new THREE.PointLight(0x37d3e0, 0, 12, 2);
  ocLight.position.set(0, 2.6, 24);
  scene.add(ocLight);
  const ocLabel = makeTextSprite('OVERCLOCK — § 5000', '#37d3e0', 34);
  ocLabel.position.set(0, 3.1, 24);
  scene.add(ocLabel);
  interactables.push({ kind: 'overclock', price: 5000, pos: new THREE.Vector3(0, 0, 24), radius: 2.6, needsPower: true });

  // --- Perk stations ---
  const perkDefs = [
    { id: 'stim', name: 'STIM-PACK', color: 0xd92b2b, price: 2500, pos: [-7, 42], desc: 'HEALTH TO 250', needsPower: true },
    { id: 'hollow', name: 'HOLLOW POINTS', color: 0xffc02a, price: 2000, pos: [7, 42], desc: '+50% DAMAGE', needsPower: true },
    { id: 'light', name: 'LIGHTFOOT', color: 0xa96cff, price: 2000, pos: [-7, 10], desc: '+MOVE SPEED', needsPower: true },
    { id: 'second', name: 'SECOND WIND', color: 0xe8e8e8, price: 500, pos: [7, 52], desc: 'SELF-REVIVE (3 STOCK)', needsPower: false },
    { id: 'hands', name: 'FAST HANDS', color: 0x37d3e0, price: 3000, pos: [-7, -14], desc: 'FASTER RELOADS', needsPower: true },
    { id: 'mule', name: 'PACK MULE', color: 0x2a9d5c, price: 4000, pos: [7, -14], desc: 'CARRY A 3RD WEAPON', needsPower: true },
    { id: 'nettle', name: 'NETTLE JACKET', color: 0x88c057, price: 4000, pos: [-7, -46], desc: 'ATTACKERS GET SNARED', needsPower: true },
  ];
  const perkStations = [];
  for (const p of perkDefs) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x14161a, emissive: p.color, emissiveIntensity: p.needsPower ? 0.06 : 0.5, roughness: 0.5,
    });
    box(mat, p.pos[0], 0.95, p.pos[1], 0.9, 1.9, 0.9);
    const l = new THREE.PointLight(p.color, p.needsPower ? 0 : 10, 8, 2);
    l.position.set(p.pos[0], 2.4, p.pos[1]);
    scene.add(l);
    const label = makeTextSprite(p.name + ' — § ' + p.price, '#' + p.color.toString(16).padStart(6, '0'), 30);
    label.position.set(p.pos[0], 2.8, p.pos[1]);
    scene.add(label);
    perkStations.push({ id: p.id, mat, light: l, needsPower: p.needsPower });
    interactables.push({
      kind: 'perk', perkId: p.id, price: p.price, name: p.name, desc: p.desc, needsPower: p.needsPower,
      pos: new THREE.Vector3(p.pos[0], 0, p.pos[1]), radius: 2.4,
    });
  }

  // --- Power switch (north district, ring-road corner) ---
  const powerMat = new THREE.MeshStandardMaterial({ color: 0x22262c, emissive: 0xff3020, emissiveIntensity: 0.5, roughness: 0.6 });
  box(powerMat, 50, 1.1, -52, 1.4, 2.2, 0.8);
  const powerLabel = makeTextSprite('POWER', '#ff5040', 40);
  powerLabel.position.set(50, 3, -52);
  scene.add(powerLabel);
  interactables.push({ kind: 'power', pos: new THREE.Vector3(50, 0, -52), radius: 2.6 });

  // --- Mystery crate: two spots, one active ---
  const mysteryMat = new THREE.MeshStandardMaterial({
    color: 0x2a2416, emissive: 0xff8a1e, emissiveIntensity: 0.35, roughness: 0.6,
  });
  const boxSpots = [];
  for (const [x, z, zone] of [[-7, 30, 'south'], [7, -32, 'north']]) {
    const crate = box(mysteryMat.clone(), x, 0.5, z, 2.2, 1, 1.2);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.55, 9, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffb45e, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.set(x, 5, z);
    scene.add(beam);
    const light = new THREE.PointLight(0xffa23c, 12, 9, 2);
    light.position.set(x, 2, z);
    scene.add(light);
    const label = makeTextSprite('MYSTERY CRATE — § 950', '#ffb45e', 32);
    label.position.set(x, 2.3, z);
    scene.add(label);
    boxSpots.push({ pos: new THREE.Vector3(x, 0, z), crate, beam, light, label, zone });
  }
  const boxState = { active: 0 };
  function setBoxActive(i) {
    boxState.active = i;
    boxSpots.forEach((s, idx) => {
      const on = idx === i;
      s.beam.visible = on;
      s.label.visible = on;
      s.light.intensity = on ? 12 : 0;
      s.crate.material.emissiveIntensity = on ? 0.35 : 0.03;
    });
  }
  setBoxActive(0);
  interactables.push({ kind: 'mystery', price: 950, boxSpots, boxState, radius: 2.6, get pos() { return boxSpots[boxState.active].pos; } });

  // --- Chip dispenser ---
  const chipMat = new THREE.MeshStandardMaterial({ color: 0x1a1420, emissive: 0xd94fd9, emissiveIntensity: 0.5, roughness: 0.5 });
  box(chipMat, -7, 0.95, 32, 0.9, 1.9, 0.9);
  const chipLight = new THREE.PointLight(0xd94fd9, 10, 8, 2);
  chipLight.position.set(-7, 2.4, 32);
  scene.add(chipLight);
  const chipLabel = makeTextSprite('STIM CHIPS — § 500', '#d94fd9', 30);
  chipLabel.position.set(-7, 2.8, 32);
  scene.add(chipLabel);
  interactables.push({ kind: 'chips', price: 500, pos: new THREE.Vector3(-7, 0, 32), radius: 2.4 });

  // --- Power state management ---
  const state = { powerOn: false };
  function setPowered(on) {
    state.powerOn = on;
    for (const ps of perkStations) {
      if (!ps.needsPower) continue;
      ps.mat.emissiveIntensity = on ? 0.5 : 0.06;
      ps.light.intensity = on ? 10 : 0;
    }
    ocMat.emissiveIntensity = on ? 0.55 : 0.05;
    ocLight.intensity = on ? 16 : 0;
    powerMat.emissive.setHex(on ? 0x25d05a : 0xff3020);
  }

  // --- Reset (for restart runs) ---
  function reset() {
    setPowered(false);
    for (const d of doors) {
      if (d.open) {
        d.open = false;
        d.mesh.visible = true;
        d.label.visible = true;
        if (!colliders.includes(d.collider)) colliders.push(d.collider);
      }
    }
    for (const g of gates) { g.boards = 5; g.syncPlanks(); }
    setBoxActive(0);
  }

  return {
    colliders,
    solidMeshes,
    interactables,
    gates,
    riseSpawns,
    doors,
    boxSpots,
    boxState,
    setBoxActive,
    setPowered,
    powerState: state,
    reset,
    playerSpawn: new THREE.Vector3(0, 0, 50),
    arenaHalf: ARENA_HALF,
  };
}
