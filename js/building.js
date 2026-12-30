// ============================================================
// ファイル名: building.js
// 説明: 建築モード、設置、素材管理、プレビュー表示（見えないグリッドにスナップ）
// ============================================================
import * as THREE from "three";
import { GRID_SIZE } from "./gridSystem.js";

const PATTERN_GEOMETRY = {
  wall: () => new THREE.BoxGeometry(GRID_SIZE, GRID_SIZE, 0.15),
  floor: () => new THREE.BoxGeometry(GRID_SIZE, 0.15, GRID_SIZE),
  stair: () => {
    const shape = new THREE.Shape();
    shape.moveTo(-GRID_SIZE / 2, -GRID_SIZE / 2);
    shape.lineTo(GRID_SIZE / 2, -GRID_SIZE / 2);
    shape.lineTo(GRID_SIZE / 2, GRID_SIZE / 2);
    shape.lineTo(-GRID_SIZE / 2, -GRID_SIZE / 2);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: GRID_SIZE, bevelEnabled: false });
    geo.rotateY(Math.PI / 2);
    return geo;
  },
  roof: () => new THREE.ConeGeometry(GRID_SIZE * 0.75, 1.5, 4),
};

const COST = { wood: 10, stone: 10, metal: 10 };
export const BUILD_HP = { wood: 100, stone: 150, metal: 200 };
const MATERIAL_COLOR = { wood: 0xa1887f, stone: 0x9e9e9e, metal: 0xb0bec5 };

export class BuildingSystem {
  constructor(scene, gridSystem) {
    this.scene = scene;
    this.grid = gridSystem;
    this.pattern = "wall"; // wall | floor | stair | roof
    this.material = "wood"; // wood | stone | metal
    this.active = false;
    this.editMode = false;

    this.previewMesh = this.makePreview(0x00b0ff, 0x00e5ff);
    this.previewMesh.visible = false;
    scene.add(this.previewMesh);

    this.buildings = new Map(); // buildingId -> {mesh, hp, maxHp, material, face, gx, gy, gz, ownerId}
    this.nextId = 1;
  }

  makePreview(fillColor, lineColor) {
    const geo = PATTERN_GEOMETRY.wall();
    const mat = new THREE.MeshBasicMaterial({ color: fillColor, transparent: true, opacity: 0.4 });
    const mesh = new THREE.Mesh(geo, mat);
    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: lineColor }));
    mesh.add(line);
    mesh.userData.line = line;
    return mesh;
  }

  setPattern(p) {
    this.pattern = p;
    this.previewMesh.geometry.dispose();
    this.previewMesh.geometry = PATTERN_GEOMETRY[p]();
    this.previewMesh.remove(this.previewMesh.userData.line);
    const edges = new THREE.EdgesGeometry(this.previewMesh.geometry);
    this.previewMesh.userData.line = new THREE.LineSegments(edges, this.previewMesh.userData.line.material);
    this.previewMesh.add(this.previewMesh.userData.line);
  }

  cycleMaterial(inventory) {
    const order = ["wood", "stone", "metal"];
    let idx = order.indexOf(this.material);
    for (let i = 0; i < 3; i++) {
      idx = (idx + 1) % 3;
      if (inventory[order[idx]] >= COST[order[idx]]) { this.material = order[idx]; return; }
    }
  }

  /** 毎フレーム：プレビュー更新。戻り値: {canBuild, snap, reason} */
  updatePreview(snap, inventory, terrainAABBs) {
    if (!this.active || !snap) { this.previewMesh.visible = false; return { canBuild: false }; }

    const hasMaterial = inventory[this.material] >= COST.wood; // 全パターン共通コスト10
    const canBuild = this.grid.canBuild(snap, terrainAABBs) && hasMaterial;

    this.previewMesh.visible = true;
    this.previewMesh.position.set(snap.position.x, snap.position.y, snap.position.z);
    this.previewMesh.rotation.y = snap.rotationY;

    const color = canBuild ? 0x00b0ff : 0xf44336;
    const lineColor = canBuild ? 0x00e5ff : 0xff5252;
    this.previewMesh.material.color.setHex(color);
    this.previewMesh.material.opacity = canBuild ? 0.4 : 0.5;
    this.previewMesh.userData.line.material.color.setHex(lineColor);

    let reason = null;
    if (!canBuild) reason = !hasMaterial ? "material" : "blocked";
    return { canBuild, snap, reason };
  }

  /** 設置を実行 */
  place(snap, ownerId, inventory) {
    inventory.wood -= COST.wood * (this.material === "wood" ? 1 : 0); // 実際の消費はgame.js側で一元管理
    const mat = new THREE.MeshToonMaterial({ color: MATERIAL_COLOR[this.material] });
    const geo = PATTERN_GEOMETRY[this.pattern]();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(snap.position.x, snap.position.y, snap.position.z);
    mesh.rotation.y = snap.rotationY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    // 白いフラッシュ
    const flash = mesh.clone();
    flash.material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
    this.scene.add(flash);
    const start = performance.now();
    const tick = () => {
      const t = (performance.now() - start) / 300;
      if (t >= 1) { this.scene.remove(flash); return; }
      flash.material.opacity = 0.8 * (1 - t);
      requestAnimationFrame(tick);
    };
    tick();

    const id = `b${this.nextId++}`;
    const maxHp = BUILD_HP[this.material];
    const data = { id, mesh, hp: maxHp * 0.5, maxHp, material: this.material, face: snap.face, gx: snap.gx, gy: snap.gy, gz: snap.gz, ownerId, pattern: this.pattern };
    this.buildings.set(id, data);
    this.grid.occupy(snap.face, snap.gx, snap.gy, snap.gz, { buildingId: id, ownerId });
    return data;
  }

  /** 建築物のHP自動回復（毎秒呼び出し想定） */
  regenerate(dtSeconds) {
    const RATE = { wood: 5, stone: 3, metal: 2 };
    for (const b of this.buildings.values()) {
      if (b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + RATE[b.material] * dtSeconds);
    }
  }

  /** ダメージを与え、0以下になったら破壊 */
  damage(buildingId, amount) {
    const b = this.buildings.get(buildingId);
    if (!b) return;
    b.hp -= amount;
    if (b.hp <= 0) this.destroy(buildingId);
  }

  destroy(buildingId) {
    const b = this.buildings.get(buildingId);
    if (!b) return;
    this.scene.remove(b.mesh);
    this.grid.release(b.face, b.gx, b.gy, b.gz);
    this.buildings.delete(buildingId);
  }
}
