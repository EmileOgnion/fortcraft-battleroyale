// ============================================================
// ファイル名: storm.js
// 説明: ストーム（安全圏）フェーズ管理、縮小アニメーション、ダメージ判定
// ============================================================
import * as THREE from "three";
import { randFloat, distXZ } from "./utils.js";

export const STORM_PHASES = [
  { wait: 180, shrink: 60, dps: 1 },
  { wait: 180, shrink: 60, dps: 2 },
  { wait: 180, shrink: 45, dps: 3 },
  { wait: 120, shrink: 45, dps: 5 },
  { wait: 120, shrink: 30, dps: 7 },
  { wait: 120, shrink: 30, dps: 10 },
  { wait: 60, shrink: 30, dps: 15 },
  { wait: 60, shrink: 15, dps: 25 },
];

export class StormSystem {
  constructor(scene, mapSize = 1000) {
    this.scene = scene;
    this.mapSize = mapSize;
    this.phaseIndex = -1;
    this.timer = STORM_PHASES[0].wait;
    this.current = { center: new THREE.Vector2(0, 0), radius: mapSize / 2 };
    this.next = null;
    this.shrinking = false;
    this.shrinkTimer = 0;

    this.wallMesh = this._buildWallMesh();
    scene.add(this.wallMesh);
    this.fogMesh = this._buildFogPlane();
    scene.add(this.fogMesh);
  }

  _buildWallMesh() {
    const geo = new THREE.CylinderGeometry(this.current.radius, this.current.radius, 300, 48, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: 0x7b1fa2, transparent: true, opacity: 0.5, side: THREE.BackSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 150;
    return mesh;
  }

  _buildFogPlane() {
    const geo = new THREE.PlaneGeometry(this.mapSize, this.mapSize);
    const mat = new THREE.MeshBasicMaterial({ color: 0x9c27b0, transparent: true, opacity: 0.3, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.05;
    return mesh;
  }

  /** 次の安全圏をランダム決定（現在の50%〜80%の半径、現在の円内） */
  _decideNextZone() {
    const phase = STORM_PHASES[Math.min(this.phaseIndex + 1, STORM_PHASES.length - 1)];
    const newRadius = this.current.radius * randFloat(0.5, 0.8) * (phase.shrink / 60 > 0 ? 1 : 1);
    const maxOffset = Math.max(0, this.current.radius - newRadius);
    const angle = randFloat(0, Math.PI * 2);
    const offset = randFloat(0, maxOffset);
    const center = new THREE.Vector2(
      this.current.center.x + Math.cos(angle) * offset,
      this.current.center.y + Math.sin(angle) * offset
    );
    return { center, radius: newRadius };
  }

  update(dt, playersPositions, damageCallback) {
    this.timer -= dt;

    if (!this.shrinking && this.timer <= 0) {
      if (this.phaseIndex + 1 < STORM_PHASES.length) {
        this.phaseIndex++;
        this.next = this._decideNextZone();
        this.shrinking = true;
        this.shrinkTimer = STORM_PHASES[this.phaseIndex].shrink;
        this.shrinkStart = { center: this.current.center.clone(), radius: this.current.radius };
      }
    }

    if (this.shrinking) {
      this.shrinkTimer -= dt;
      const t = 1 - Math.max(0, this.shrinkTimer) / STORM_PHASES[this.phaseIndex].shrink;
      this.current.radius = this.shrinkStart.radius + (this.next.radius - this.shrinkStart.radius) * t;
      this.current.center.lerp(this.next.center, t * dt * 2 + (t >= 1 ? 1 : 0));
      if (this.shrinkTimer <= 0) {
        this.shrinking = false;
        this.current = { center: this.next.center.clone(), radius: this.next.radius };
        this.timer = STORM_PHASES[Math.min(this.phaseIndex + 1, STORM_PHASES.length - 1)].wait;
      }
    }

    this.wallMesh.geometry.dispose();
    this.wallMesh.geometry = new THREE.CylinderGeometry(this.current.radius, this.current.radius, 300, 48, 1, true);
    this.wallMesh.position.set(this.current.center.x, 150, this.current.center.y);
    this.fogMesh.position.set(0, 0.05, 0);

    // ダメージ判定
    const dps = STORM_PHASES[Math.max(0, this.phaseIndex)].dps;
    for (const p of playersPositions) {
      const d = distXZ({ x: p.position.x, z: p.position.z }, { x: this.current.center.x, z: this.current.center.y });
      if (d > this.current.radius) damageCallback(p.id, dps * dt);
    }
  }
}
