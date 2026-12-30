// ============================================================
// ファイル名: lobby.js
// 説明: PlayroomロビーUIの上に重ねるカスタム装飾（部屋コード表示・招待コピー・色選択・
//       プリセットチャット・自由入力チャット・スキン/顔写真アップロード）
// ============================================================
import { ChatSystem } from "./chat.js";
import { SkinSystem } from "./skin.js";

const PLAYER_COLORS = [
  { name: "青", hex: 0x2196f3 },
  { name: "赤", hex: 0xf44336 },
  { name: "緑", hex: 0x4caf50 },
  { name: "黄", hex: 0xffeb3b },
  { name: "紫", hex: 0x9c27b0 },
  { name: "橙", hex: 0xff9800 },
];

export function setupLobbyUI(multiplayer) {
  const codeDisplay = document.getElementById("room-code-display");
  const updateCode = () => {
    const code = multiplayer.roomCode;
    if (code) codeDisplay.textContent = `部屋コード: ${code}`;
  };
  updateCode();
  setInterval(updateCode, 1000);

  // 招待リンク＝そのリンクから開いた人だけがチャットできる「合言葉」付きURL
  document.getElementById("invite-copy-btn").addEventListener("click", async () => {
    const code = multiplayer.roomCode || "----";
    const url = multiplayer.getInviteUrl();
    const text = `FortCraftに招待されました！\nゲームURL：${url}\n部屋コード：${code}\nこのリンクから開くとチャットもできます。URLを開いて部屋コードを入力してください！`;
    try {
      await navigator.clipboard.writeText(text);
      const toast = document.getElementById("copy-toast");
      toast.classList.remove("hidden");
      setTimeout(() => toast.classList.add("hidden"), 2000);
    } catch (e) { /* クリップボード権限なし等は無視 */ }
  });

  const colorPicker = document.getElementById("color-picker");
  PLAYER_COLORS.forEach((c) => {
    const el = document.createElement("div");
    el.className = "color-swatch";
    el.style.background = `#${c.hex.toString(16).padStart(6, "0")}`;
    el.title = c.name;
    el.addEventListener("click", () => multiplayer.setMine("color", c.hex));
    colorPicker.appendChild(el);
  });

  document.querySelectorAll("#preset-chat button").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!multiplayer.isInvited(multiplayer.me)) return;
      multiplayer.setMine("chatMsg", { text: btn.dataset.msg, ts: Date.now() });
    });
  });

  // 自由入力チャット（招待済みのみ送信可。ChatSystem内で判定・ロック表示）
  const lobbyChat = new ChatSystem(multiplayer, {
    logEl: document.getElementById("lobby-chat-log"),
    inputEl: document.getElementById("lobby-chat-input"),
    formEl: document.getElementById("lobby-chat-form"),
    lockedNoticeEl: document.getElementById("chat-locked-notice"),
  });

  // スキン画像アップロード・顔写真撮影（ロビーで設定→ゲーム開始時に自キャラへ反映）
  const skinSystem = new SkinSystem(multiplayer, {
    skinFileInput: document.getElementById("skin-file-input"),
    cameraBtn: document.getElementById("camera-btn"),
    cameraModal: document.getElementById("camera-modal"),
    videoEl: document.getElementById("camera-video"),
    shotBtn: document.getElementById("camera-shot-btn"),
    closeCamBtn: document.getElementById("camera-close-btn"),
    previewCanvas: document.getElementById("camera-preview-canvas"),
  });

  return { lobbyChat, skinSystem };
}

export function hideLobbyUI() {
  document.getElementById("lobby-overlay").classList.add("hidden");
}
