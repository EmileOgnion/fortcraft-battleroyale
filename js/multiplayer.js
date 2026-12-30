// ============================================================
// ファイル名: multiplayer.js
// 説明: Playroomkitの初期化、Playerイベント、グローバル/個人stateの同期、ping測定
// ============================================================
import { insertCoin, isHost, myPlayer, onPlayerJoin, getState, setState, getRoomCode, RPC } from "playroomkit";

export class Multiplayer {
  constructor() {
    this.players = [];
    this.onJoinCallbacks = [];
    this.ping = 0;
  }

  async init() {
    await insertCoin({
      gameId: "fortcraft-battleroyale",
      maxPlayersPerRoom: 8,
      matchmaking: false,
      discord: false,
    });

    onPlayerJoin((player) => {
      this.players.push(player);
      this._markInviteStatus(player);
      this.onJoinCallbacks.forEach((cb) => cb(player));

      player.onQuit(() => {
        this.players = this.players.filter((p) => p !== player);
      });
    });

    this._markInviteStatus(this.me);
    this._ensureInviteToken();
  }

  get me() { return myPlayer(); }
  get hostFlag() { return isHost(); }
  get roomCode() { return getRoomCode(); }

  /** 自分も含めた参加者全員（スナップショット） */
  getAllPlayers() {
    const me = this.me;
    const list = me && !this.players.includes(me) ? [me, ...this.players] : this.players.slice();
    return list;
  }

  onPlayerJoin(cb) { this.onJoinCallbacks.push(cb); }

  // --- グローバルstate（ホストが書き込み、全員が読む） ---
  setGlobal(key, value) { setState(key, value); }
  getGlobal(key) { return getState(key); }

  // --- 個人state（各プレイヤー自身が書き込み） ---
  setMine(key, value) { this.me?.setState(key, value); }
  getOf(player, key) { return player.getState(key); }

  // --- 招待制チャット用：招待トークン ---
  /** ホストが部屋作成時に一度だけ招待トークンを発行してグローバルstateに保存 */
  _ensureInviteToken() {
    if (this.hostFlag && !this.getGlobal("inviteToken")) {
      const token = Math.random().toString(36).slice(2, 10);
      this.setGlobal("inviteToken", token);
    }
  }

  /** 招待リンク（URLに ?invite=トークン を付与）を生成 */
  getInviteUrl() {
    const base = location.href.split("?")[0];
    const token = this.getGlobal("inviteToken");
    return token ? `${base}?invite=${token}` : base;
  }

  /**
   * 招待リンク経由で参加したか判定し、個人stateに invited フラグを保存する。
   * URLの ?invite= パラメータが、部屋のinviteTokenと一致していれば「招待された」とみなす。
   * ホスト自身は常に招待済み扱い。
   */
  _markInviteStatus(player) {
    if (!player) return;
    const isSelf = player === this.me;
    if (!isSelf) return; // 他プレイヤーの招待可否は本人が自己申告したstateを信頼する
    if (this.hostFlag) { this.setMine("invited", true); return; }
    const params = new URLSearchParams(location.search);
    const invite = params.get("invite");
    const token = this.getGlobal("inviteToken");
    this.setMine("invited", !!(invite && token && invite === token));
  }

  /** 対象プレイヤーがチャット可能（招待済み）かどうか */
  isInvited(player) {
    if (!player) return false;
    return !!player.getState("invited");
  }

  /** 簡易ping測定（RPCの往復時間） */
  async measurePing() {
    const start = performance.now();
    try {
      await RPC.call("ping", {}, RPC.Mode.HOST);
    } catch (e) { /* no-op */ }
    this.ping = Math.round(performance.now() - start);
    return this.ping;
  }
}
