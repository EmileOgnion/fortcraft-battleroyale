// ============================================================
// ファイル名: gridSystem.js
// 説明: 見えないグリッド（3m×3m×3m）の計算・スナップ・占有管理。
//       画面上には一切描画しない論理データのみを扱う。
// ============================================================
import { snapToGrid } from "./utils.js";

export const GRID_SIZE = 3;
export const MAX_BUILD_DISTANCE = 6;

/**
 * 占有セルを文字列キーで管理するグリッドシステム。
 * key形式: "面方向_x_y_z" (例: "wallZ_3_0_6")
 */
export class GridSystem {
  constructor() {
    // key -> { type, ownerId, buildingId }
    this.occupied = new Map();
  }

  /** 指定した面のキーを生成 */
  key(face, gx, gy, gz) {
    return `${face}_${gx}_${gy}_${gz}`;
  }

  /** ある面が占有されているか */
  isOccupied(face, gx, gy, gz) {
    return this.occupied.has(this.key(face, gx, gy, gz));
  }

  /** 占有を登録 */
  occupy(face, gx, gy, gz, data) {
    this.occupied.set(this.key(face, gx, gy, gz), data);
  }

  /** 占有を解放 */
  release(face, gx, gy, gz) {
    this.occupied.delete(this.key(face, gx, gy, gz));
  }

  get(face, gx, gy, gz) {
    return this.occupied.get(this.key(face, gx, gy, gz));
  }

  /**
   * カメラのRaycast交点から、建築パターンに応じたスナップ結果を計算する。
   * @returns {face, gx, gy, gz, position, rotationY} | null
   */
  computeSnap(hitPoint, hitNormal, pattern, playerPos) {
    if (!hitPoint) return null;
    if (hitPoint.distanceTo(playerPos) > MAX_BUILD_DISTANCE + GRID_SIZE) return null;

    let face, gx, gy, gz, position, rotationY = 0;

    if (pattern === "floor" || pattern === "roof") {
      gx = Math.round(hitPoint.x / GRID_SIZE);
      gz = Math.round(hitPoint.z / GRID_SIZE);
      gy = Math.round(hitPoint.y / GRID_SIZE);
      face = pattern === "floor" ? "floor" : "roof";
      position = { x: gx * GRID_SIZE, y: gy * GRID_SIZE, z: gz * GRID_SIZE };
    } else {
      // 壁・階段：垂直グリッド面。法線で±X/±Zどちらの面か決める
      const absX = Math.abs(hitNormal.x), absZ = Math.abs(hitNormal.z);
      gx = Math.round(hitPoint.x / GRID_SIZE);
      gz = Math.round(hitPoint.z / GRID_SIZE);
      gy = Math.round((hitPoint.y - GRID_SIZE / 2) / GRID_SIZE);
      if (absX >= absZ) {
        face = pattern === "stair" ? "stairX" : "wallX";
        rotationY = Math.PI / 2;
      } else {
        face = pattern === "stair" ? "stairZ" : "wallZ";
        rotationY = 0;
      }
      position = { x: gx * GRID_SIZE, y: gy * GRID_SIZE + GRID_SIZE / 2, z: gz * GRID_SIZE };
    }

    // 足元より低すぎる場所は建築不可
    if (position.y < playerPos.y - GRID_SIZE - 0.01) {
      return { face, gx, gy, gz, position, rotationY, blockedByHeight: true };
    }

    return { face, gx, gy, gz, position, rotationY, blockedByHeight: false };
  }

  /** 地形オブジェクト(木・岩・水など)のAABBと交差するかチェック */
  checkTerrainCollision(position, terrainAABBs) {
    const half = GRID_SIZE / 2;
    const box = {
      min: { x: position.x - half, y: position.y - half, z: position.z - half },
      max: { x: position.x + half, y: position.y + half, z: position.z + half },
    };
    for (const t of terrainAABBs) {
      if (
        box.min.x <= t.max.x && box.max.x >= t.min.x &&
        box.min.y <= t.max.y && box.max.y >= t.min.y &&
        box.min.z <= t.max.z && box.max.z >= t.min.z
      ) return true;
    }
    return false;
  }

  /** 建築可能かどうかの総合判定 */
  canBuild(snap, terrainAABBs) {
    if (!snap || snap.blockedByHeight) return false;
    if (this.isOccupied(snap.face, snap.gx, snap.gy, snap.gz)) return false;
    if (this.checkTerrainCollision(snap.position, terrainAABBs)) return false;
    return true;
  }
}
