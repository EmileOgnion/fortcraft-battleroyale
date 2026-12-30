// ============================================================
// ファイル名: player.js
// 説明: プレイヤーの移動、ジャンプ、TPSカメラ追従、キーボード/マウス入力処理
// ============================================================
import * as THREE from "three";
import { clamp, lerp } from "./utils.js";

const SPEED = { walk: 5, run: 10, crouch: 2.5 };
const GRAVITY = 9.8;
const JUMP_SPEED = 5;

export class PlayerController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.dom = domElement;

    this.position = new THREE.Vector3(0, 1, 0);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = true;
    this.state = { hp: 100, shield: 100, wood: 100, stone: 0, metal: 0 };
    this.isAiming = false;
    this.isSprinting = false;
    this.isCrouching = false;
    this.lastDamageTime = -999;

    this.keys = {};
    this._bindInput();

    this.mesh = this._buildBodyMesh();
  }

  _buildBodyMesh() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshToonMaterial({ color: 0xff9800 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0, 4, 8), bodyMat);
    body.castShadow = true;
    body.position.y = 0.9;
    group.add(body);
    group.userData.bodyMesh = body;

    // 頭部（顔写真の貼り付け先）
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16), new THREE.MeshToonMaterial({ color: 0xffccaa }));
    head.position.y = 1.75;
    head.castShadow = true;
    group.add(head);
    group.userData.headMesh = head;

    // 顔面デカール（正面にだけ写真を貼るための板ポリゴン）
    const facePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    facePlane.position.set(0, 1.75, 0.3);
    group.add(facePlane);
    group.userData.faceMesh = facePlane;

    return group;
  }

  /** 画像アップロードされたスキンを体のマテリアルに適用 */
  applySkinTexture(texture) {
    const body = this.mesh.userData.bodyMesh;
    body.material.map = texture;
    body.material.color.set(0xffffff);
    body.material.needsUpdate = true;
  }

  /** 撮影した顔写真を頭部正面に貼り付け */
  applyFaceTexture(texture) {
    const face = this.mesh.userData.faceMesh;
    face.material.map = texture;
    face.material.opacity = 1;
    face.material.needsUpdate = true;
  }

  _bindInput() {
    window.addEventListener("keydown", (e) => (this.keys[e.code] = true));
    window.addEventListener("keyup", (e) => (this.keys[e.code] = false));

    this.dom.addEventListener("click", () => this.dom.requestPointerLock());
    document.addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== this.dom) return;
      const sensitivity = 0.0022;
      this.yaw -= e.movementX * sensitivity;
      this.pitch -= e.movementY * sensitivity;
      this.pitch = clamp(this.pitch, -Math.PI / 6, Math.PI / 3); // -30deg〜+60deg
    });
  }

  /** 毎フレーム移動を更新。groundHeightFn(x,z)=その場所の地面高さ を渡す */
  update(dt, groundHeightFn, buildings) {
    this.isSprinting = !!this.keys["ShiftLeft"];
    this.isCrouching = !!this.keys["ControlLeft"];

    let speed = SPEED.walk;
    if (this.isSprinting) speed = SPEED.run;
    if (this.isCrouching) speed = SPEED.crouch;

    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const move = new THREE.Vector3();
    if (this.keys["KeyW"]) move.add(forward);
    if (this.keys["KeyS"]) move.sub(forward);
    if (this.keys["KeyD"]) move.add(right);
    if (this.keys["KeyA"]) move.sub(right);
    if (move.lengthSq() > 0) move.normalize().multiplyScalar(speed * dt);

    this.position.x += move.x;
    this.position.z += move.z;

    // 重力・ジャンプ
    const groundY = groundHeightFn ? groundHeightFn(this.position.x, this.position.z) : 0;
    if (this.onGround && this.keys["Space"]) {
      this.velocity.y = JUMP_SPEED;
      this.onGround = false;
    }
    this.velocity.y -= GRAVITY * dt;
    this.position.y += this.velocity.y * dt;

    if (this.position.y <= groundY + 1) {
      this.position.y = groundY + 1;
      this.velocity.y = 0;
      this.onGround = true;
    }

    this.mesh.position.copy(this.position);
    this.mesh.position.y -= 1;
    this.mesh.rotation.y = this.yaw;

    this._updateCamera();

    // シールド自動回復
    if (performance.now() - this.lastDamageTime > 5000 && this.state.shield < 25) {
      this.state.shield = Math.min(25, this.state.shield + 1 * dt);
    }
  }

  _updateCamera() {
    const dist = 3, height = 2;
    const camOffset = new THREE.Vector3(
      -Math.sin(this.yaw) * dist * Math.cos(this.pitch),
      height + Math.sin(this.pitch) * dist,
      -Math.cos(this.yaw) * dist * Math.cos(this.pitch)
    );
    const desired = this.position.clone().add(camOffset);
    this.camera.position.lerp(desired, 0.1);
    this.camera.lookAt(this.position.clone().add(new THREE.Vector3(0, 1, 0)));
    this.camera.fov = this.isAiming ? 40 : 75;
    this.camera.updateProjectionMatrix();
  }

  getAimRay() {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    return { origin: this.camera.position.clone(), direction: dir };
  }

  applyDamage(amount, isHeadshot = false) {
    const dmg = isHeadshot ? amount * 2 : amount;
    this.lastDamageTime = performance.now();
    if (this.state.shield > 0) {
      const absorbed = Math.min(this.state.shield, dmg);
      this.state.shield -= absorbed;
      const remain = dmg - absorbed;
      this.state.hp = Math.max(0, this.state.hp - remain);
    } else {
      this.state.hp = Math.max(0, this.state.hp - dmg);
    }
    return this.state.hp <= 0;
  }
}
