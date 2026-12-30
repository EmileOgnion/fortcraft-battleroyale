// ============================================================
// ファイル名: supplyDrop.js
// 説明: 補給物資の投下演出・着地・開封処理
// ============================================================
import * as THREE from "three";
import { randFloat } from "./utils.js";

export class SupplyDropSystem {
  constructor(scene) {
    this.scene = scene;
    this.drops = []; // {mesh, parachute, state, y, targetPos, opened}
    this.timer = 90; // 初回90秒後
  }

  update(dt, safeZoneCenter, safeZoneRadius) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.spawnDrop(safeZoneCenter, safeZoneRadius);
      this.timer = randFloat(60, 90);
    }

    for (const drop of this.drops) {
      if (drop.state === "falling") {
        drop.mesh.position.y -= 2 * dt;
        drop.mesh.rotation.y += dt * (Math.PI / 2); // 1周/4秒
        if (drop.mesh.position.y <= 0.5) {
          drop.mesh.position.y = 0.5;
          drop.state = "landed";
          this.scene.remove(drop.parachute);
          this._spawnDust(drop.mesh.position);
          this._spawnSmoke(drop);
        }
      }
    }
  }

  spawnDrop(center, radius) {
    const pos = new THREE.Vector3(
      center.x + randFloat(-radius * 0.6, radius * 0.6),
      150,
      center.y + randFloat(-radius * 0.6, radius * 0.6)
    );

    const boxMat = [
      new THREE.MeshToonMaterial({ color: 0x2196f3 }),
      new THREE.MeshToonMaterial({ color: 0xffffff }),
      new THREE.MeshToonMaterial({ color: 0x2196f3 }),
      new THREE.MeshToonMaterial({ color: 0xffffff }),
      new THREE.MeshToonMaterial({ color: 0x2196f3 }),
      new THREE.MeshToonMaterial({ color: 0xffffff }),
    ];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), boxMat);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const parachute = new THREE.Mesh(
      new THREE.SphereGeometry(2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    parachute.position.copy(pos).add(new THREE.Vector3(0, 2, 0));
    this.scene.add(parachute);
    mesh.userData.parachuteRef = parachute;

    this.drops.push({ mesh, parachute, state: "falling", opened: false, id: `drop${Date.now()}` });
  }

  _spawnDust(pos) {
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 6), new THREE.MeshBasicMaterial({ color: 0x795548 }));
      m.position.copy(pos);
      this.scene.add(m);
      setTimeout(() => this.scene.remove(m), 300);
    }
  }

  _spawnSmoke(drop) {
    const smoke = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.8, 3, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xf44336, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    smoke.position.copy(drop.mesh.position).add(new THREE.Vector3(0, 1.5, 0));
    this.scene.add(smoke);
    drop.smoke = smoke;
    setTimeout(() => { if (!drop.opened) this.scene.remove(smoke); }, 30000);
  }

  /** 開封処理：金色ビーム＋ライトを生成し、中身をドロップ */
  open(drop) {
    if (drop.opened) return;
    drop.opened = true;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 10, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.8 })
    );
    beam.position.copy(drop.mesh.position).add(new THREE.Vector3(0, 5, 0));
    this.scene.add(beam);
    const light = new THREE.PointLight(0xffd700, 5, 10);
    light.position.copy(drop.mesh.position);
    this.scene.add(light);
    setTimeout(() => this.scene.remove(beam), 3000);
    setTimeout(() => this.scene.remove(light), 2000);
    if (drop.smoke) this.scene.remove(drop.smoke);
    setTimeout(() => this.scene.remove(drop.mesh), 5000);
  }
}
