// ============================================================
// ファイル名: buildingEdit.js
// 説明: 建築編集モード（3x3グリッド選択→開口）。自分が建てた建築物のみ対象。
// ============================================================
import * as THREE from "three";

const TILE_SIZE = 1; // 3x3タイル1つあたりのサイズ(3mを3分割)

export class BuildingEditSystem {
  constructor(scene) {
    this.scene = scene;
    this.editing = null; // 現在編集中のbuilding
    this.selectedTiles = new Set(); // "row_col"
    this.gridOverlay = null;
  }

  /** 編集開始：自分の建築物かチェックしてグリッド線を表示 */
  startEdit(building, ownerId) {
    if (building.ownerId !== ownerId) return false;
    this.editing = building;
    this.selectedTiles.clear();

    const group = new THREE.Group();
    const lineMat = new THREE.LineBasicMaterial({ color: 0x00e5ff });
    for (let i = -1; i <= 1; i++) {
      const pts1 = [new THREE.Vector3(-1.5, i * TILE_SIZE, 0.08), new THREE.Vector3(1.5, i * TILE_SIZE, 0.08)];
      const pts2 = [new THREE.Vector3(i * TILE_SIZE, -1.5, 0.08), new THREE.Vector3(i * TILE_SIZE, 1.5, 0.08)];
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts1), lineMat));
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts2), lineMat));
    }
    building.mesh.add(group);
    this.gridOverlay = group;

    building.mesh.material.transparent = true;
    building.mesh.material.opacity = 0.6;
    return true;
  }

  /** タイルのトグル選択（row, col は -1,0,1） */
  toggleTile(row, col) {
    const key = `${row}_${col}`;
    const mesh = this._getOrCreateTileHighlight(row, col);
    if (this.selectedTiles.has(key)) {
      this.selectedTiles.delete(key);
      mesh.visible = false;
    } else {
      this.selectedTiles.add(key);
      mesh.visible = true;
    }
  }

  _getOrCreateTileHighlight(row, col) {
    if (!this.editing.tileHighlights) this.editing.tileHighlights = {};
    const key = `${row}_${col}`;
    if (this.editing.tileHighlights[key]) return this.editing.tileHighlights[key];
    const geo = new THREE.PlaneGeometry(TILE_SIZE * 0.95, TILE_SIZE * 0.95);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffeb3b, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(col * TILE_SIZE, row * TILE_SIZE, 0.09);
    mesh.visible = false;
    this.editing.mesh.add(mesh);
    this.editing.tileHighlights[key] = mesh;
    return mesh;
  }

  /** 確定：選択タイルを開口（見た目はテクスチャで穴あき表現する簡略実装） */
  confirm() {
    if (!this.editing) return;
    this.editing.openings = Array.from(this.selectedTiles);

    // 青いフラッシュ
    const flash = this.editing.mesh.clone();
    flash.material = new THREE.MeshBasicMaterial({ color: 0x00b0ff, transparent: true, opacity: 0.6 });
    this.scene.add(flash);
    setTimeout(() => this.scene.remove(flash), 200);

    this._cleanupOverlay();
    this.editing = null;
  }

  /** キャンセル：変更を破棄 */
  cancel() {
    this.selectedTiles.clear();
    this._cleanupOverlay();
    this.editing = null;
  }

  _cleanupOverlay() {
    if (this.editing) {
      if (this.gridOverlay) this.editing.mesh.remove(this.gridOverlay);
      this.editing.mesh.material.opacity = 1;
      this.editing.mesh.material.transparent = false;
    }
    this.gridOverlay = null;
  }
}
