// Zombie entities + round-based horde manager.
// States: rising → (toBarrier → tearing → vaulting) → chase / wander → dead.
import * as THREE from 'three';
import { SFX } from './audio.js';

const SKIN_COLORS = [0x7e9a6a, 0x958f70, 0x7a86a3, 0x8f7aa6];
const CLOTH_COLORS = [0x4d525c, 0x5c4c39, 0x3c5360, 0x51405f];
const UP = new THREE.Vector3(0, 1, 0);

// Classic curve: 150 at round 1, +100 per round through 9, then x1.1 per round.
export function zombieHp(round) {
  if (round < 10) return 150 + (round - 1) * 100;
  return Math.round(950 * Math.pow(1.1, round - 9));
}

// Solo per-round zombie counts, low early rounds then ~24 x 0.15 x round.
export function countForRound(r) {
  if (r === 1) return 6;
  if (r === 2) return 9;
  if (r === 3) return 13;
  if (r === 4) return 16;
  return Math.floor(3.6 * r);
}

export class Zombie {
  constructor(spawn, round, colliders, arenaHalf, opts = {}) {
    this.colliders = colliders;
    this.arenaHalf = arenaHalf;
    this.boss = !!opts.boss;
    this.hp = this.boss ? zombieHp(round) * 10 : zombieHp(round);
    this.maxHp = this.hp;
    this.dead = false;
    this.removeMe = false;
    this.attackCd = 0;
    this.hitFlash = 0;
    this.deathT = 0;
    this.phase = Math.random() * 10;
    this.avoidDir = 0;
    this.avoidT = 0;
    this.slowT = 0;
    this.wanderT = 0;
    this.wanderDir = new THREE.Vector3(1, 0, 0);
    this.y = 0;
    this.damageVal = this.boss ? 90 : 50;

    if (this.boss) {
      this.speed = 2.3;
    } else {
      const r = Math.random();
      const sprintChance = round >= 4 ? Math.min(0.08 + (round - 4) * 0.05, 0.4) : 0;
      const runChance = Math.min(0.18 + round * 0.06, 0.75);
      if (r < sprintChance) this.speed = 4.6 + Math.random() * 0.5;
      else if (r < sprintChance + runChance) this.speed = 2.6 + Math.random() * 0.7 + Math.min(round * 0.04, 0.8);
      else this.speed = 1.5 + Math.random() * 0.5 + Math.min(round * 0.03, 0.6);
    }

    // Spawn descriptor: {gate} = barricaded window, {pos} = floor riser
    this.gate = spawn.gate || null;
    const base = this.gate ? this.gate.outside : spawn.pos;
    this.pos = base.clone();
    this.pos.x += (Math.random() - 0.5) * 1.6;
    this.pos.z += (Math.random() - 0.5) * 1.6;
    this.state = 'rising';
    this.riseT = 1.2;
    this.tearT = 0;
    this.vaultT = 0;

    this.buildMesh();
    this.group.position.set(this.pos.x, -1.6, this.pos.z);
  }

  buildMesh() {
    const skin = this.boss ? 0x7a3030 : SKIN_COLORS[Math.floor(Math.random() * SKIN_COLORS.length)];
    const cloth = this.boss ? 0x351a1a : CLOTH_COLORS[Math.floor(Math.random() * CLOTH_COLORS.length)];
    this.skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.9, transparent: true });
    this.clothMat = new THREE.MeshStandardMaterial({ color: cloth, roughness: 0.95, transparent: true });

    const g = new THREE.Group();

    // hunched torso
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.3), this.clothMat);
    this.torso.position.y = 1.08;
    this.torso.rotation.x = 0.18;
    this.torso.userData.zombie = this;
    g.add(this.torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.3), this.skinMat);
    head.position.set(0, 1.6, 0.1);
    head.rotation.x = 0.15;
    head.userData.zombie = this;
    head.userData.head = true;
    g.add(head);

    const eyeMat = new THREE.MeshBasicMaterial({ color: this.boss ? 0xff2020 : 0xff7a00 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.02), eyeMat);
      eye.position.set(s * 0.075, 1.63, 0.26);
      g.add(eye);
    }

    this.arms = [];
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.36, 1.36, 0.06);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.58, 0.13), this.skinMat);
      arm.position.y = -0.26;
      arm.userData.zombie = this;
      pivot.add(arm);
      pivot.rotation.x = -1.35;
      g.add(pivot);
      this.arms.push(pivot);
    }

    this.legs = [];
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.15, 0.72, 0);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.72, 0.17), this.clothMat);
      leg.position.y = -0.36;
      leg.userData.zombie = this;
      pivot.add(leg);
      g.add(pivot);
      this.legs.push(pivot);
    }

    const scale = this.boss ? 1.9 : 0.95 + Math.random() * 0.14;
    g.scale.setScalar(scale);
    this.scaleF = scale;

    this.group = g;
    this.hitMeshes = [];
    g.traverse((o) => { if (o.isMesh && o.userData.zombie) this.hitMeshes.push(o); });
  }

  takeDamage(amt, isHead) {
    if (this.dead) return 0;
    this.hp -= amt;
    this.hitFlash = 0.12;
    if (this.hp <= 0) {
      this.dead = true;
      this.deathT = 0.5;
      SFX.zdie();
      return isHead ? 2 : 1;
    }
    return 0;
  }

  get attackRange() { return this.boss ? 2.5 : 1.75; }

  // Highest collider top the zombie can stand on / step up to.
  supportY() {
    let best = 0;
    const m = 0.15;
    for (const c of this.colliders) {
      if (
        this.pos.x > c.min.x - m && this.pos.x < c.max.x + m &&
        this.pos.z > c.min.z - m && this.pos.z < c.max.z + m
      ) {
        const top = c.max.y;
        if (top <= this.y + 1.05 && top > best) best = top;
      }
    }
    return best;
  }

  update(dt, playerPos, targetable, others, onAttack) {
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      const f = this.hitFlash > 0 ? 0.9 : 0;
      this.skinMat.emissive.setRGB(f, 0, 0);
      this.clothMat.emissive.setRGB(f, 0, 0);
    }
    if (this.slowT > 0) this.slowT -= dt;

    if (this.dead) {
      this.deathT -= dt;
      const k = 1 - Math.max(this.deathT, 0) / 0.5;
      this.group.rotation.x = -k * Math.PI / 2;
      this.group.position.y = this.y - k * 0.4;
      const fade = Math.max(0, Math.min(1, (this.deathT + 0.35) / 0.35));
      this.skinMat.opacity = fade;
      this.clothMat.opacity = fade;
      if (this.deathT <= -0.35) this.removeMe = true;
      return;
    }

    // --- Spawn pipeline ---
    if (this.state === 'rising') {
      this.riseT -= dt;
      const k = Math.max(this.riseT / 1.2, 0);
      this.group.position.set(this.pos.x, -1.6 * k, this.pos.z);
      if (this.riseT <= 0) this.state = this.gate ? 'toBarrier' : 'chase';
      return;
    }

    if (this.state === 'toBarrier') {
      const to = this.gate.pos.clone().sub(this.pos).setY(0);
      const d = to.length();
      if (d < 1.0) {
        this.state = this.gate.boards > 0 ? 'tearing' : 'vaulting';
        this.tearT = 0.8;
        this.vaultT = 0;
      } else {
        to.normalize();
        this.pos.addScaledVector(to, Math.min(this.speed, 2.2) * dt);
        this.group.rotation.y = Math.atan2(to.x, to.z);
      }
      this.animate(dt);
      this.group.position.set(this.pos.x, this.y, this.pos.z);
      return;
    }

    if (this.state === 'tearing') {
      if (this.gate.boards <= 0) {
        this.state = 'vaulting';
        this.vaultT = 0;
      } else {
        this.tearT -= dt;
        // arms rip at the boards
        this.arms[0].rotation.x = -1.1 + Math.sin(this.phase * 6) * 0.5;
        this.arms[1].rotation.x = -1.1 - Math.sin(this.phase * 6) * 0.5;
        this.phase += dt * 2.5;
        if (this.tearT <= 0) {
          this.tearT = 1.5;
          this.gate.boards--;
          this.gate.syncPlanks();
          SFX.plank();
        }
      }
      return;
    }

    if (this.state === 'vaulting') {
      this.vaultT += dt / 0.7;
      const k = Math.min(this.vaultT, 1);
      this.pos.lerpVectors(this.gate.outside, this.gate.inside, k);
      this.group.position.set(this.pos.x, Math.sin(k * Math.PI) * 1.1, this.pos.z);
      if (k >= 1) this.state = 'chase';
      return;
    }

    // --- Vertical support (climb stairs, fall off ledges) ---
    const sup = this.supportY();
    if (sup > this.y) this.y = Math.min(this.y + 3.0 * dt, sup);
    else this.y = Math.max(this.y - 8 * dt, sup);

    const effSpeed = this.speed * (this.slowT > 0 ? 0.2 : 1);
    const toPlayer = new THREE.Vector3(playerPos.x - this.pos.x, 0, playerPos.z - this.pos.z);
    const dist = toPlayer.length();

    this.attackCd = Math.max(0, this.attackCd - dt);

    if (!targetable) {
      // player downed/protected: shamble around aimlessly
      this.wanderT -= dt;
      if (this.wanderT <= 0) {
        this.wanderT = 1.5 + Math.random() * 2;
        const a = Math.random() * Math.PI * 2;
        this.wanderDir.set(Math.cos(a), 0, Math.sin(a));
      }
      this.moveWithCollision(this.wanderDir.x * effSpeed * 0.35 * dt, this.wanderDir.z * effSpeed * 0.35 * dt);
      this.group.rotation.y = Math.atan2(this.wanderDir.x, this.wanderDir.z);
      this.clampAndAnimate(dt, effSpeed * 0.35);
      return;
    }

    // attack when close (vertically reachable too)
    if (dist < this.attackRange && Math.abs(playerPos.y - this.y) < 1.7 && this.attackCd <= 0) {
      this.attackCd = 1.0;
      onAttack(this.damageVal, this);
      this.arms.forEach((a) => (a.rotation.x = -1.8));
    }

    if (dist > 0.6) {
      let dir = toPlayer.normalize();

      this.avoidT -= dt;
      const probe = new THREE.Vector3(this.pos.x + dir.x * 1.1, this.y + 0.9, this.pos.z + dir.z * 1.1);
      if (this.pointBlocked(probe)) {
        if (this.avoidT <= 0) {
          const left = dir.clone().applyAxisAngle(UP, 0.9);
          const lBlocked = this.pointBlocked(new THREE.Vector3(this.pos.x + left.x * 1.2, this.y + 0.9, this.pos.z + left.z * 1.2));
          this.avoidDir = lBlocked ? -0.9 : 0.9;
          this.avoidT = 0.45;
        }
      }
      if (this.avoidT > 0) dir.applyAxisAngle(UP, this.avoidDir);

      for (const o of others) {
        if (o === this || o.dead || o.state !== 'chase') continue;
        const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 0.81 && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          dir.x += (dx / d) * 0.45;
          dir.z += (dz / d) * 0.45;
        }
      }
      dir.normalize();

      this.moveWithCollision(dir.x * effSpeed * dt, dir.z * effSpeed * dt);
      this.group.rotation.y = Math.atan2(dir.x, dir.z);
    }

    this.clampAndAnimate(dt, effSpeed);
  }

  clampAndAnimate(dt, speed) {
    const A = this.arenaHalf - 0.6;
    this.pos.x = Math.max(-A, Math.min(A, this.pos.x));
    this.pos.z = Math.max(-A, Math.min(A, this.pos.z));
    this.phase += dt * (2.2 + speed * 1.9);
    this.animate(dt);
    this.group.position.set(this.pos.x, this.y + Math.abs(Math.sin(this.phase)) * 0.045, this.pos.z);
  }

  animate(dt) {
    const sw = Math.sin(this.phase);
    this.legs[0].rotation.x = sw * 0.55;
    this.legs[1].rotation.x = -sw * 0.55;
    this.arms[0].rotation.x += (-1.35 + Math.sin(this.phase * 0.9) * 0.18 - this.arms[0].rotation.x) * Math.min(8 * dt, 1);
    this.arms[1].rotation.x += (-1.35 - Math.sin(this.phase * 0.9) * 0.18 - this.arms[1].rotation.x) * Math.min(8 * dt, 1);
    this.group.rotation.z = Math.sin(this.phase * 0.5) * 0.07;
  }

  pointBlocked(p) {
    for (const c of this.colliders) {
      if (c.max.y < this.y + 0.4) continue;
      if (c.max.y <= this.y + 1.05) continue; // can step onto it instead
      if (
        p.x > c.min.x - 0.3 && p.x < c.max.x + 0.3 &&
        p.z > c.min.z - 0.3 && p.z < c.max.z + 0.3 &&
        p.y > c.min.y && p.y < c.max.y
      ) return true;
    }
    return false;
  }

  moveWithCollision(dx, dz) {
    const r = 0.32 * this.scaleF;
    this.pos.x += dx;
    for (const c of this.colliders) {
      if (c.min.y > this.y + 1.4 || c.max.y < this.y + 0.15) continue;
      if (c.max.y <= this.y + 1.05) continue; // steppable — vertical logic handles it
      if (
        this.pos.x + r > c.min.x && this.pos.x - r < c.max.x &&
        this.pos.z + r > c.min.z && this.pos.z - r < c.max.z
      ) {
        this.pos.x = dx > 0 ? c.min.x - r : c.max.x + r;
      }
    }
    this.pos.z += dz;
    for (const c of this.colliders) {
      if (c.min.y > this.y + 1.4 || c.max.y < this.y + 0.15) continue;
      if (c.max.y <= this.y + 1.05) continue;
      if (
        this.pos.x + r > c.min.x && this.pos.x - r < c.max.x &&
        this.pos.z + r > c.min.z && this.pos.z - r < c.max.z
      ) {
        this.pos.z = dz > 0 ? c.min.z - r : c.max.z + r;
      }
    }
  }
}

export class Horde {
  constructor(scene, map) {
    this.scene = scene;
    this.map = map;
    this.round = 0;
    this.toSpawn = 0;
    this.alive = [];
    this.spawnCd = 0;
    this.groanCd = 2;
    this.unlocked = { south: true, north: false };
    this.bossPending = false;
    this.spawnedThisRound = 0;
    this.onRoundStart = null;
    this.onBoss = null;
  }

  startRound(r) {
    this.round = r;
    this.toSpawn = countForRound(r);
    this.spawnCd = 1.2;
    this.spawnedThisRound = 0;
    this.bossPending = r % 5 === 0;
    if (this.onRoundStart) this.onRoundStart(r);
  }

  get concurrentCap() { return Math.min(8 + this.round * 2, 24); }
  get spawnInterval() { return Math.max(2.0 - this.round * 0.1, 0.5); }
  get remaining() { return this.toSpawn + this.alive.filter((z) => !z.dead).length + (this.bossPending ? 1 : 0); }

  activeSpawns(playerPos) {
    const list = [];
    for (const g of this.map.gates) {
      if (this.unlocked[g.zone]) list.push({ gate: g, pos: g.pos });
    }
    for (const r of this.map.riseSpawns) {
      if (this.unlocked[r.zone]) list.push({ pos: r.pos });
    }
    list.sort((a, b) => a.pos.distanceTo(playerPos) - b.pos.distanceTo(playerPos));
    return list;
  }

  spawnOne(playerPos, opts = {}) {
    const spawns = this.activeSpawns(playerPos);
    if (!spawns.length) return null;
    const pick = spawns[Math.floor(Math.random() * Math.min(3, spawns.length))];
    const z = new Zombie(pick, this.round, this.map.colliders, this.map.arenaHalf, opts);
    this.scene.add(z.group);
    this.alive.push(z);
    return z;
  }

  killAll() {
    let n = 0;
    for (const z of this.alive) {
      if (!z.dead) { z.takeDamage(999999, false); n++; }
    }
    return n;
  }

  update(dt, playerPos, targetable, onAttack) {
    if (this.toSpawn > 0) {
      this.spawnCd -= dt;
      if (this.spawnCd <= 0 && this.alive.filter((z) => !z.dead).length < this.concurrentCap) {
        this.spawnCd = this.spawnInterval;
        this.toSpawn--;
        this.spawnedThisRound++;
        this.spawnOne(playerPos);
        // boss enters a few spawns into its round
        if (this.bossPending && this.spawnedThisRound === 3) {
          this.bossPending = false;
          this.spawnOne(playerPos, { boss: true });
          SFX.bossRoar();
          if (this.onBoss) this.onBoss();
        }
      }
    } else if (this.bossPending) {
      // tiny rounds: boss still shows up
      this.bossPending = false;
      this.spawnOne(playerPos, { boss: true });
      SFX.bossRoar();
      if (this.onBoss) this.onBoss();
    }

    for (const z of this.alive) {
      z.update(dt, playerPos, targetable, this.alive, onAttack);
    }
    for (let i = this.alive.length - 1; i >= 0; i--) {
      if (this.alive[i].removeMe) {
        this.scene.remove(this.alive[i].group);
        this.alive.splice(i, 1);
      }
    }

    this.groanCd -= dt;
    if (this.groanCd <= 0) {
      this.groanCd = 1.2 + Math.random() * 2.2;
      const live = this.alive.filter((z) => !z.dead && z.state !== 'rising');
      if (live.length) {
        const z = live[Math.floor(Math.random() * live.length)];
        const d = z.pos.distanceTo(playerPos);
        SFX.zgroan(Math.max(0.04, 0.3 - d * 0.008));
      }
    }
  }
}
