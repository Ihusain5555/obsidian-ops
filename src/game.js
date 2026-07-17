// Core game orchestration: loop, input, shooting, buying, doors/power,
// barriers, downs/revives, grenades, chips, power-ups, rounds.
import * as THREE from 'three';
import { buildMap } from './map.js';
import { Player } from './player.js';
import { Horde } from './zombies.js';
import { HUD } from './hud.js';
import { SFX } from './audio.js';
import { WEAPONS, DEATH_MACHINE, makeWeaponState, buildViewmodel, rollBox, displayName } from './weapons.js';
import { META } from './meta.js';

const POWERUP_DEFS = {
  maxammo: { label: 'MAX AMMO', color: 0x37d3e0, weight: 1 },
  nuke: { label: 'NUKE', color: 0xff5522, weight: 0.8 },
  double: { label: 'DOUBLE POINTS', color: 0xffc02a, weight: 1 },
  insta: { label: 'INSTA-KILL', color: 0xd92b2b, weight: 1 },
  carpenter: { label: 'CARPENTER', color: 0xc08040, weight: 0.8 },
  firesale: { label: 'FIRE SALE', color: 0x40c080, weight: 0.5 },
  dm: { label: 'SHREDDER', color: 0xff8a1e, weight: 0.5 },
};

const CHIPS = [
  { id: 'surge', name: 'ADRENAL SURGE', desc: '30s faster moving + reloading' },
  { id: 'iron', name: 'IRON SKIN', desc: 'Absorb the next 3 hits' },
  { id: 'dice', name: 'LOADED DICE', desc: 'Next crate spin is free' },
  { id: 'frenzy', name: 'BULLET FRENZY', desc: '20s of infinite ammo' },
  { id: 'phoenix', name: 'PHOENIX CHIP', desc: 'Next down: instant self-revive, keep perks' },
  { id: 'change', name: 'POCKET CHANGE', desc: 'Instant +1000 points' },
];

class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseDown = false;
    this.rightDown = false;
  }
  consume(action) {
    if (this.pressed.has(action)) {
      this.pressed.delete(action);
      return true;
    }
    return false;
  }
}

export class Game {
  constructor(canvas, settings, callbacks) {
    this.canvas = canvas;
    this.settings = settings;
    this.cb = callbacks;
    this.playing = false;
    this.paused = false;
    this.disposed = false;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.35;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.fov, window.innerWidth / window.innerHeight, 0.08, 250);

    this.map = buildMap(this.scene);
    this.player = new Player(this.camera, this.map.colliders);
    this.horde = new Horde(this.scene, this.map);
    this.horde.onRoundStart = (r) => {
      HUD.setRound(r);
      HUD.announce(r % 5 === 0 ? 'ROUND ' + r : 'ROUND ' + r, r % 5 === 0 ? 'SOMETHING BIG IS COMING' : '');
      SFX.roundStart();
      this.state.dropsThisRound = 0;
      this.state.repairPointsThisRound = 0;
    };
    this.horde.onBoss = () => HUD.announce('ABOMINATION', 'BRING IT DOWN', 2200);

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 140;

    this.vmRig = new THREE.Group();
    this.camera.add(this.vmRig);
    this.scene.add(this.camera);
    this.muzzleLight = new THREE.PointLight(0xffb45e, 0, 9, 2);
    this.camera.add(this.muzzleLight);
    this.muzzleLight.position.set(0.22, -0.18, -0.9);

    this.tracers = [];
    this.particles = [];
    this.projectiles = [];

    this.input = new Input();
    this.bindInput();

    this.state = null;
    this.lastT = performance.now();
    this.rafId = null;
    this.betweenRoundT = 0;
    this.deathTimer = -1;

    window.addEventListener('resize', this.onResize = () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  bindInput() {
    this.onKeyDown = (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (!this.input.keys.has(e.code)) {
        if (e.code === 'Space') this.input.pressed.add('jump');
        if (e.code === 'KeyC' || e.code === 'ControlLeft') this.input.pressed.add('slide');
        if (e.code === 'KeyR') this.input.pressed.add('reload');
        if (e.code === 'KeyE' || e.code === 'KeyF') this.input.pressed.add('use');
        if (e.code === 'KeyV') this.input.pressed.add('melee');
        if (e.code === 'KeyQ') this.input.pressed.add('swap');
        if (e.code === 'KeyG') this.input.pressed.add('nade');
        if (e.code === 'KeyT') this.input.pressed.add('chip');
        if (e.code === 'Digit1') this.input.pressed.add('slot1');
        if (e.code === 'Digit2') this.input.pressed.add('slot2');
        if (e.code === 'Digit3') this.input.pressed.add('slot3');
      }
      this.input.keys.add(e.code);
      if (e.code === 'Space') e.preventDefault();
    };
    this.onKeyUp = (e) => this.input.keys.delete(e.code);
    this.onMouseMove = (e) => {
      if (!this.pointerLocked() || !this.playing || this.paused) return;
      this.player.look(e.movementX, e.movementY, this.settings.sens);
    };
    this.onMouseDown = (e) => {
      if (!this.pointerLocked()) return;
      if (e.button === 0) this.input.mouseDown = true;
      if (e.button === 2) this.input.rightDown = true;
    };
    this.onMouseUp = (e) => {
      if (e.button === 0) this.input.mouseDown = false;
      if (e.button === 2) this.input.rightDown = false;
    };
    this.onWheel = () => {
      if (this.pointerLocked() && this.playing) this.input.pressed.add('swap');
    };
    this.onCtx = (e) => e.preventDefault();

    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('mousedown', this.onMouseDown);
    document.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('wheel', this.onWheel);
    document.addEventListener('contextmenu', this.onCtx);
  }

  pointerLocked() { return document.pointerLockElement === this.canvas; }

  start() {
    // clear leftovers from a previous run
    if (this.state) {
      for (const p of this.state.powerups) this.scene.remove(p.mesh);
      for (const pr of this.projectiles) this.scene.remove(pr.mesh);
      this.projectiles = [];
    }
    for (const z of this.horde.alive) this.scene.remove(z.group);
    this.horde.alive = [];
    this.horde.unlocked = { south: true, north: false };
    this.map.reset();

    this.state = {
      points: 650,
      totalEarned: 0,
      kills: 0,
      weapons: [makeWeaponState('mk1')],
      active: 0,
      fireCd: 0,
      reloadT: 0,
      reloadTotal: 1,
      swapT: 0,
      adsT: 0,
      dmgMult: 1,
      reloadMult: 1,
      perks: [],
      secondStock: 3,          // machine can sell 3 self-revives per run
      grenades: 2,
      chip: null,
      chipRound: 0,
      chipSurgeT: 0,
      ironHits: 0,
      freeBox: false,
      phoenix: false,
      infAmmoT: 0,
      dmT: 0,                  // death-machine timer
      dmSaved: null,
      webCd: 0,
      powerups: [],
      doubleT: 0,
      instaT: 0,
      fireSaleT: 0,
      boxBusy: 0,
      boxCycleCd: 0,
      boxUses: 0,
      boxOffer: null,          // {id, t}
      dropsThisRound: 0,
      repairPointsThisRound: 0,
      recoilPitch: 0,
      downState: null,         // {mode:'bleed'|'revive', t}
      graceT: 0,
      goldThisRun: 0,
    };
    this.player.pos.copy(this.map.playerSpawn);
    this.player.vel.set(0, 0, 0);
    this.player.health = 100;
    this.player.maxHealth = 100;
    this.player.dead = false;
    this.player.downed = false;
    this.player.yaw = Math.PI;
    this.player.pitch = 0;
    this.player.speedMult = 1;
    this.player.chipSpeedMult = 1;

    // --- Permanent meta upgrades (bought with Gold Coins) ---
    if (META.has('headstart')) this.state.points += 300;
    if (META.has('vitality')) this.player.maxHealth += 50;
    if (META.has('munitions')) this.state.grenades = Math.min(4, this.state.grenades + 2);
    if (META.has('fortune')) this.state.chip = CHIPS[Math.floor(Math.random() * CHIPS.length)];
    this.player.health = this.player.maxHealth;

    this.deathTimer = -1;

    this.equipViewmodel();
    this.horde.startRound(1);
    HUD.setPoints(this.state.points);
    HUD.setGold(META.gold);
    HUD.setPerks([]);
    HUD.setPowerups([]);
    HUD.setGrenades(this.state.grenades);
    HUD.setChip(this.state.chip);
    HUD.setDowned(false);
    HUD.show();
    HUD.announce('FORSAKEN YARD', 'SURVIVE');

    SFX.ambient();
    this.playing = true;
    this.paused = false;
    this.lastT = performance.now();
    if (!this.rafId) this.loop();
  }

  // ---------- Viewmodel ----------
  equipViewmodel() {
    while (this.vmRig.children.length) this.vmRig.remove(this.vmRig.children[0]);
    const def = this.state.dmT > 0 ? DEATH_MACHINE : this.activeWeapon().def;
    this.vm = buildViewmodel(def);
    this.vmRig.add(this.vm);
    this.vmBasePos = new THREE.Vector3(0.26, -0.24, -0.55);
    this.vmAdsPos = new THREE.Vector3(0, -0.155, -0.42);
    this.vm.position.copy(this.vmBasePos);
    this.vmKick = 0;
  }

  activeWeapon() { return this.state.weapons[this.state.active]; }
  currentDef() { return this.state.dmT > 0 ? DEATH_MACHINE : this.activeWeapon().def; }

  switchWeapon(idx) {
    if (this.state.dmT > 0) return;
    if (idx === this.state.active || !this.state.weapons[idx]) return;
    this.state.active = idx;
    this.state.reloadT = 0;
    this.state.swapT = 0.28;
    this.state.fireCd = 0.15;
    this.equipViewmodel();
  }

  cycleWeapon() {
    if (this.state.weapons.length < 2) return;
    this.switchWeapon((this.state.active + 1) % this.state.weapons.length);
  }

  // ---------- Shooting ----------
  tryFire(dt) {
    const s = this.state;
    const def = this.currentDef();
    const w = this.activeWeapon();
    s.fireCd -= dt;
    if (!this.input.mouseDown || s.reloadT > 0 || s.swapT > 0 || s.fireCd > 0 || this.player.dead) return;
    if (!def.auto) {
      if (this.semiHeld) return;
      this.semiHeld = true;
    }
    const usingDm = s.dmT > 0;
    const infinite = usingDm || s.infAmmoT > 0;
    if (!infinite && w.mag <= 0) {
      SFX.dry();
      s.fireCd = 0.25;
      this.startReload();
      return;
    }
    if (!infinite) w.mag--;
    s.fireCd = 60 / def.rpm;
    SFX.shot(def.sound);

    this.vmKick = 1;
    s.recoilPitch += def.recoil * (0.7 + Math.random() * 0.6);
    this.muzzleLight.intensity = 26;

    const moving = Math.hypot(this.player.vel.x, this.player.vel.z) > 2 || !this.player.onGround;
    const baseSpread = s.adsT > 0.6 ? def.adsSpread : def.spread * (moving ? 1.5 : 1);

    const targets = this.collectHitMeshes();
    for (let p = 0; p < def.pellets; p++) {
      const dir = new THREE.Vector3(0, 0, -1)
        .applyQuaternion(this.camera.quaternion)
        .add(new THREE.Vector3(
          (Math.random() - 0.5) * 2 * baseSpread,
          (Math.random() - 0.5) * 2 * baseSpread,
          (Math.random() - 0.5) * 2 * baseSpread
        ))
        .normalize();
      this.fireRay(dir, def, w, targets);
    }
  }

  collectHitMeshes() {
    const list = [];
    for (const z of this.horde.alive) {
      if (!z.dead && z.state !== 'rising') list.push(...z.hitMeshes);
    }
    list.push(...this.map.solidMeshes);
    return list;
  }

  fireRay(dir, def, w, targets) {
    const s = this.state;
    this.raycaster.set(this.camera.getWorldPosition(new THREE.Vector3()), dir);
    const hits = this.raycaster.intersectObjects(targets, false);
    const hit = hits[0];

    const muzzleWorld = this.vm.userData.muzzle.getWorldPosition(new THREE.Vector3());
    const end = hit ? hit.point : muzzleWorld.clone().add(dir.clone().multiplyScalar(80));
    this.spawnTracer(muzzleWorld, end, def.beam);

    if (!hit) return;
    const z = hit.object.userData.zombie;
    if (z) {
      const isHead = !!hit.object.userData.head;
      const mkMult = s.dmT > 0 ? 1 : (w.mkii ? 2.5 : 1);
      let dmg = def.dmg * mkMult * s.dmgMult * (isHead ? def.headMult : 1);
      if (s.instaT > 0) dmg = 999999;
      const killType = z.takeDamage(dmg, isHead);
      this.awardPoints(10);
      HUD.hitmarker(isHead);
      if (isHead) SFX.headshot(); else SFX.hit();
      this.spawnParticles(hit.point, 0x8a1111, 5);
      if (killType > 0) this.onKill(z, killType === 2);
    } else {
      this.spawnParticles(hit.point, 0xccb98a, 3);
    }
  }

  onKill(z, headshot) {
    const s = this.state;
    s.kills++;
    this.creditKillGold(z.boss);
    if (z.boss) {
      this.awardPoints(500);
      this.spawnPowerup(z.pos, true);
      HUD.announce('ABOMINATION DOWN', '+500', 1800);
      return;
    }
    this.awardPoints(headshot ? 100 : 60);
    if (Math.random() < 0.03 && s.dropsThisRound < 4) this.spawnPowerup(z.pos);
  }

  awardPoints(n) {
    const s = this.state;
    const amt = s.doubleT > 0 ? n * 2 : n;
    s.points += amt;
    s.totalEarned += amt;
    HUD.setPoints(s.points);
    HUD.pointsFeed(amt);
  }

  // Gold Coins: persistent meta currency, banked on every kill (kept between runs).
  creditKillGold(boss) {
    const n = META.killGold(boss);
    META.gold += n;
    this.state.goldThisRun += n;
    HUD.setGold(META.gold);
  }

  spendPoints(n) {
    if (n <= 0) return;
    this.state.points -= n;
    HUD.setPoints(this.state.points);
    HUD.pointsFeed(-n);
  }

  startReload() {
    const s = this.state;
    if (s.dmT > 0 || s.infAmmoT > 0) return;
    const w = this.activeWeapon();
    if (s.reloadT > 0 || w.mag >= w.def.mag || w.reserve <= 0) return;
    const surge = s.chipSurgeT > 0 ? 0.8 : 1;
    s.reloadT = w.def.reloadTime * s.reloadMult * surge;
    s.reloadTotal = s.reloadT;
    SFX.reload(s.reloadT);
  }

  finishReload() {
    const w = this.activeWeapon();
    const need = w.def.mag - w.mag;
    const take = Math.min(need, w.reserve);
    w.mag += take;
    w.reserve -= take;
  }

  tryMelee() {
    if (this.state.fireCd > 0 || this.state.reloadT > 0 || this.player.downed) return;
    this.state.fireCd = 0.5;
    SFX.melee();
    this.vmKick = 1.4;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    for (const z of this.horde.alive) {
      if (z.dead || z.state === 'rising') continue;
      const to = z.pos.clone().setY(z.y + 1.2).sub(origin);
      if (to.length() < 2.3 && to.normalize().dot(dir) > 0.55) {
        const dmg = this.state.instaT > 0 ? 999999 : 150;
        const killType = z.takeDamage(dmg, false);
        this.awardPoints(10);
        HUD.hitmarker(false);
        this.spawnParticles(z.pos.clone().setY(z.y + 1.2), 0x8a1111, 6);
        if (killType > 0) {
          this.state.kills++;
          this.creditKillGold(z.boss);
          if (z.boss) { this.awardPoints(500); this.spawnPowerup(z.pos, true); }
          else {
            this.awardPoints(130);
            if (Math.random() < 0.03 && this.state.dropsThisRound < 4) this.spawnPowerup(z.pos);
          }
        }
        break;
      }
    }
  }

  // ---------- Grenades ----------
  throwGrenade() {
    const s = this.state;
    if (s.grenades <= 0 || this.player.downed || this.player.dead) return;
    s.grenades--;
    HUD.setGrenades(s.grenades);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x2f3b2f, roughness: 0.6 })
    );
    const origin = this.camera.getWorldPosition(new THREE.Vector3()).addScaledVector(dir, 0.4);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      vel: dir.multiplyScalar(14).add(new THREE.Vector3(0, 3.5, 0)),
      fuse: 2.0,
    });
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.fuse -= dt;
      p.vel.y -= 20 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const grounded = p.mesh.position.y <= 0.1;
      if (grounded) {
        p.mesh.position.y = 0.1;
        p.vel.multiplyScalar(0.6);
        p.vel.y = 0;
      }
      if (p.fuse <= 0 || (grounded && p.fuse <= 1.2)) {
        this.explode(p.mesh.position.clone());
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  explode(pos) {
    SFX.explosion();
    this.player.shake = Math.min(this.player.shake + 0.5, 1);
    this.spawnParticles(pos.clone().setY(pos.y + 0.4), 0xff8a1e, 14);
    this.spawnParticles(pos.clone().setY(pos.y + 0.6), 0x333333, 8);
    const flash = new THREE.PointLight(0xffa040, 60, 16, 2);
    flash.position.copy(pos).setY(pos.y + 1);
    this.scene.add(flash);
    setTimeout(() => this.scene.remove(flash), 120);
    for (const z of this.horde.alive) {
      if (z.dead || z.state === 'rising') continue;
      const d = Math.hypot(z.pos.x - pos.x, z.pos.z - pos.z);
      if (d < 4.5) {
        const dmg = this.state.instaT > 0 ? 999999 : 600 * (1 - (d / 4.5) * 0.5);
        const killType = z.takeDamage(dmg, false);
        if (killType > 0) {
          this.state.kills++;
          this.creditKillGold(z.boss);
          if (z.boss) { this.awardPoints(500); this.spawnPowerup(z.pos, true); }
          else this.awardPoints(60);
        } else {
          this.awardPoints(10);
        }
      }
    }
  }

  // ---------- Tracers / particles ----------
  spawnTracer(from, to, beam) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({
      color: beam ? 0x37d3e0 : 0xffd489,
      transparent: true,
      opacity: beam ? 0.9 : 0.55,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, t: beam ? 0.22 : 0.06 });
  }

  spawnParticles(pos, color, n) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.05, 0.05),
        new THREE.MeshBasicMaterial({ color, transparent: true })
      );
      m.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        Math.random() * 3.5,
        (Math.random() - 0.5) * 4
      );
      this.scene.add(m);
      this.particles.push({ m, vel, t: 0.35 + Math.random() * 0.2 });
    }
  }

  // ---------- Power-ups ----------
  spawnPowerup(pos, guaranteed = false) {
    const s = this.state;
    if (!guaranteed) s.dropsThisRound++;
    const keys = Object.keys(POWERUP_DEFS);
    const total = keys.reduce((sum, k) => sum + POWERUP_DEFS[k].weight, 0);
    let r = Math.random() * total;
    let kind = keys[0];
    for (const k of keys) {
      r -= POWERUP_DEFS[k].weight;
      if (r <= 0) { kind = k; break; }
    }
    const def = POWERUP_DEFS[kind];
    const mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: def.color, emissiveIntensity: 1.2, roughness: 0.4 })
    );
    mesh.position.set(pos.x, 1, pos.z);
    const light = new THREE.PointLight(def.color, 8, 7, 2);
    mesh.add(light);
    this.scene.add(mesh);
    s.powerups.push({ kind, mesh, t: 28, phase: Math.random() * 6 });
  }

  applyPowerup(kind) {
    const s = this.state;
    SFX.powerup();
    HUD.announce(POWERUP_DEFS[kind].label, '', 1800);
    switch (kind) {
      case 'maxammo':
        // classic behavior: reserves refill, magazine does not
        for (const w of s.weapons) w.reserve = w.def.reserve;
        s.grenades = 4;
        HUD.setGrenades(4);
        break;
      case 'nuke': {
        SFX.nuke();
        const n = this.horde.killAll();
        s.kills += n;
        this.awardPoints(400);
        break;
      }
      case 'double': s.doubleT = 30; break;
      case 'insta': s.instaT = 30; break;
      case 'carpenter':
        for (const g of this.map.gates) { g.boards = 5; g.syncPlanks(); }
        this.awardPoints(200);
        break;
      case 'firesale': s.fireSaleT = 30; break;
      case 'dm':
        s.dmT = 30;
        s.reloadT = 0;
        this.equipViewmodel();
        break;
    }
  }

  // ---------- Downs & revives ----------
  onZombieAttack(dmg, zombie) {
    const s = this.state;
    if (this.player.dead || this.player.downed || s.graceT > 0) return;
    // Nettle Jacket: snare the attacker and nearby zombies
    if (s.perks.includes('nettle') && s.webCd <= 0) {
      s.webCd = 8;
      for (const z of this.horde.alive) {
        if (!z.dead && z.pos.distanceTo(zombie.pos) < 3.5) z.slowT = 4;
      }
    }
    // Iron Skin chip: absorb hits entirely
    if (s.ironHits > 0) {
      s.ironHits--;
      HUD.damageFlash(0.25);
      return;
    }
    this.player.applyDamage(dmg);
    HUD.damageFlash(0.85);
    if (this.player.health <= 0) this.enterDowned();
  }

  enterDowned() {
    const s = this.state;
    // Phoenix chip: instant self-revive, perks intact
    if (s.phoenix) {
      s.phoenix = false;
      this.player.health = this.player.maxHealth;
      s.graceT = 2;
      SFX.revive();
      HUD.announce('PHOENIX CHIP', 'REVIVED — PERKS KEPT', 2000);
      return;
    }
    this.player.downed = true;
    this.player.slideT = 0;
    s.adsT = 0;
    SFX.down();
    if (s.perks.includes('second')) {
      s.downState = { mode: 'revive', t: 4 };
      HUD.setDowned(true, 'SECOND WIND — GETTING BACK UP...');
    } else {
      s.downState = { mode: 'bleed', t: 10 };
      HUD.setDowned(true, 'BLEEDING OUT');
    }
  }

  clearPerksOnDown() {
    const s = this.state;
    s.perks = [];
    s.dmgMult = 1;
    s.reloadMult = 1;
    s.webCd = 0;
    this.player.speedMult = 1;
    this.player.maxHealth = 100;
    if (s.weapons.length > 2) {
      // Pack Mule lost: drop the 3rd weapon
      s.weapons.length = 2;
      if (s.active > 1) { s.active = 0; this.equipViewmodel(); }
    }
    HUD.setPerks([]);
  }

  updateDowned(dt) {
    const s = this.state;
    if (s.graceT > 0) s.graceT -= dt;
    if (!s.downState) return;
    s.downState.t -= dt;
    if (s.downState.t > 0) return;
    if (s.downState.mode === 'revive') {
      // Second Wind consumed; all perks lost (classic solo-revive behavior)
      this.clearPerksOnDown();
      this.player.downed = false;
      this.player.health = 100;
      s.graceT = 2.5;
      s.downState = null;
      HUD.setDowned(false);
      SFX.revive();
      HUD.announce('BACK UP', 'PERKS LOST', 2000);
    } else {
      s.downState = null;
      HUD.setDowned(false);
      this.player.dead = true;
    }
  }

  // ---------- Buying / interactions ----------
  updateInteract() {
    const s = this.state;
    let best = null, bestD = 99;
    for (const it of this.map.interactables) {
      const d = Math.hypot(this.player.pos.x - it.pos.x, this.player.pos.z - it.pos.z)
        + Math.abs(this.player.pos.y - (it.pos.y || 0)) * 0.7;
      if (d < it.radius && d < bestD) { best = it; bestD = d; }
    }
    this.currentInteract = best;

    if (!best || this.player.dead || this.player.downed) { HUD.interact(null); return; }

    let text = '', price = 0, valid = true;
    switch (best.kind) {
      case 'weapon': {
        const def = WEAPONS[best.weaponId];
        const owned = s.weapons.find((w) => w.id === best.weaponId);
        price = owned ? Math.floor(best.price / 2) : best.price;
        text = owned
          ? `Buy ammo — ${def.name} <span class="price">§ ${price}</span>`
          : `Buy ${def.name} <span class="price">§ ${price}</span>`;
        break;
      }
      case 'perk': {
        if (s.perks.includes(best.perkId)) { valid = false; break; }
        if (best.needsPower && !this.map.powerState.powerOn) {
          text = `<span class="price">REQUIRES POWER</span>`;
          price = Infinity;
          break;
        }
        if (best.perkId === 'second' && s.secondStock <= 0) {
          text = `SECOND WIND — <span class="price">OUT OF STOCK</span>`;
          price = Infinity;
          break;
        }
        if (s.perks.length >= 4) {
          text = `PERK LIMIT REACHED (4)`;
          price = Infinity;
          break;
        }
        price = best.price;
        text = `Buy ${best.name} (${best.desc}) <span class="price">§ ${price}</span>`;
        break;
      }
      case 'mystery': {
        if (s.boxBusy > 0) { valid = false; break; }
        if (s.boxOffer) {
          text = `Take ${WEAPONS[s.boxOffer.id].name} <span class="price">${Math.ceil(s.boxOffer.t)}s</span>`;
          price = 0;
          break;
        }
        price = s.freeBox ? 0 : (s.fireSaleT > 0 ? 10 : best.price);
        text = `Spin the Mystery Crate <span class="price">§ ${price}</span>`;
        break;
      }
      case 'overclock': {
        if (!this.map.powerState.powerOn) {
          text = `<span class="price">REQUIRES POWER</span>`;
          price = Infinity;
          break;
        }
        const w = this.activeWeapon();
        if (w.mkii) { valid = false; break; }
        price = best.price;
        text = `OVERCLOCK ${w.def.name} — 2.5x damage <span class="price">§ ${price}</span>`;
        break;
      }
      case 'door': {
        if (best.door.open) { valid = false; break; }
        price = best.price;
        text = `Open gate <span class="price">§ ${price}</span>`;
        break;
      }
      case 'power': {
        if (this.map.powerState.powerOn) { valid = false; break; }
        price = 0;
        text = `Flip the POWER switch`;
        break;
      }
      case 'gate': {
        if (best.gate.boards >= 5) { valid = false; break; }
        price = 0;
        text = `Repair barrier <span class="price">+10</span>`;
        break;
      }
      case 'chips': {
        if (s.chip) { text = 'CHIP ALREADY HELD — press T to use it'; price = Infinity; break; }
        if (s.chipRound === this.horde.round) { text = 'CHIP DISPENSER — one per round'; price = Infinity; break; }
        price = best.price;
        text = `Buy a random Stim Chip <span class="price">§ ${price}</span>`;
        break;
      }
      case 'frags': {
        if (s.grenades >= 4) { valid = false; break; }
        price = best.price;
        text = `Restock frag grenades <span class="price">§ ${price}</span>`;
        break;
      }
    }

    if (!valid) { HUD.interact(null); return; }
    const afford = price !== Infinity && s.points >= price;
    HUD.interact(text, price === 0 ? true : afford);

    if (this.input.consume('use')) {
      if (price === Infinity || !afford) { SFX.denied(); return; }
      this.doBuy(best, price);
    }
  }

  doBuy(it, price) {
    const s = this.state;
    switch (it.kind) {
      case 'weapon': {
        const owned = s.weapons.find((w) => w.id === it.weaponId);
        this.spendPoints(price);
        SFX.purchase();
        if (owned) owned.reserve = owned.def.reserve;
        else this.giveWeapon(it.weaponId);
        break;
      }
      case 'perk': {
        this.spendPoints(price);
        SFX.purchase();
        s.perks.push(it.perkId);
        HUD.setPerks(s.perks);
        switch (it.perkId) {
          case 'stim':
            this.player.maxHealth = 250;
            this.player.health = Math.min(this.player.health + 150, 250);
            break;
          case 'hands': s.reloadMult = 0.55; break;
          case 'hollow': s.dmgMult = 1.5; break;
          case 'light': this.player.speedMult = 1.15; break;
          case 'mule': break; // 3rd slot allowed by giveWeapon
          case 'nettle': s.webCd = 0; break;
          case 'second': s.secondStock--; break;
        }
        HUD.announce(it.name, it.desc, 1800);
        break;
      }
      case 'mystery': {
        if (s.boxOffer) {
          // take the offered weapon
          this.giveWeapon(s.boxOffer.id);
          s.boxOffer = null;
          break;
        }
        this.spendPoints(price);
        if (s.freeBox) s.freeBox = false;
        SFX.purchase();
        s.boxBusy = 2.6;
        s.boxCycleCd = 0;
        break;
      }
      case 'overclock': {
        const w = this.activeWeapon();
        this.spendPoints(price);
        SFX.overclock();
        w.mkii = true;
        w.mag = w.def.mag;
        w.reserve = w.def.reserve;
        HUD.announce(displayName(w), 'WEAPON OVERCLOCKED — 2.5x DAMAGE', 2200);
        break;
      }
      case 'door': {
        this.spendPoints(price);
        SFX.door();
        it.door.open = true;
        it.door.mesh.visible = false;
        it.door.label.visible = false;
        const ci = this.map.colliders.indexOf(it.door.collider);
        if (ci >= 0) this.map.colliders.splice(ci, 1);
        this.horde.unlocked.north = true;
        HUD.announce('GATE OPEN', 'NEW AREA — FIND THE POWER SWITCH', 2400);
        break;
      }
      case 'power': {
        this.map.setPowered(true);
        SFX.power();
        HUD.announce('POWER RESTORED', 'PERKS & OVERCLOCK ONLINE', 2600);
        break;
      }
      case 'gate': {
        it.gate.boards++;
        it.gate.syncPlanks();
        SFX.plank();
        if (s.repairPointsThisRound < 100) {
          s.repairPointsThisRound += 10;
          this.awardPoints(10);
        }
        break;
      }
      case 'chips': {
        this.spendPoints(price);
        SFX.chip();
        s.chipRound = this.horde.round;
        s.chip = CHIPS[Math.floor(Math.random() * CHIPS.length)];
        HUD.setChip(s.chip);
        HUD.announce(s.chip.name, s.chip.desc + ' — press T', 2600);
        break;
      }
      case 'frags': {
        this.spendPoints(price);
        SFX.purchase();
        s.grenades = 4;
        HUD.setGrenades(4);
        break;
      }
    }
  }

  useChip() {
    const s = this.state;
    if (!s.chip || this.player.dead || this.player.downed) return;
    const chip = s.chip;
    s.chip = null;
    HUD.setChip(null);
    SFX.chip();
    HUD.announce(chip.name, 'ACTIVE', 1600);
    switch (chip.id) {
      case 'surge':
        s.chipSurgeT = 30;
        this.player.chipSpeedMult = 1.25;
        break;
      case 'iron': s.ironHits = 3; break;
      case 'dice': s.freeBox = true; break;
      case 'frenzy': s.infAmmoT = 20; break;
      case 'phoenix': s.phoenix = true; break;
      case 'change': this.awardPoints(1000); break;
    }
  }

  giveWeapon(id) {
    const s = this.state;
    const w = makeWeaponState(id);
    const cap = s.perks.includes('mule') ? 3 : 2;
    if (s.weapons.length < cap) {
      s.weapons.push(w);
      s.active = s.weapons.length - 1;
    } else {
      s.weapons[s.active] = w;
    }
    this.equipViewmodel();
    HUD.announce(w.def.name, '', 1400);
  }

  updateMysteryBox(dt) {
    const s = this.state;
    if (s.boxOffer) {
      s.boxOffer.t -= dt;
      if (s.boxOffer.t <= 0) s.boxOffer = null; // left on the table
    }
    if (s.boxBusy <= 0) return;
    s.boxBusy -= dt;
    s.boxCycleCd -= dt;
    if (s.boxCycleCd <= 0 && s.boxBusy > 0) {
      s.boxCycleCd = 0.18;
      SFX.boxCycle();
    }
    if (s.boxBusy <= 0) {
      s.boxUses++;
      // teddy: box relocates, points refunded
      const teddyChance = s.boxUses > 2 ? Math.min(0.15 + s.boxUses * 0.04, 0.5) : 0;
      if (Math.random() < teddyChance) {
        SFX.teddy();
        this.awardPoints(950);
        const next = 1 - this.map.boxState.active;
        this.map.setBoxActive(next);
        s.boxUses = 0;
        HUD.announce('THE CRATE HAS MOVED', 'FIND IT', 2600);
        return;
      }
      SFX.boxReward();
      s.boxOffer = { id: rollBox(this.activeWeapon().id), t: 8 };
    }
  }

  // ---------- Main loop ----------
  loop() {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(() => this.loop());
    const now = performance.now();
    const dt = Math.min((now - this.lastT) / 1000, 0.05);
    this.lastT = now;
    if (!this.playing || this.paused) return;

    const s = this.state;
    const def = this.currentDef();

    if (!this.input.mouseDown) this.semiHeld = false;

    // timers
    if (s.doubleT > 0) s.doubleT -= dt;
    if (s.instaT > 0) s.instaT -= dt;
    if (s.fireSaleT > 0) s.fireSaleT -= dt;
    if (s.infAmmoT > 0) s.infAmmoT -= dt;
    if (s.webCd > 0) s.webCd -= dt;
    if (s.chipSurgeT > 0) {
      s.chipSurgeT -= dt;
      if (s.chipSurgeT <= 0) this.player.chipSpeedMult = 1;
    }
    if (s.dmT > 0) {
      s.dmT -= dt;
      if (s.dmT <= 0) this.equipViewmodel();
    }

    // reload / swap / actions
    if (this.input.consume('reload')) this.startReload();
    if (s.reloadT > 0) {
      s.reloadT -= dt;
      if (s.reloadT <= 0) this.finishReload();
    }
    if (s.swapT > 0) s.swapT -= dt;
    if (this.input.consume('swap')) this.cycleWeapon();
    if (this.input.consume('slot1')) this.switchWeapon(0);
    if (this.input.consume('slot2')) this.switchWeapon(1);
    if (this.input.consume('slot3')) this.switchWeapon(2);
    if (this.input.consume('melee')) this.tryMelee();
    if (this.input.consume('nade')) this.throwGrenade();
    if (this.input.consume('chip')) this.useChip();

    // ADS
    const wantAds = this.input.rightDown && s.reloadT <= 0 && !this.player.dead && !this.player.downed;
    s.adsT += (wantAds ? 1 : -1) * dt * 7;
    s.adsT = Math.max(0, Math.min(1, s.adsT));
    this.player.adsAmount = s.adsT;
    this.player.weaponMoveMult = def.moveMult;
    const targetFov = this.settings.fov + (def.adsFov - this.settings.fov) * s.adsT;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    // recoil recovery
    if (s.recoilPitch > 0) {
      const rec = Math.min(s.recoilPitch, dt * 0.35);
      this.player.pitch += rec * 0.5;
      s.recoilPitch -= rec + s.recoilPitch * dt * 6;
      if (s.recoilPitch < 0.0002) s.recoilPitch = 0;
    }

    this.player.update(dt, this.input);
    this.tryFire(dt);
    this.updateProjectiles(dt);
    this.updateDowned(dt);

    // viewmodel animation
    this.vmKick = Math.max(0, this.vmKick - dt * 9);
    const kickZ = this.vmKick * 0.06;
    const targetPos = this.vmBasePos.clone().lerp(this.vmAdsPos, s.adsT);
    targetPos.z += kickZ;
    if (this.player.downed) targetPos.y -= 0.1;
    if (s.reloadT > 0) {
      const k = Math.sin((1 - s.reloadT / s.reloadTotal) * Math.PI);
      targetPos.y -= k * 0.18;
      this.vm.rotation.x = -k * 0.5;
    } else if (s.swapT > 0) {
      targetPos.y -= (s.swapT / 0.28) * 0.3;
      this.vm.rotation.x = -(s.swapT / 0.28) * 0.6;
    } else {
      this.vm.rotation.x *= Math.max(0, 1 - 10 * dt);
      const t = now / 1000;
      targetPos.x += Math.sin(t * 1.1) * 0.0035 * (1 - s.adsT);
      targetPos.y += Math.cos(t * 1.7) * 0.0028 * (1 - s.adsT);
    }
    this.vm.position.lerp(targetPos, Math.min(14 * dt, 1));
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 320);

    // horde
    const targetable = !this.player.dead && !this.player.downed && s.graceT <= 0;
    this.horde.update(dt, this.player.pos, targetable, (dmg, z) => this.onZombieAttack(dmg, z));

    // round progression
    if (this.horde.remaining === 0 && this.playing && !this.player.dead) {
      this.betweenRoundT += dt;
      if (this.betweenRoundT > 5) {
        this.betweenRoundT = 0;
        this.horde.startRound(this.horde.round + 1);
      }
    } else {
      this.betweenRoundT = 0;
    }

    // power-up drops
    for (let i = s.powerups.length - 1; i >= 0; i--) {
      const p = s.powerups[i];
      p.t -= dt;
      p.phase += dt * 2.2;
      p.mesh.rotation.y += dt * 2.5;
      p.mesh.position.y = 1 + Math.sin(p.phase) * 0.14;
      p.mesh.visible = p.t > 6 || Math.sin(p.t * 10) > -0.3;
      const d = Math.hypot(
        this.player.pos.x - p.mesh.position.x,
        this.player.pos.z - p.mesh.position.z
      );
      if (d < 1.3 && Math.abs(this.player.pos.y) < 2 && !this.player.dead && !this.player.downed) {
        this.applyPowerup(p.kind);
        this.scene.remove(p.mesh);
        s.powerups.splice(i, 1);
      } else if (p.t <= 0) {
        this.scene.remove(p.mesh);
        s.powerups.splice(i, 1);
      }
    }

    // status chips
    const chips = [];
    if (s.doubleT > 0) chips.push({ label: '2X POINTS', timeLeft: s.doubleT });
    if (s.instaT > 0) chips.push({ label: 'INSTA-KILL', timeLeft: s.instaT, red: true });
    if (s.fireSaleT > 0) chips.push({ label: 'FIRE SALE', timeLeft: s.fireSaleT });
    if (s.dmT > 0) chips.push({ label: 'SHREDDER', timeLeft: s.dmT, red: true });
    if (s.infAmmoT > 0) chips.push({ label: '∞ AMMO', timeLeft: s.infAmmoT });
    if (s.chipSurgeT > 0) chips.push({ label: 'SURGE', timeLeft: s.chipSurgeT });
    if (s.ironHits > 0) chips.push({ label: `IRON SKIN ×${s.ironHits}` });
    HUD.setPowerups(chips);

    // tracers & particles
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.t -= dt;
      t.line.material.opacity *= 0.82;
      if (t.t <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t -= dt;
      p.vel.y -= 9 * dt;
      p.m.position.addScaledVector(p.vel, dt);
      p.m.material.opacity = Math.max(p.t * 3, 0);
      if (p.t <= 0) {
        this.scene.remove(p.m);
        this.particles.splice(i, 1);
      }
    }

    this.updateMysteryBox(dt);
    this.updateInteract();

    // HUD sync
    const w = this.activeWeapon();
    if (s.dmT > 0) HUD.setWeapon(DEATH_MACHINE.name, Infinity, Infinity, false);
    else HUD.setWeapon(displayName(w), s.infAmmoT > 0 ? Infinity : w.mag, w.reserve, w.mkii);
    HUD.setHealth(this.player.health, this.player.maxHealth);
    HUD.setFuel(this.player.fuel);
    const spreadPx = 5 + (s.adsT > 0.5 ? 1 : (Math.hypot(this.player.vel.x, this.player.vel.z) * 1.1 + this.vmKick * 9));
    HUD.setCrosshairSpread(Math.round(spreadPx));

    // death
    if (this.player.dead && this.deathTimer < 0) {
      this.deathTimer = 1.4;
      HUD.interact(null);
      HUD.setDowned(false);
    }
    if (this.deathTimer > 0) {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0) {
        this.playing = false;
        document.exitPointerLock();
        META.save();
        this.cb.onDead({
          round: this.horde.round,
          kills: s.kills,
          points: s.totalEarned,
          gold: s.goldThisRun,
          goldTotal: META.gold,
        });
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  setPaused(p) {
    this.paused = p;
    if (!p) this.lastT = performance.now();
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('mousedown', this.onMouseDown);
    document.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('contextmenu', this.onCtx);
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}
