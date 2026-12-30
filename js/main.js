// ============================================================
// ファイル名: main.js
// 説明: エントリーポイント。Playroom初期化、ロビーUIセットアップ、ゲーム開始の呼び出し
// ============================================================
import { Multiplayer } from "./multiplayer.js";
import { setupLobbyUI, hideLobbyUI } from "./lobby.js";
import { GameState } from "./game.js";
import { SkinSystem } from "./skin.js";
import { ChatSystem } from "./chat.js";
import { EmoteSystem } from "./emotes.js";

async function main() {
  const mp = new Multiplayer();
  await mp.init();
  const { skinSystem } = setupLobbyUI(mp);

  // ロビーで選んだスキン/顔写真は、自キャラのメッシュが生成され次第そのまま反映する
  let pendingSkinUrl = null, pendingFaceUrl = null;
  skinSystem.onSkinChange = (url) => { pendingSkinUrl = url; };
  skinSystem.onFaceChange = (url) => { pendingFaceUrl = url; };

  // Playroomの「ゲーム開始」操作をゲーム開始のトリガーとする
  // （playroomkitのonGameStart相当：ここでは簡略化し、ホストの開始操作を待つ）
  const startGame = async () => {
    hideLobbyUI();
    document.getElementById("hud").classList.remove("hidden");
    document.getElementById("ingame-chat").classList.remove("hidden");
    const game = new GameState(mp);
    game.start();
    window.__fortcraftGame = game; // デバッグ用

    if (pendingSkinUrl) SkinSystem.loadTextureFromDataUrl(pendingSkinUrl).then((t) => t && game.player.applySkinTexture(t));
    if (pendingFaceUrl) SkinSystem.loadTextureFromDataUrl(pendingFaceUrl).then((t) => t && game.player.applyFaceTexture(t));

    // ゲーム中チャット（招待制限はChatSystem側で判定）。Tキーで入力欄にフォーカス。
    const ingameChat = new ChatSystem(mp, {
      logEl: document.getElementById("ingame-chat-log"),
      inputEl: document.getElementById("ingame-chat-input"),
      formEl: document.getElementById("ingame-chat-form"),
      lockedNoticeEl: document.getElementById("ingame-chat-locked"),
    });
    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyT" && document.activeElement !== document.getElementById("ingame-chat-input")) {
        document.exitPointerLock();
        document.getElementById("ingame-chat-input").focus();
      }
    });

    // エモート（絵文字リアクション）
    const emotes = new EmoteSystem(mp, game.scene, { barEl: document.getElementById("emote-bar") });
    game.emotes = emotes;
  };

  // Playroomのロビーが閉じた（部屋準備完了）タイミングで開始。
  // 実運用では Playroom.onGameStart(startGame) を使用する。
  if (typeof window !== "undefined") {
    window.addEventListener("fortcraft:start", startGame);
  }

  document.addEventListener("keydown", (e) => {
    const typing = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
    // 開発用フォールバック：Enterキーで即開始（本番ではPlayroomのゲーム開始ボタンを使用）
    if (e.code === "Enter" && !typing && document.getElementById("hud").classList.contains("hidden")) {
      window.dispatchEvent(new Event("fortcraft:start"));
    }
  });
}

main().catch((err) => {
  console.error("初期化に失敗しました:", err);
});
