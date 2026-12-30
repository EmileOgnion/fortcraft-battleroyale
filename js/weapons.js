// ============================================================
// ファイル名: weapons.js
// 説明: 武器定義、射撃処理、リロード、弾道計算、命中・ダメージエフェクト
// ============================================================
import * as THREE from "three";
import { makeTextTexture, makeBillboard, randFloat } from "./utils.js";

export const RARITY_COLOR = {
  common: 0x9e9e9e,
  uncommon: 0x4caf50,
  rare: 0x2196f3,
  epic: 0x9c27b0,
  legendary: 0xff9800,
};

// 簡略化した武器データベース（代表的なレア度のみ、拡張しやすい構造）
export const WEAPON_DB = {
  pistol: { name: "ピストル", rarity: "common", dmg: 23, fireRate: 5, mag: 15, reload: 1.5, bulletSpeed: 40, ammoType: "light", spread: 0.2 },
  ar: { name: "アサルトライフル", rarity: "rare", dmg: 32, fireRate: 5.5, mag: 30, reload: 2.2, bulletSpeed: 60, ammoType: "medium", spread: 0.5 },
  shotgun: { name: "ショットガン", rarity: "common", dmg: 80, pellets: 9, fireRate: 0.7, mag: 5, reload: 4.5, bulletSpeed: 70, ammoType: "shell", spread: 3.5 },
  smg: { name: "SMG", rarity: "uncommon", dmg: 17, fireRate: 10, mag: 30, reload: 2.1, bulletSpeed: 50, ammoType: "light", spread: 1.2 },
  sniper: { name: "スナイパーライフル", rarity: "epic", dmg: 105, fireRate: 0.33, mag: 1, reload: 2.3, bulletSpeed: 120, ammoType: "heavy", spread: 0.02, headshotMult: 2.5, scope: true },
  rocket: { name: "ロケットランチャー", rarity: "epic", dmg: 100, fireRate: 0.5, mag: 1, reload: 3.0, bulletSpeed: 25, ammoType: "rocket", spread: 0.1, explosive: true, radius: 3 },
};

export class WeaponSystem {
  constructor(scene) {
    this.scene = scene;
    this.effects = []; // {mesh, life, maxLife, onUpdate}
  }

  /** 射撃：銃口フラッシュ・弾道トレイルを生成し、弾の飛翔を返す */
  fire(weaponId, origin, direction, ownerColor = 0xff9800) {
    const def = WEAPON_DB[weaponId];
    if (!def) return;

    // 銃口フラッシュ
    const flashLight = new THREE.PointLight(0xff9800, 3, 5);
    flashLight.position.copy(origin);
    this.scene.add(flashLight);
    const flashMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff9800 })
    );
    flashMesh.position.copy(origin);
    this.scene.add(flashMesh);
    this.effects.push({ objs: [flashLight, flashMesh], life: 0.05, maxLife: 0.05 });

    const pellets = def.pellets || 1;
    for (let i = 0; i < pellets; i++) {
      const spread = (def.spread || 0) * (Math.PI / 180);
      const dir = direction.clone();
      dir.x += randFloat(-spread, spread);
      dir.y += randFloat(-spread, spread);
      dir.normalize();

      // 簡易弾道（見た目のトレイルのみ。命中判定はgame.js側でRaycastする想定）
      const target = origin.clone().add(dir.clone().multiplyScalar(def.bulletSpeed * 1.2));
      const points = [origin.clone(), target];
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({ color: 0xffeb3b, transparent: true });
      const line = new THREE.Line(geo, mat);
      this.scene.add(line);
      this.effects.push({ objs: [line], life: 0.2, maxLife: 0.2, isTrail: true });
    }
  }

  /** ヒットエフェクト（白い閃光＋赤パーティクル＋ダメージ数字） */
  hitEffect(position, damage, headshot = false) {
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    flash.position.copy(position);
    this.scene.add(flash);
    this.effects.push({ objs: [flash], life: 0.1, maxLife: 0.1 });

    const particles = [];
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.03, 4, 4),
        new THREE.MeshBasicMaterial({ color: 0xff0000 })
      );
      p.position.copy(position);
      p.userData.vel = new THREE.Vector3(randFloat(-2, 2), randFloat(1, 3), randFloat(-2, 2));
      this.scene.add(p);
      particles.push(p);
    }
    this.effects.push({ objs: particles, life: 0.4, maxLife: 0.4, isParticles: true });

    // ダメージ数字
    const tex = makeTextTexture(`-${Math.round(damage)}${headshot ? " HS" : ""}`, { color: "#ff5252", font: "bold 40px Roboto" });
    const sprite = makeBillboard(tex, 1.2, 0.5);
    sprite.position.copy(position).add(new THREE.Vector3(0, 0.5, 0));
    this.scene.add(sprite);
    this.effects.push({ objs: [sprite], life: 1.0, maxLife: 1.0, isDamageNum: true, start: position.clone() });
  }

  /** 爆発エフェクト（ロケットランチャー着弾） */
  explosionEffect(position) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xff9800, transparent: true, opacity: 0.8 })
    );
    mesh.position.copy(position);
    this.scene.add(mesh);
    const light = new THREE.PointLight(0xff9800, 6, 10);
    light.position.copy(position);
    this.scene.add(light);
    this.effects.push({ objs: [mesh, light], life: 0.3, maxLife: 0.3, isExplosion: true });
  }

  update(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      const t = Math.max(e.life / e.maxLife, 0);

      if (e.isParticles) {
        e.objs.forEach((p) => {
          p.position.addScaledVector(p.userData.vel, dt);
          p.material.opacity = t;
          p.material.transparent = true;
        });
      } else if (e.isDamageNum) {
        e.objs[0].position.y += dt * 0.6;
        e.objs[0].material.opacity = t;
      } else if (e.isExplosion) {
        const scale = 1 + (1 - t) * 6;
        e.objs[0].scale.setScalar(scale);
        e.objs[0].material.opacity = t * 0.8;
        if (e.objs[1]) e.objs[1].intensity = 6 * t;
      } else if (e.isTrail) {
        e.objs[0].material.opacity = t;
      }

      if (e.life <= 0) {
        e.objs.forEach((o) => {
          this.scene.remove(o);
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        });
        this.effects.splice(i, 1);
      }
    }
  }
}
