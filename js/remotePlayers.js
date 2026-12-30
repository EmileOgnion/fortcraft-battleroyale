// ============================================================
// ファイル名: remotePlayers.js
// 説明: 自分以外の人間プレイヤーの表示。位置/回転をstateから補間表示し、
//       スキン画像・顔写真・プレイヤー名・色を反映する。
// ============================================================
import * as THREE from "three";
import { makeTextTexture, makeBillboard, lerp } from "./utils.js";
import { SkinSystem } from "./skin.js";

export class RemotePlayers {
  constructor(scene, multiplayer) {
    this.scene = scene;
    this.mp = multiplayer;
    this.entries = new Map(); // playerId -> {group, body, head, face, nameSprite, lastSkinUrl, lastFaceUrl}
  }

  _create(player) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0, 4, 8), new THREE.MeshToonMaterial({ color: 0x2196f3 }));
    body.position.y = 0.9;
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16), new THREE.MeshToonMaterial({ color: 0xffccaa }));
    head.position.y = 1.75;
    group.add(head);

    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    face.position.set(0, 1.75, 0.3);
    group.add(face);

    // 敵の輪郭線（背面レンダリング）：ソロ前提で全員敵扱い
    const outline = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.0, 4, 8), new THREE.MeshBasicMaterial({ color: 0xf44336, side: THREE.BackSide }));
    outline.position.copy(body.position);
    group.add(outline);

    const name = (player.getProfile?.()?.name) || "プレイヤー";
    const nameSprite = makeBillboard(makeTextTexture(name, { color: "#ffffff" }), 2, 0.5);
    nameSprite.position.y = 2.3;
    group.add(nameSprite);

    this.scene.add(group);
    const entry = { group, body, head, face, nameSprite, lastSkinUrl: null, lastFaceUrl: null };
    this.entries.set(player.id, entry);
    return entry;
  }

  /** 毎フレーム：自分以外の全プレイヤーの位置・見た目を更新 */
  update(dt, selfId) {
    const players = this.mp.getAllPlayers().filter((p) => p.id !== selfId);
    const activeIds = new Set();

    for (const player of players) {
      activeIds.add(player.id);
      let entry = this.entries.get(player.id);
      if (!entry) entry = this._create(player);

      const pos = player.getState("pos");
      const rot = player.getState("rot");
      if (pos) entry.group.position.lerp(new THREE.Vector3(pos.x, pos.y, pos.z), 0.3);
      if (typeof rot === "number") entry.group.rotation.y = lerp(entry.group.rotation.y, rot, 0.3);

      const color = player.getState("color");
      if (color) entry.body.material.color.setHex(color);

      const skinUrl = player.getState("skinTexture");
      if (skinUrl && skinUrl !== entry.lastSkinUrl) {
        entry.lastSkinUrl = skinUrl;
        SkinSystem.loadTextureFromDataUrl(skinUrl).then((tex) => {
          if (!tex) return;
          entry.body.material.map = tex;
          entry.body.material.color.set(0xffffff);
          entry.body.material.needsUpdate = true;
        });
      }
      const faceUrl = player.getState("faceTexture");
      if (faceUrl && faceUrl !== entry.lastFaceUrl) {
        entry.lastFaceUrl = faceUrl;
        SkinSystem.loadTextureFromDataUrl(faceUrl).then((tex) => {
          if (!tex) return;
          entry.face.material.map = tex;
          entry.face.material.opacity = 1;
          entry.face.material.needsUpdate = true;
        });
      }
    }

    // 退出したプレイヤーのメッシュを除去
    for (const [id, entry] of this.entries) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.group);
        this.entries.delete(id);
      }
    }
  }

  /** エモート表示位置の問い合わせ用（emotes.jsから利用） */
  getHeadPosition(playerId) {
    const entry = this.entries.get(playerId);
    return entry ? entry.group.position.clone() : null;
  }
}
