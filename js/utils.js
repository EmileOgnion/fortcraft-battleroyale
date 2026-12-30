// ============================================================
// ファイル名: utils.js
// 説明: 汎用関数（補間・乱数・テクスチャ生成・当たり判定など）
// ============================================================
import * as THREE from "three";

/** 線形補間 */
export function lerp(a, b, t) { return a + (b - a) * t; }

/** min〜maxのランダム整数 */
export function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

/** min〜maxのランダム浮動小数 */
export function randFloat(min, max) { return Math.random() * (max - min) + min; }

/** 配列からランダムに1つ選ぶ */
export function choice(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

/** 3mグリッドにスナップ */
export function snapToGrid(value, gridSize = 3) { return Math.round(value / gridSize) * gridSize; }

/** 2点間の距離（XZ平面のみ） */
export function distXZ(a, b) {
  const dx = a.x - b.x, dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

/** AABB同士の交差判定 */
export function aabbIntersect(a, b) {
  return (
    a.min.x <= b.max.x && a.max.x >= b.min.x &&
    a.min.y <= b.max.y && a.max.y >= b.min.y &&
    a.min.z <= b.max.z && a.max.z >= b.min.z
  );
}

/** テキストを描画したCanvasTextureを生成（プレイヤー名表示・ダメージ数字用） */
export function makeTextTexture(text, { color = "#ffffff", stroke = "#000000", font = "bold 32px Roboto", width = 256, height = 64 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 4;
  ctx.strokeStyle = stroke;
  ctx.fillStyle = color;
  ctx.strokeText(text, width / 2, height / 2);
  ctx.fillText(text, width / 2, height / 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Billboard(常にカメラを向く)スプライトを作る */
export function makeBillboard(texture, w = 2, h = 0.5) {
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(w, h, 1);
  return sprite;
}

/** 0〜1のクランプ */
export function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

/** シンプルなシード付き疑似乱数（マップ再現用） */
export function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
