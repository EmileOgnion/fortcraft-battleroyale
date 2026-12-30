// ============================================================
// ファイル名: game.js
// 説明: ゲームループ（requestAnimationFrame）、状態管理（GameState）、
//       ワールド生成、ホスト判定によるゲームロジック分岐
// ============================================================
import * as THREE from "three";
import { createScene, createCamera, createRenderer, updateEnvironment, handleResize } from "./renderer.js";
import { PlayerController } from "./player.js";
import { WeaponSystem, WEAPON_DB } from "./weapons.js";
import { GridSystem } from "./gridSystem.js";
import { BuildingSystem } from "./building.js";
import { BuildingEditSystem } from "./buildingEdit.js";
import { AIBot } from "./ai.js";
import { StormSystem } from "./storm.js";
import { SupplyDropSystem } from "./supplyDrop.js";
import { RemotePlayers } from "./remotePlayers.js";
import * as UI from "./ui.js";
import { randFloat, randInt, mulberry32, distXZ } from "./utils.js";

const MAP_SIZE = 1000;

export class GameState {
  constructor(multiplayer) {
    this.mp = multiplayer;
    this.canvas = document.getElementById("game-canvas");
    this.scene = createScene();
    this.camera = createCamera();
    this.renderer = createRenderer(this.canvas);
    handleResize(this.camera, this.renderer);

    this.player = new PlayerController(this.camera, this.canvas);
    this.scene.add(this.player.mesh);

    this.weaponSystem = new WeaponSystem(this.scene);
    this.grid = new GridSystem();
    this.building = new BuildingSystem(this.scene, this.grid);
    this.buildingEdit = new BuildingEditSystem(this.scene);
    this.storm = new StormSystem(this.scene, MAP_SIZE);
    this.supplyDrop = new SupplyDropSystem(this.scene);
    this.remotePlayers = new RemotePlayers(this.scene, multiplayer);
    this.emotes = null; // main.jsから起動後に設定される
    this._stateSyncTimer = 0;

    this.terrainAABBs = [];
    this.chests = [];
    this.aiBots = [];
    this.weaponSlots = [null, null, null, null, null];
    this.weaponSlots[0] = { id: "pistol", name: "ピストル", rarity: "common", ammo: Infinity };
    this.activeSlot = 0;

    this.killCount = 0;
    this.aliveCount = 30;
    this.gameOver = false;
    this.raycaster = new THREE.Raycaster();

    this._fireTimer = 0;
    this._lastFrame = performance.now();

    this.generateWorld(12345);
    this._bindActionKeys();
  }

  // ---------------- ワールド生成 ----------------
  generateWorld(seed) {
    const rand = mulberry32(seed);

    // 地面
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, 1, 1),
      new THREE.MeshToonMaterial({ color: 0x4caf50 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 海
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_SIZE * 3, MAP_SIZE * 3),
      new THREE.MeshToonMaterial({ color: 0x0277bd })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.5;
    this.scene.add(sea);

    // 木（簡略化：200本）
    for (let i = 0; i < 200; i++) {
      const x = (rand() - 0.5) * MAP_SIZE * 0.9;
      const z = (rand() - 0.5) * MAP_SIZE * 0.9;
      this._spawnTree(x, z);
    }
    // 岩
    for (let i = 0; i < 30; i++) {
      const x = (rand() - 0.5) * MAP_SIZE * 0.9;
      const z = (rand() - 0.5) * MAP_SIZE * 0.9;
      this._spawnRock(x, z);
    }
    // 建物（簡略化した箱型、都市エリア想定で中央寄りに30棟）
    for (let i = 0; i < 30; i++) {
      const x = (rand() - 0.5) * MAP_SIZE * 0.5;
      const z = (rand() - 0.5) * MAP_SIZE * 0.5;
      this._spawnBuilding(x, z, rand);
    }
    // 宝箱
    for (let i = 0; i < 20; i++) {
      const x = (rand() - 0.5) * MAP_SIZE * 0.8;
      const z = (rand() - 0.5) * MAP_SIZE * 0.8;
      this._spawnChest(x, z);
    }

    // AIボット（最大30体からプレイヤー分を引く。ソロ想定で29体）
    for (let i = 0; i < 29; i++) {
      const pos = new THREE.Vector3((rand() - 0.5) * MAP_SIZE * 0.8, 1, (rand() - 0.5) * MAP_SIZE * 0.8);
      this.aiBots.push(new AIBot(`ai${i}`, this.scene, pos));
    }
  }

  _spawnTree(x, z) {
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4), new THREE.MeshToonMaterial({ color: 0x5d4037 }));
    trunk.position.y = 2;
    const leaves = new THREE.Mesh(new THREE.ConeGeometry(2, 4, 8), new THREE.MeshToonMaterial({ color: 0x66bb6a }));
    leaves.position.y = 5;
    group.add(trunk, leaves);
    group.position.set(x, 0, z);
    group.castShadow = true;
    this.scene.add(group);
    this.terrainAABBs.push({ min: { x: x - 1, y: 0, z: z - 1 }, max: { x: x + 1, y: 6, z: z + 1 }, type: "tree", hp: 50 });
  }

  _spawnRock(x, z) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(randFloat(1, 2)), new THREE.MeshToonMaterial({ color: 0x757575 }));
    rock.position.set(x, 1, z);
    this.scene.add(rock);
    this.terrainAABBs.push({ min: { x: x - 2, y: 0, z: z - 2 }, max: { x: x + 2, y: 2, z: z + 2 }, type: "rock", hp: 100 });
  }

  _spawnBuilding(x, z, rand) {
    const w = 9, d = 9, hFloor = 3;
    const floors = randInt(1, 3);
    const wallMat = new THREE.MeshToonMaterial({ color: [0xffeb3b, 0xf44336, 0x2196f3, 0xffffff][randInt(0, 3)] });
    for (let f = 0; f < floors; f++) {
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), new THREE.MeshToonMaterial({ color: 0x8d6e63 }));
      floor.position.set(x, f * hFloor, z);
      this.scene.add(floor);
      const walls = new THREE.Mesh(new THREE.BoxGeometry(w, hFloor, d), wallMat);
      walls.position.set(x, f * hFloor + hFloor / 2, z);
      this.scene.add(walls);
    }
    this.terrainAABBs.push({ min: { x: x - w / 2, y: 0, z: z - d / 2 }, max: { x: x + w / 2, y: floors * hFloor, z: z + d / 2 }, type: "building", hp: 200 });
  }

  _spawnChest(x, z) {
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.6), new THREE.MeshToonMaterial({ color: 0xffd700 }));
    chest.position.set(x, 0.3, z);
    const light = new THREE.PointLight(0xffd700, 2, 3);
    chest.add(light);
    this.scene.add(chest);
    this.chests.push({ mesh: chest, x, z, opened: false });
  }

  groundHeightAt() { return 0; } // 簡略化：平坦地形（起伏は今回のビルドでは省略）

  // ---------------- 入力：建築・アイテム操作 ----------------
  _bindActionKeys() {
    window.addEventListener("keydown", (e) => {
      if (this.gameOver) return;
      if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return; // チャット入力中は操作を無視
      if (e.code === "Digit1") this.activeSlot = 0;
      if (e.code === "Digit2") this.activeSlot = 1;
      if (e.code === "Digit3") this.activeSlot = 2;
      if (e.code === "Digit4") this.activeSlot = 3;
      if (e.code === "Digit5") this.activeSlot = 4;

      if (this.building.active) {
        if (e.code === "KeyQ") this.building.setPattern("wall");
        if (e.code === "KeyE") this.building.setPattern("floor");
        if (e.code === "KeyR") this.building.setPattern("stair");
        if (e.code === "KeyT") this.building.setPattern("roof");
        if (e.code === "KeyB") this.building.cycleMaterial(this.player.state);
      }
      if (e.code === "KeyM") document.getElementById("map-screen").classList.toggle("hidden");
      if (e.code === "Tab") { e.preventDefault(); document.getElementById("inventory-screen").classList.toggle("hidden"); }
    });

    window.addEventListener("mousedown", (e) => {
      if (this.gameOver || document.pointerLockElement !== this.canvas) return;
      if (e.button === 0) this._handleLeftClick();
      if (e.button === 2) this.building.active = !this.building.active;
    });
    window.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  _handleLeftClick() {
    if (this.building.active) {
      const snap = this._computeBuildSnap();
      const { canBuild, reason } = this.building.updatePreview(snap, this.player.state, this.terrainAABBs);
      if (canBuild) {
        this.player.state[this.building.material] -= 10;
        this.building.place(snap, this.mp?.me?.id || "local", this.player.state);
      } else {
        UI.showBuildWarning(reason === "material" ? "素材が不足しています" : "ここには建築が出来ません", reason === "material");
      }
    } else {
      this._fireWeapon();
    }
  }

  _computeBuildSnap() {
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    // 地面平面との交点を簡易計算（建物・地形との厳密な交差は省略）
    const dir = this.raycaster.ray.direction;
    const origin = this.raycaster.ray.origin;
    const t = (0 - origin.y) / dir.y;
    const point = origin.clone().addScaledVector(dir, Math.max(0.1, Math.min(t, 10)));
    const normal = new THREE.Vector3(0, 1, 0);
    return this.grid.computeSnap(point, normal, this.building.pattern, this.player.position);
  }

  _fireWeapon() {
    const slot = this.weaponSlots[this.activeSlot];
    if (!slot) return;
    const def = WEAPON_DB[slot.id];
    const now = performance.now() / 1000;
    if (now - this._fireTimer < 1 / def.fireRate) return;
    this._fireTimer = now;

    const { origin, direction } = this.player.getAimRay();
    this.weaponSystem.fire(slot.id, origin, direction);

    // 命中判定：AIボットに対してRaycast
    this.raycaster.set(origin, direction);
    const aiMeshes = this.aiBots.filter((b) => b.alive).map((b) => b.mesh);
    const hits = this.raycaster.intersectObjects(aiMeshes, true);
    if (hits.length > 0) {
      const bot = this.aiBots.find((b) => b.mesh === hits[0].object || b.mesh === hits[0].object.parent);
      if (bot) {
        this.weaponSystem.hitEffect(hits[0].point, def.dmg);
        const result = bot.onHit(def.dmg);
        if (result === "dead") {
          this.killCount++;
          this.aliveCount--;
          UI.addKillfeed(`あなた が ${def.name} で ボット を排除`, true);
          UI.updateKillCount(this.killCount);
          UI.updateAliveCount(this.aliveCount, 30);
        }
      }
    }
  }

  // ---------------- メインループ ----------------
  start() {
    requestAnimationFrame(() => this._loop());
  }

  _loop() {
    const now = performance.now();
    const dt = Math.min((now - this._lastFrame) / 1000, 0.1);
    this._lastFrame = now;

    if (!this.gameOver) this._update(dt);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this._loop());
  }

  _update(dt) {
    this.player.update(dt, () => this.groundHeightAt(), this.building.buildings);
    this.weaponSystem.update(dt);
    this.building.regenerate(dt);
    updateEnvironment(this.scene, 1, dt);

    const safeZone = { center: this.storm.current.center, radius: this.storm.current.radius };
    this.storm.update(dt, [{ id: "me", position: this.player.position }], (id, dmg) => {
      this.player.applyDamage(dmg);
    });

    if (this.mp?.hostFlag) {
      const enemyPositions = [this.player.position];
      this.aiBots.forEach((bot) => bot.alive && bot.updateHostLogic(dt, enemyPositions, { center: safeZone.center, radius: safeZone.radius }));
    }

    // 建築プレビュー
    if (this.building.active) {
      const snap = this._computeBuildSnap();
      this.building.updatePreview(snap, this.player.state, this.terrainAABBs);
    } else {
      this.building.previewMesh.visible = false;
    }

    this.supplyDrop.update(dt, safeZone.center, safeZone.radius);

    // 自分の位置・回転を他プレイヤーに同期（送信頻度を抑える）
    this._stateSyncTimer += dt;
    if (this.mp?.me && this._stateSyncTimer > 0.08) {
      this._stateSyncTimer = 0;
      this.mp.setMine("pos", { x: this.player.position.x, y: this.player.position.y, z: this.player.position.z });
      this.mp.setMine("rot", this.player.yaw);
    }
    if (this.mp) {
      this.remotePlayers.update(dt, this.mp.me?.id);
      this.emotes?.update((id) => (id === this.mp.me?.id ? this.player.position : this.remotePlayers.getHeadPosition(id)));
    }

    // UI更新
    UI.updateHealthShield(this.player);
    UI.updateMaterials(this.player);
    UI.renderWeaponSlots(this.weaponSlots, this.activeSlot);
    UI.drawMinimap(document.getElementById("minimap-canvas"), {
      playerPos: this.player.position,
      playerYaw: this.player.yaw,
      safeZone: { center: safeZone.center, radius: safeZone.radius },
      nextZone: this.storm.next,
      mapSize: MAP_SIZE,
      chests: this.chests.filter((c) => !c.opened).map((c) => ({ x: c.x, z: c.z })),
      supplyDrops: this.supplyDrop.drops.filter((d) => !d.opened).map((d) => ({ x: d.mesh.position.x, z: d.mesh.position.z })),
    });

    const distOutside = distXZ(this.player.position, { x: safeZone.center.x, z: safeZone.center.y }) - safeZone.radius;
    UI.updateStormVignette(Math.max(0, distOutside));

    this._checkInteractionPrompt();

    if (this.player.state.hp <= 0 && !this.gameOver) this._onPlayerDeath();
    if (this.aliveCount <= 1 && !this.gameOver) this._onVictory();
  }

  _checkInteractionPrompt() {
    let prompt = null;
    for (const chest of this.chests) {
      if (chest.opened) continue;
      if (distXZ(this.player.position, { x: chest.x, z: chest.z }) < 2) { prompt = "E：宝箱を開ける"; break; }
    }
    for (const drop of this.supplyDrop.drops) {
      if (drop.opened || drop.state !== "landed") continue;
      if (distXZ(this.player.position, { x: drop.mesh.position.x, z: drop.mesh.position.z }) < 2) { prompt = "E：補給物資を開ける"; break; }
    }
    UI.showPrompt(prompt);
  }

  _onPlayerDeath() {
    this.gameOver = true;
    document.exitPointerLock();
    const screen = document.getElementById("end-screen");
    document.getElementById("end-stats").textContent = `排除数：${this.killCount}`;
    screen.classList.remove("hidden");
  }

  _onVictory() {
    this.gameOver = true;
    document.exitPointerLock();
    const screen = document.getElementById("end-screen");
    document.getElementById("victory-banner").classList.remove("hidden");
    document.getElementById("end-stats").textContent = `排除数：${this.killCount}`;
    screen.classList.remove("hidden");
  }
}
