// ============================================================
// ファイル名: ai.js
// 説明: AIボットの行動ステートマシン（ホスト側で計算し、非ホストは表示のみ補間）
// ============================================================
import * as THREE from "three";
import { randFloat, distXZ, choice } from "./utils.js";
import { WEAPON_DB } from "./weapons.js";

const STATE = { IDLE: "idle", LOOTING: "looting", COMBAT: "combat", FLEE: "flee", MOVE_TO_ZONE: "moveToZone" };

export class AIBot {
  constructor(id, scene, position) {
    this.id = id;
    this.scene = scene;
    this.position = position.clone();
    this.hp = 100;
    this.shield = 100;
    this.weapon = choice(Object.keys(WEAPON_DB));
    this.state = STATE.LOOTING;
    this.target = null;
    this.reactionTimer = 0;
    this.color = choice([0x2196f3, 0xf44336, 0x4caf50, 0x9c27b0]);
    this.alive = true;

    const mat = new THREE.MeshToonMaterial({ color: this.color });
    this.mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0, 4, 8), mat);
    this.mesh.castShadow = true;
    scene.add(this.mesh);

    // 敵の輪郭線（背面レンダリングで実現）
    const outlineMat = new THREE.MeshBasicMaterial({ color: 0xf44336, side: THREE.BackSide });
    const outline = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.0, 4, 8), outlineMat);
    this.mesh.add(outline);
  }

  /**
   * ホスト側でのみ呼び出す簡易AI更新
   * @param {THREE.Vector3[]} enemyPositions 周囲の敵位置
   * @param {object} safeZone {center, radius}
   */
  updateHostLogic(dt, enemyPositions, safeZone) {
    if (!this.alive) return;

    // 安全圏外なら最優先で移動
    const distFromCenter = distXZ(this.position, safeZone.center);
    if (distFromCenter > safeZone.radius * 0.9) {
      this.state = STATE.MOVE_TO_ZONE;
    } else if (this.hp < 30) {
      this.state = STATE.FLEE;
    }

    const nearestEnemy = this._findNearest(enemyPositions, 50);

    switch (this.state) {
      case STATE.LOOTING:
        if (nearestEnemy) this.state = STATE.COMBAT;
        else this._wander(dt);
        break;
      case STATE.COMBAT:
        if (!nearestEnemy) { this.state = STATE.LOOTING; break; }
        this._engage(dt, nearestEnemy);
        break;
      case STATE.FLEE:
        if (nearestEnemy) this._fleeFrom(dt, nearestEnemy);
        else this.state = STATE.LOOTING;
        break;
      case STATE.MOVE_TO_ZONE: {
        const dir = new THREE.Vector3().subVectors(safeZone.center, this.position).normalize();
        this.position.addScaledVector(dir, 3 * dt);
        if (distFromCenter < safeZone.radius * 0.6) this.state = STATE.LOOTING;
        break;
      }
    }

    this.mesh.position.copy(this.position);
  }

  _findNearest(positions, maxDist) {
    let best = null, bestDist = maxDist;
    for (const p of positions) {
      const d = distXZ(this.position, p);
      if (d < bestDist) { bestDist = d; best = p; }
    }
    return best;
  }

  _wander(dt) {
    if (!this._wanderDir || Math.random() < 0.01) {
      this._wanderDir = new THREE.Vector3(randFloat(-1, 1), 0, randFloat(-1, 1)).normalize();
    }
    this.position.addScaledVector(this._wanderDir, 2 * dt);
  }

  _engage(dt, enemyPos) {
    const dist = distXZ(this.position, enemyPos);
    if (dist > 15) {
      const dir = new THREE.Vector3().subVectors(enemyPos, this.position).normalize();
      this.position.addScaledVector(dir, 4 * dt);
    }
    // 命中率は game.js 側の射撃処理に距離を渡して判定する
  }

  _fleeFrom(dt, enemyPos) {
    const dir = new THREE.Vector3().subVectors(this.position, enemyPos).normalize();
    this.position.addScaledVector(dir, 5 * dt);
  }

  /** 被弾時の反射行動：確率で建築や階段を行う（簡略化してフラグのみ返す） */
  onHit(amount) {
    this.shield = Math.max(0, this.shield - amount);
    if (this.shield <= 0) this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0) { this.alive = false; this.scene.remove(this.mesh); return "dead"; }
    if (Math.random() < 0.3) return "buildWall";
    if (Math.random() < 0.2) return "buildStair";
    return null;
  }

  static hitChanceForDistance(dist) {
    if (dist <= 5) return 0.7;
    if (dist <= 15) return 0.5;
    if (dist <= 30) return 0.3;
    if (dist <= 50) return 0.15;
    return 0.05;
  }
}
