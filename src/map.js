// Builds the arena "FORSAKEN YARD": two zones split by a divider wall, buyable
// gates, power switch, barricaded spawn windows, perk/weapon stations, mystery
// crate spots. All geometry/colliders/interactables originate here.
import * as THREE from 'three';

const ARENA_HALF = 34;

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

  // --- Atmosphere ---
  scene.background = new THREE.Color(0x0d1119);
  scene.fog = new THREE.FogExp2(0x0d1119, 0.016);
  scene.add(new THREE.HemisphereLight(0x5a6d8e, 0x181820, 1.8));
  scene.add(new THREE.AmbientLight(0x30343e, 1.0));
  const moon = new THREE.DirectionalLight(0xa8c0ea, 1.0);
  moon.position.set(28, 46, 16);
  scene.add(moon);

  // Star field
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 450; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 90 + Math.random() * 60;
    const y = 25 + Math.random() * 90;
    starPos.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xbfd0ee, size: 0.55, sizeAttenuation: true })));

  // --- Ground ---
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 220),
    new THREE.MeshStandardMaterial({ map: makeNoiseTexture({ base: '#191b1f', cracks: 26, repeat: 22 }), roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  solidMeshes.push(ground);

  const wallMat = new THREE.MeshStandardMaterial({
    map: makeNoiseTexture({ base: '#2b2f36', repeat: 6, cracks: 8 }), roughness: 0.9,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    map: makeNoiseTexture({ base: '#33402f', repeat: 2 }), roughness: 0.85,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.9 });
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x6e5636, roughness: 0.95 });

  const box = (mat, cx, cy, cz, sx, sy, sz, collide = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(cx, cy, cz);
    scene.add(m);
    if (collide) addCollider(m, cx, cy, cz, sx, sy, sz);
    else solidMeshes.push(m);
    return m;
  };

  const H = 5, T = 1, A = ARENA_HALF;

  // --- Perimeter walls ---
  // North wall: gap x in [-3,3]
  box(wallMat, -(3 + 31 / 2), H / 2, -A, 31, H, T);
  box(wallMat, (3 + 31 / 2), H / 2, -A, 31, H, T);
  // South wall: gap x in [-3,3]
  box(wallMat, -(3 + 31 / 2), H / 2, A, 31, H, T);
  box(wallMat, (3 + 31 / 2), H / 2, A, 31, H, T);
  // West wall (x=-34): gap z in [9,15]
  box(wallMat, -A, H / 2, (-A + 9) / 2, T, H, 9 + A);      // z from -34..9
  box(wallMat, -A, H / 2, (15 + A) / 2, T, H, A - 15);     // z from 15..34
  // East wall (x=34): gap z in [-15,-9]
  box(wallMat, A, H / 2, (-A - 15) / 2 + 0, T, H, A - 15); // z from -34..-15
  box(wallMat, A, H / 2, (-9 + A) / 2, T, H, 9 + A);       // z from -9..34

  // --- Divider wall (z=0, height 3.2) with two buyable gate gaps at x=±16 ---
  const DH = 3.2;
  box(wallMat, -26, DH / 2, 0, 16, DH, T);      // x -34..-18
  box(wallMat, -9.75, DH / 2, 0, 8.5, DH, T);   // x -14..-5.5
  box(wallMat, 9.75, DH / 2, 0, 8.5, DH, T);    // x  5.5..14
  box(wallMat, 26, DH / 2, 0, 16, DH, T);       // x  18..34

  // --- Buyable doors in the divider ---
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.6, metalness: 0.5, emissive: 0xff8a1e, emissiveIntensity: 0.08 });
  const doors = [];
  for (const dx of [-16, 16]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, DH, 0.4), doorMat);
    mesh.position.set(dx, DH / 2, 0);
    scene.add(mesh);
    const collider = addCollider(mesh, dx, DH / 2, 0, 4, DH, 0.4);
    const label = makeTextSprite('OPEN GATE — § 750', '#ff8a1e', 30);
    label.position.set(dx, DH + 0.6, 0);
    scene.add(label);
    const door = { id: dx < 0 ? 'doorW' : 'doorE', mesh, collider, label, open: false };
    doors.push(door);
    interactables.push({ kind: 'door', door, price: 750, pos: new THREE.Vector3(dx, 0, 0), radius: 3.2 });
  }

  // --- Spawn gates with barricades (5 planks each) ---
  const gateGlowMat = new THREE.MeshBasicMaterial({ color: 0xff2211, transparent: true, opacity: 0.35 });
  const gates = [];
  const gateDefs = [
    { id: 'gateN', x: 0, z: -A, inward: new THREE.Vector3(0, 0, 1), zone: 'north', horizontal: true },
    { id: 'gateS', x: 0, z: A, inward: new THREE.Vector3(0, 0, -1), zone: 'south', horizontal: true },
    { id: 'gateW', x: -A, z: 12, inward: new THREE.Vector3(1, 0, 0), zone: 'south', horizontal: false },
    { id: 'gateE', x: A, z: -12, inward: new THREE.Vector3(-1, 0, 0), zone: 'north', horizontal: false },
  ];
  for (const gd of gateDefs) {
    // low sill (visual) + invisible full blockers keep the player in
    if (gd.horizontal) {
      box(darkMat, gd.x, 0.5, gd.z, 6, 1.0, T);
      colliders.push({ min: new THREE.Vector3(gd.x - 3, 1.0, gd.z - T / 2), max: new THREE.Vector3(gd.x + 3, H, gd.z + T / 2) });
    } else {
      box(darkMat, gd.x, 0.5, gd.z, T, 1.0, 6);
      colliders.push({ min: new THREE.Vector3(gd.x - T / 2, 1.0, gd.z - 3), max: new THREE.Vector3(gd.x + T / 2, H, gd.z + 3) });
    }
    // red glow + light
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3), gateGlowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(gd.x + gd.inward.x * 1.2, 0.02, gd.z + gd.inward.z * 1.2);
    scene.add(glow);
    const l = new THREE.PointLight(0xff2a1a, 14, 12, 2);
    l.position.set(gd.x, 1.4, gd.z);
    scene.add(l);
    // planks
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
      inside: pos.clone().addScaledVector(gd.inward, 2.3),
      boards: 5,
      planks,
      syncPlanks() { planks.forEach((p, i) => (p.visible = i < this.boards)); },
    };
    gates.push(gate);
    interactables.push({ kind: 'gate', gate, pos: gate.inside.clone(), radius: 2.6 });
  }

  // --- Rise spawns (floor risers, one per zone) ---
  const riseSpawns = [];
  for (const [x, z, zone] of [[-31, 31, 'south'], [31, -31, 'north']]) {
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.8, 16), gateGlowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(x, 0.02, z);
    scene.add(glow);
    riseSpawns.push({ pos: new THREE.Vector3(x, 0, z), zone });
  }

  // --- Central platform with stair blocks ---
  box(wallMat, 0, 1.5, 0, 11, 3, 11);
  box(darkMat, 0, 0.5, -7.5, 5, 1, 4);
  box(darkMat, 0, 1.0, -6.25, 5, 2, 1.5);
  box(darkMat, 0, 0.5, 7.5, 5, 1, 4);
  box(darkMat, 0, 1.0, 6.25, 5, 2, 1.5);
  for (const [px, pz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
    box(darkMat, px, 3.6, pz, 0.25, 1.2, 0.25, false);
  }

  // --- Overclock station (needs power) ---
  const ocMat = new THREE.MeshStandardMaterial({ color: 0x181c22, emissive: 0x37d3e0, emissiveIntensity: 0.05, roughness: 0.5 });
  const oc = box(ocMat, 0, 3 + 0.65, 0, 1.6, 1.3, 1.1);
  const ocLight = new THREE.PointLight(0x37d3e0, 0, 10, 2);
  ocLight.position.set(0, 4.6, 0);
  scene.add(ocLight);
  const ocLabel = makeTextSprite('OVERCLOCK — § 5000', '#37d3e0', 34);
  ocLabel.position.set(0, 5.1, 0);
  scene.add(ocLabel);
  interactables.push({ kind: 'overclock', price: 5000, pos: new THREE.Vector3(0, 3, 0), radius: 2.6, needsPower: true });

  // --- Side sheds ---
  const shed = (cx, cz) => {
    const s = Math.sign(cx);
    box(wallMat, cx + s * 3, 2, cz, 0.6, 4, 10);
    box(wallMat, cx, 2, cz - 5, 6, 4, 0.6);
    box(wallMat, cx, 2, cz + 5, 6, 4, 0.6);
    box(darkMat, cx, 4.1, cz, 7, 0.3, 11, false);
    colliders.push({
      min: new THREE.Vector3(cx - 3.5, 3.95, cz - 5.5),
      max: new THREE.Vector3(cx + 3.5, 4.25, cz + 5.5),
    });
  };
  shed(24, -14); // north shed
  shed(-24, 14); // south shed

  // --- Crates ---
  const crates = [
    [10, 1, 14, 2, 2, 2], [12.2, 1, 14.4, 2, 2, 2], [11, 2.6, 14.2, 1.6, 1.2, 1.6],
    [-14, 1, -10, 2.4, 2, 2.4], [-14, 2.5, -10, 1.6, 1, 1.6],
    [16, 0.9, -18, 3, 1.8, 1.6],
    [-8, 1, 20, 2, 2, 2], [-5.6, 0.8, 20.5, 1.6, 1.6, 1.6],
    [-22, 1, -22, 2.6, 2, 2.6],
    [20, 1, 22, 2.2, 2, 2.2],
    [6, 0.75, -13, 1.5, 1.5, 1.5],
    [-18, 0.9, 4, 1.8, 1.8, 1.8],
  ];
  for (const [x, y, z, sx, sy, sz] of crates) box(crateMat, x, y, z, sx, sy, sz);

  // --- Lamp posts ---
  const postMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.8 });
  for (const [x, z] of [[-20, -20], [20, -20], [-20, 20], [20, 20], [0, -26], [0, 26]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6, 6), postMat);
    post.position.set(x, 3, z);
    scene.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffb45e }));
    bulb.position.set(x, 5.9, z);
    scene.add(bulb);
    const l = new THREE.PointLight(0xff9a3c, 42, 30, 2);
    l.position.set(x, 5.6, z);
    scene.add(l);
  }

  // --- Wall-buy weapons (south zone: viper, bulwark; north zone: ronin, havoc) ---
  const wallBuys = [
    { id: 'viper', name: 'VIPER SMG', price: 1250, kind: 'smg', pos: [-18.5, 2.2, A - 0.56], ry: Math.PI },
    { id: 'bulwark', name: 'BULWARK-12', price: 1500, kind: 'shotgun', pos: [-24 + 2.65, 2.2, 14], ry: -Math.PI / 2 },
    { id: 'ronin', name: 'RONIN-7', price: 1750, kind: 'rifle', pos: [24 - 2.65, 2.2, -14], ry: Math.PI / 2 },
    { id: 'havoc', name: 'HAVOC LMG', price: 3500, kind: 'lmg', pos: [18.5, 2.2, -A + 0.56], ry: 0 },
  ];
  for (const wb of wallBuys) {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.7),
      new THREE.MeshBasicMaterial({ map: makeBuyTexture(wb.name, wb.price, wb.kind), transparent: true })
    );
    panel.position.set(...wb.pos);
    panel.rotation.y = wb.ry;
    scene.add(panel);
    interactables.push({
      kind: 'weapon', weaponId: wb.id, price: wb.price,
      pos: new THREE.Vector3(wb.pos[0], 0, wb.pos[2]), radius: 3.0,
    });
  }

  // --- Frag wall-buy (spawn zone) ---
  const fragPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.1),
    new THREE.MeshBasicMaterial({ map: makeBuyTexture('FRAGS x4', 250, 'frag'), transparent: true })
  );
  fragPanel.position.set(9, 2, A - 0.56);
  fragPanel.rotation.y = Math.PI;
  scene.add(fragPanel);
  interactables.push({ kind: 'frags', price: 250, pos: new THREE.Vector3(9, 0, A - 1), radius: 2.6 });

  // --- Perk stations ---
  const perkDefs = [
    { id: 'stim', name: 'STIM-PACK', color: 0xd92b2b, price: 2500, pos: [24, -18.5], desc: 'HEALTH TO 250', needsPower: true },
    { id: 'hands', name: 'FAST HANDS', color: 0x37d3e0, price: 3000, pos: [-24, 18.5], desc: 'FASTER RELOADS', needsPower: true },
    { id: 'hollow', name: 'HOLLOW POINTS', color: 0xffc02a, price: 2000, pos: [-24, 9.5], desc: '+50% DAMAGE', needsPower: true },
    { id: 'light', name: 'LIGHTFOOT', color: 0xa96cff, price: 2000, pos: [24, -9.5], desc: '+MOVE SPEED', needsPower: true },
    { id: 'mule', name: 'PACK MULE', color: 0x2a9d5c, price: 4000, pos: [20, -25.5], desc: 'CARRY A 3RD WEAPON', needsPower: true },
    { id: 'nettle', name: 'NETTLE JACKET', color: 0x88c057, price: 4000, pos: [-28, 25.5], desc: 'ATTACKERS GET SNARED', needsPower: true },
    { id: 'second', name: 'SECOND WIND', color: 0xe8e8e8, price: 500, pos: [8, 24], desc: 'SELF-REVIVE (3 STOCK)', needsPower: false },
  ];
  const perkStations = [];
  for (const p of perkDefs) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x14161a, emissive: p.color, emissiveIntensity: p.needsPower ? 0.06 : 0.5, roughness: 0.5,
    });
    const m = box(mat, p.pos[0], 0.95, p.pos[1], 0.9, 1.9, 0.9);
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

  // --- Power switch (north zone, far corner) ---
  const powerMat = new THREE.MeshStandardMaterial({ color: 0x22262c, emissive: 0xff3020, emissiveIntensity: 0.5, roughness: 0.6 });
  box(powerMat, 28, 1.1, -28, 1.4, 2.2, 0.8);
  const powerLabel = makeTextSprite('POWER', '#ff5040', 40);
  powerLabel.position.set(28, 3, -28);
  scene.add(powerLabel);
  interactables.push({ kind: 'power', pos: new THREE.Vector3(28, 0, -28), radius: 2.6 });

  // --- Mystery crate: two spots, one active ---
  const mysteryMat = new THREE.MeshStandardMaterial({
    color: 0x2a2416, emissive: 0xff8a1e, emissiveIntensity: 0.35, roughness: 0.6,
  });
  const boxSpots = [];
  for (const [x, z, zone] of [[-18, 20, 'south'], [14, -22, 'north']]) {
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

  // --- Chip dispenser ("gobblegum" stand-in) ---
  const chipMat = new THREE.MeshStandardMaterial({ color: 0x1a1420, emissive: 0xd94fd9, emissiveIntensity: 0.5, roughness: 0.5 });
  box(chipMat, -8, 0.95, 24, 0.9, 1.9, 0.9);
  const chipLight = new THREE.PointLight(0xd94fd9, 10, 8, 2);
  chipLight.position.set(-8, 2.4, 24);
  scene.add(chipLight);
  const chipLabel = makeTextSprite('STIM CHIPS — § 500', '#d94fd9', 30);
  chipLabel.position.set(-8, 2.8, 24);
  scene.add(chipLabel);
  interactables.push({ kind: 'chips', price: 500, pos: new THREE.Vector3(-8, 0, 24), radius: 2.4 });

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
    playerSpawn: new THREE.Vector3(0, 0, 16),
    arenaHalf: ARENA_HALF,
  };
}
