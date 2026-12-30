// ============================================================
// ファイル名: ui.js
// 説明: HUD要素のDOM更新（HP・シールド・素材・武器スロット・キルログ・プロンプト・ミニマップ）
// ============================================================
import { RARITY_COLOR } from "./weapons.js";

export function updateHealthShield(player) {
  const hpBar = document.querySelector("#health-bar .health-fill");
  const hpLabel = document.querySelector("#health-bar .bar-label");
  hpBar.style.width = `${player.state.hp}%`;
  hpLabel.textContent = `${Math.round(player.state.hp)}/100`;

  const sBar = document.querySelector("#shield-bar .shield-fill");
  const sLabel = document.querySelector("#shield-bar .bar-label");
  sBar.style.width = `${player.state.shield}%`;
  sLabel.textContent = `${Math.round(player.state.shield)}/100`;
}

export function updateMaterials(player) {
  document.querySelector("#mat-wood span").textContent = Math.floor(player.state.wood);
  document.querySelector("#mat-stone span").textContent = Math.floor(player.state.stone);
  document.querySelector("#mat-metal span").textContent = Math.floor(player.state.metal);
}

export function renderWeaponSlots(slots, activeIndex) {
  const container = document.getElementById("weapon-slots");
  container.innerHTML = "";
  for (let i = 0; i < 5; i++) {
    const slot = document.createElement("div");
    slot.className = "slot" + (i === activeIndex ? " active" : "");
    const item = slots[i];
    if (item) {
      slot.innerHTML = `<div>${item.name}</div><div class="ammo">${item.ammo ?? ""}</div>`;
      const line = document.createElement("div");
      line.className = "rarity-line";
      line.style.background = `#${RARITY_COLOR[item.rarity].toString(16).padStart(6, "0")}`;
      slot.appendChild(line);
    }
    container.appendChild(slot);
  }
}

export function showPrompt(text) {
  const el = document.getElementById("prompt");
  el.textContent = text;
  el.classList.toggle("hidden", !text);
}

let warningTimer = null;
export function showBuildWarning(text, isMaterialWarning = false) {
  const el = document.getElementById("build-warning");
  if (!text) { el.classList.add("hidden"); return; }
  el.textContent = text;
  el.classList.toggle("mat-warning", isMaterialWarning);
  el.classList.remove("hidden");
  clearTimeout(warningTimer);
  warningTimer = setTimeout(() => el.classList.add("hidden"), 2000);
}

export function addKillfeed(text, isSelf = false) {
  const feed = document.getElementById("killfeed");
  const div = document.createElement("div");
  div.textContent = text;
  if (isSelf) div.classList.add("self-kill");
  feed.appendChild(div);
  setTimeout(() => div.remove(), 5000);
}

export function updateAliveCount(n, total) {
  document.getElementById("alive-count").textContent = `生存：${n}/${total}`;
}
export function updateKillCount(n) {
  document.getElementById("kill-count").textContent = `排除数：${n}`;
}

export function updatePingWarning(ping) {
  const el = document.getElementById("ping-warning");
  if (ping > 150) {
    el.textContent = `接続が不安定です（ping: ${ping}ms）`;
    el.classList.remove("hidden");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.add("hidden"), 5000);
  }
}

export function updateStormVignette(distanceInsideStorm) {
  const el = document.getElementById("storm-vignette");
  const density = Math.min(1, distanceInsideStorm / 50);
  el.style.boxShadow = `inset 0 0 150px ${60 + density * 60}px rgba(156, 39, 176, ${density * 0.5})`;
}

/** ミニマップを描画 */
export function drawMinimap(canvas, { playerPos, playerYaw, safeZone, nextZone, mapSize, chests = [], supplyDrops = [] }) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const scale = w / mapSize;
  const toMap = (x, z) => [w / 2 + x * scale, h / 2 + z * scale];

  // 安全圏
  ctx.strokeStyle = "#2196f3";
  ctx.lineWidth = 2;
  const [cx, cy] = toMap(safeZone.center.x - playerPos.x, safeZone.center.y - playerPos.z);
  ctx.beginPath(); ctx.arc(cx, cy, safeZone.radius * scale, 0, Math.PI * 2); ctx.stroke();

  if (nextZone) {
    ctx.strokeStyle = "#ffffff";
    ctx.setLineDash([4, 4]);
    const [nx, ny] = toMap(nextZone.center.x - playerPos.x, nextZone.center.y - playerPos.z);
    ctx.beginPath(); ctx.arc(nx, ny, nextZone.radius * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  chests.forEach((c) => {
    const [x, y] = toMap(c.x - playerPos.x, c.z - playerPos.z);
    ctx.fillStyle = "#ffd700";
    ctx.fillRect(x - 3, y - 3, 6, 6);
  });

  supplyDrops.forEach((d) => {
    const [x, y] = toMap(d.x - playerPos.x, d.z - playerPos.z);
    ctx.fillStyle = "#ffffff";
    ctx.font = "16px sans-serif";
    ctx.shadowColor = "#ffffff"; ctx.shadowBlur = 4;
    ctx.fillText("★", x - 8, y + 6);
    ctx.shadowBlur = 0;
  });

  // プレイヤー（中央固定の白い三角形）
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(playerYaw);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(0, -6); ctx.lineTo(4, 5); ctx.lineTo(-4, 5); ctx.closePath();
  ctx.fill();
  ctx.restore();
}
