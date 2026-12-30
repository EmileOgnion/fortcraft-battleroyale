// ============================================================
// ファイル名: emotes.js
// 説明: エモート（絵文字リアクション）の選択UIと送受信。個人stateに最新エモートを書き込み、
//       受信側は対象プレイヤーの頭上に一定時間だけ絵文字バブルを表示する。
// ============================================================
import * as THREE from "three";
import { makeTextTexture, makeBillboard } from "./utils.js";

export const EMOTE_LIST = ["😀", "👍", "🎉", "😢", "🔥", "👋", "😂", "💢"];

export class EmoteSystem {
  constructor(multiplayer, scene, { barEl }) {
    this.mp = multiplayer;
    this.scene = scene;
    this.barEl = barEl;
    this.active = new Map(); // playerId -> {sprite, expire}
    this.seenTimestamps = new Map();

    this._buildBar();
    this.mp.onPlayerJoin((p) => this._watchPlayer(p));
    this.mp.getAllPlayers().forEach((p) => this._watchPlayer(p));
  }

  _buildBar() {
    this.barEl.innerHTML = "";
    EMOTE_LIST.forEach((emoji) => {
      const btn = document.createElement("button");
      btn.textContent = emoji;
      btn.addEventListener("click", () => this.send(emoji));
      this.barEl.appendChild(btn);
    });
  }

  _watchPlayer(player) {
    if (!player) return;
    player.onStateChange?.((key, value) => {
      if (key !== "emote" || !value) return;
      this._handleIncoming(player, value);
    });
  }

  _handleIncoming(player, data) {
    const last = this.seenTimestamps.get(player.id);
    if (last === data.ts) return;
    this.seenTimestamps.set(player.id, data.ts);
    this.showAbove(player.id, data.emoji, data.getPosition ? data.getPosition() : null);
  }

  send(emoji) {
    this.mp.setMine("emote", { emoji, ts: Date.now() });
  }

  /** 指定プレイヤーIDの頭上に絵文字バブルを2秒表示（位置はgame.js側から毎フレーム更新してもらう） */
  showAbove(playerId, emoji, worldPos) {
    const old = this.active.get(playerId);
    if (old) { this.scene.remove(old.sprite); }
    const tex = makeTextTexture(emoji, { font: "48px sans-serif", color: "#ffffff" });
    const sprite = makeBillboard(tex, 1, 1);
    if (worldPos) sprite.position.copy(worldPos).add(new THREE.Vector3(0, 2.2, 0));
    this.scene.add(sprite);
    this.active.set(playerId, { sprite, expire: performance.now() + 2000 });
  }

  /** 毎フレーム：位置追従と期限切れ削除 */
  update(getPositionForId) {
    const now = performance.now();
    for (const [id, data] of this.active) {
      if (now > data.expire) {
        this.scene.remove(data.sprite);
        this.active.delete(id);
        continue;
      }
      const pos = getPositionForId?.(id);
      if (pos) data.sprite.position.copy(pos).add(new THREE.Vector3(0, 2.2, 0));
    }
  }
}
