// First-person controller: sprint, power slide, boost/thrust jump, AABB
// collision, downed-state crawl. Damage decisions live in game.js; this class
// only owns movement, camera, and raw health values.
import * as THREE from 'three';
import { SFX } from './audio.js';

const GRAVITY = 24;
const STEP_HEIGHT = 1.05;

export class Player {
  constructor(camera, colliders) {
    this.cam = camera;
    this.colliders = colliders;
    this.pos = new THREE.Vector3(0, 0, 16);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI;
    this.pitch = 0;
    this.onGround = true;
    this.fuel = 1;
    this.health = 100;
    this.maxHealth = 100;
    this.lastDamage = -99;
    this.dead = false;
    this.downed = false;
    this.slideT = 0;
    this.slideDir = new THREE.Vector3();
    this.slideCd = 0;
    this.speedMult = 1;      // perk modifier
    this.chipSpeedMult = 1;  // chip modifier
    this.weaponMoveMult = 1;
    this.adsAmount = 0;
    this.eyeHeight = 1.64;
    this.bobT = 0;
    this.shake = 0;
    this.radius = 0.42;
    this.boostSoundCd = 0;
  }

  look(dx, dy, sens) {
    const adsSlow = 1 - this.adsAmount * 0.35;
    this.yaw -= dx * 0.0022 * sens * adsSlow;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - dy * 0.0022 * sens * adsSlow));
  }

  get height() { return this.downed ? 0.9 : (this.slideT > 0 ? 1.15 : 1.8); }

  // Raw damage application only — downed/death logic is decided by game.js.
  applyDamage(amt) {
    this.health -= amt;
    this.lastDamage = performance.now() / 1000;
    this.shake = Math.min(this.shake + 0.35, 0.8);
    SFX.hurt();
    if (this.health < 0) this.health = 0;
  }

  update(dt, input) {
    const now = performance.now() / 1000;

    // Fast regen after a short delay (two-swipe downs need it)
    if (!this.dead && !this.downed && now - this.lastDamage > 2.2 && this.health < this.maxHealth) {
      this.health = Math.min(this.maxHealth, this.health + 60 * dt);
    }

    let fwd = 0, str = 0;
    if (input.keys.has('KeyW')) fwd += 1;
    if (input.keys.has('KeyS')) fwd -= 1;
    if (input.keys.has('KeyD')) str += 1;
    if (input.keys.has('KeyA')) str -= 1;
    const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    const wish = new THREE.Vector3(
      str * cosY - fwd * sinY,
      0,
      -str * sinY - fwd * cosY
    );
    if (wish.lengthSq() > 0) wish.normalize();

    const canSprint = !this.downed && this.slideT <= 0;
    const sprinting = canSprint && input.keys.has('ShiftLeft') && fwd > 0 && this.adsAmount < 0.3;

    // --- Power slide ---
    this.slideCd = Math.max(0, this.slideCd - dt);
    if (!this.downed && input.consume('slide') && sprinting && this.onGround && this.slideCd <= 0) {
      this.slideT = 0.85;
      this.slideCd = 1.2;
      this.slideDir.copy(wish.lengthSq() > 0 ? wish : new THREE.Vector3(-sinY, 0, -cosY));
      SFX.slide();
    }

    // --- Target speed ---
    let speed = 5.2 * this.speedMult * this.chipSpeedMult * this.weaponMoveMult;
    if (sprinting) speed *= 1.55;
    if (this.adsAmount > 0.3) speed *= 0.62;
    if (this.downed) speed = 1.3;

    if (this.slideT > 0) {
      this.slideT -= dt;
      const k = Math.max(this.slideT / 0.85, 0);
      const slideSpeed = 4 + 8.5 * k * this.speedMult;
      this.vel.x = this.slideDir.x * slideSpeed;
      this.vel.z = this.slideDir.z * slideSpeed;
    } else {
      const accel = this.onGround ? 42 : 10;
      const target = wish.multiplyScalar(speed);
      this.vel.x += (target.x - this.vel.x) * Math.min(accel * dt / speed * 5, 1) * (this.onGround ? 1 : 0.25);
      this.vel.z += (target.z - this.vel.z) * Math.min(accel * dt / speed * 5, 1) * (this.onGround ? 1 : 0.25);
      if (this.onGround && wish.lengthSq() === 0) {
        this.vel.x *= Math.max(1 - 12 * dt, 0);
        this.vel.z *= Math.max(1 - 12 * dt, 0);
      }
    }

    // --- Jump & thrust boost (disabled while downed) ---
    if (!this.downed && input.consume('jump') && this.onGround) {
      this.vel.y = 7.4;
      this.onGround = false;
      this.slideT = 0;
      SFX.jump();
    } else if (!this.downed && !this.onGround && input.keys.has('Space') && this.fuel > 0 && this.vel.y < 7) {
      this.vel.y += 30 * dt;
      this.fuel = Math.max(0, this.fuel - dt / 0.65);
      this.boostSoundCd -= dt;
      if (this.boostSoundCd <= 0) { SFX.boost(); this.boostSoundCd = 0.22; }
    }
    if (this.onGround) this.fuel = Math.min(1, this.fuel + dt / 1.3);

    this.vel.y -= GRAVITY * dt;
    this.vel.y = Math.max(this.vel.y, -32);

    this.moveAxis('x', this.vel.x * dt);
    this.moveAxis('z', this.vel.z * dt);
    this.onGround = false;
    this.moveAxis('y', this.vel.y * dt);
    if (this.pos.y <= 0) {
      this.pos.y = 0;
      if (this.vel.y < 0) this.vel.y = 0;
      this.onGround = true;
    }

    // --- Camera ---
    const targetEye = this.downed ? 0.55 : (this.slideT > 0 ? 0.95 : (this.dead ? 0.45 : 1.64));
    this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(12 * dt, 1);
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hSpeed > 1) this.bobT += hSpeed * dt * 1.6;
    const bobY = Math.sin(this.bobT * 2) * 0.028 * Math.min(hSpeed / 5, 1.4) * (1 - this.adsAmount * 0.7);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const shX = (Math.random() - 0.5) * this.shake * 0.05;
    const shY = (Math.random() - 0.5) * this.shake * 0.05;

    this.cam.position.set(this.pos.x + shX, this.pos.y + this.eyeHeight + bobY + shY, this.pos.z);
    this.cam.rotation.order = 'YXZ';
    this.cam.rotation.y = this.yaw;
    this.cam.rotation.x = this.pitch + (this.dead ? -0.4 : 0);
    this.cam.rotation.z = (this.downed ? 0.12 : 0) + (this.slideT > 0 ? 0.06 : 0) + str * -0.008;
  }

  moveAxis(axis, delta) {
    if (delta === 0) return;
    this.pos[axis] += delta;
    const r = this.radius, h = this.height;
    for (const c of this.colliders) {
      const minX = this.pos.x - r, maxX = this.pos.x + r;
      const minZ = this.pos.z - r, maxZ = this.pos.z + r;
      const minY = this.pos.y, maxY = this.pos.y + h;
      if (maxX <= c.min.x || minX >= c.max.x) continue;
      if (maxZ <= c.min.z || minZ >= c.max.z) continue;
      if (maxY <= c.min.y || minY >= c.max.y) continue;
      if (axis === 'y') {
        if (delta < 0) {
          this.pos.y = c.max.y;
          this.vel.y = 0;
          this.onGround = true;
        } else {
          this.pos.y = c.min.y - h;
          this.vel.y = 0;
        }
      } else {
        const top = c.max.y;
        if (this.onGround && top - this.pos.y <= STEP_HEIGHT && top - this.pos.y > 0) {
          const oldY = this.pos.y;
          this.pos.y = top;
          if (!this.intersectsAny()) continue;
          this.pos.y = oldY;
        }
        if (delta > 0) this.pos[axis] = (axis === 'x' ? c.min.x : c.min.z) - r;
        else this.pos[axis] = (axis === 'x' ? c.max.x : c.max.z) + r;
        if (axis === 'x') this.vel.x = 0; else this.vel.z = 0;
      }
    }
  }

  intersectsAny() {
    const r = this.radius, h = this.height;
    for (const c of this.colliders) {
      if (this.pos.x + r <= c.min.x || this.pos.x - r >= c.max.x) continue;
      if (this.pos.z + r <= c.min.z || this.pos.z - r >= c.max.z) continue;
      if (this.pos.y + h <= c.min.y || this.pos.y >= c.max.y) continue;
      return true;
    }
    return false;
  }
}
