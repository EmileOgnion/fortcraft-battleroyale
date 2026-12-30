// ============================================================
// ファイル名: chat.js
// 説明: 自由入力のチャット機能。招待リンクから参加したプレイヤーのみ発言可能。
//       各プレイヤーの個人stateに最新メッセージを書き込み、全員がそれを購読して表示する。
// ============================================================
const MAX_LOG = 50;

export class ChatSystem {
  constructor(multiplayer, { logEl, inputEl, formEl, lockedNoticeEl }) {
    this.mp = multiplayer;
    this.logEl = logEl;
    this.inputEl = inputEl;
    this.formEl = formEl;
    this.lockedNoticeEl = lockedNoticeEl;
    this.seenTimestamps = new Set();

    this._refreshLockState();
    this.formEl.addEventListener("submit", (e) => {
      e.preventDefault();
      this.send(this.inputEl.value);
    });

    // 新規参加者の発言も拾えるように購読
    this.mp.onPlayerJoin((player) => this._watchPlayer(player));
    this.mp.getAllPlayers().forEach((p) => this._watchPlayer(p));

    setInterval(() => this._refreshLockState(), 1000);
  }

  _refreshLockState() {
    const allowed = this.mp.isInvited(this.mp.me);
    this.inputEl.disabled = !allowed;
    this.formEl.querySelector("button")?.toggleAttribute("disabled", !allowed);
    this.lockedNoticeEl.classList.toggle("hidden", allowed);
  }

  _watchPlayer(player) {
    if (!player) return;
    // playroomkitはonStateChangeで変更監視できるのでチャット用キーを購読
    player.onStateChange?.((key, value) => {
      if (key !== "chatMsg" || !value) return;
      this._handleIncoming(player, value);
    });
  }

  _handleIncoming(player, msg) {
    if (!msg?.text || this.seenTimestamps.has(msg.ts)) return;
    if (!this.mp.isInvited(player)) return; // 招待されていない参加者の発言は表示しない（なりすまし対策の簡易実装）
    this.seenTimestamps.add(msg.ts);
    this._appendLine(player.getProfile?.()?.name || "プレイヤー", msg.text);
  }

  _appendLine(name, text) {
    const div = document.createElement("div");
    div.className = "chat-line";
    div.textContent = `${name}: ${text}`;
    this.logEl.appendChild(div);
    this.logEl.scrollTop = this.logEl.scrollHeight;
    while (this.logEl.children.length > MAX_LOG) this.logEl.removeChild(this.logEl.firstChild);
  }

  send(text) {
    text = (text || "").trim().slice(0, 200);
    if (!text) return;
    if (!this.mp.isInvited(this.mp.me)) return; // 未招待は送信不可
    const msg = { text, ts: Date.now() };
    this.mp.setMine("chatMsg", msg);
    this.inputEl.value = "";
  }
}
