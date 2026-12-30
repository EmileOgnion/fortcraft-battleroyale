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
      this.onJoinCallbacks.forEach((cb) => cb(player));

      player.onQuit(() => {
        this.players = this.players.filter((p) => p !== player);
      });
    });
  }

  get me() { return myPlayer(); }
  get hostFlag() { return isHost(); }
  get roomCode() { return getRoomCode(); }

  onPlayerJoin(cb) { this.onJoinCallbacks.push(cb); }

  // --- グローバルstate（ホストが書き込み、全員が読む） ---
  setGlobal(key, value) { setState(key, value); }
  getGlobal(key) { return getState(key); }

  // --- 個人state（各プレイヤー自身が書き込み） ---
  setMine(key, value) { this.me?.setState(key, value); }
  getOf(player, key) { return player.getState(key); }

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
