// ============================================================
// ファイル名: main.js
// 説明: エントリーポイント。Playroom初期化、ロビーUIセットアップ、ゲーム開始の呼び出し
// ============================================================
import { Multiplayer } from "./multiplayer.js";
import { setupLobbyUI, hideLobbyUI } from "./lobby.js";
import { GameState } from "./game.js";

async function main() {
  const mp = new Multiplayer();
  await mp.init();
  setupLobbyUI(mp);

  // Playroomの「ゲーム開始」操作をゲーム開始のトリガーとする
  // （playroomkitのonGameStart相当：ここでは簡略化し、ホストの開始操作を待つ）
  const startGame = () => {
    hideLobbyUI();
    document.getElementById("hud").classList.remove("hidden");
    const game = new GameState(mp);
    game.start();
    window.__fortcraftGame = game; // デバッグ用
  };

  // Playroomのロビーが閉じた（部屋準備完了）タイミングで開始。
  // 実運用では Playroom.onGameStart(startGame) を使用する。
  if (typeof window !== "undefined") {
    window.addEventListener("fortcraft:start", startGame);
  }

  document.addEventListener("keydown", (e) => {
    // 開発用フォールバック：Enterキーで即開始（本番ではPlayroomのゲーム開始ボタンを使用）
    if (e.code === "Enter" && document.getElementById("hud").classList.contains("hidden")) {
      window.dispatchEvent(new Event("fortcraft:start"));
    }
  });
}

main().catch((err) => {
  console.error("初期化に失敗しました:", err);
});
