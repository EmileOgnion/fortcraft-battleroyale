// ============================================================
// ファイル名: renderer.js
// 説明: Three.jsのScene / Camera / Renderer / ライティング / 空・雲・遠景の初期化
// ============================================================
import * as THREE from "three";
import { randFloat } from "./utils.js";

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 80, 250);

  const hemi = new THREE.HemisphereLight(0x87ceeb, 0x90ee90, 0.7);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff5e1, 1.3);
  sun.position.set(100, 200, 100);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 500;
  sun.shadow.camera.left = -150;
  sun.shadow.camera.right = 150;
  sun.shadow.camera.top = 150;
  sun.shadow.camera.bottom = -150;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const ambient = new THREE.AmbientLight(0x404040, 0.3);
  scene.add(ambient);

  addClouds(scene);
  addMountains(scene);

  return scene;
}

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
  return camera;
}

function addClouds(scene) {
  const cloudGroup = new THREE.Group();
  const mat = new THREE.MeshToonMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 10; i++) {
    const cloud = new THREE.Group();
    const puffs = randFloat(3, 5);
    for (let j = 0; j < puffs; j++) {
      const geo = new THREE.SphereGeometry(randFloat(3, 6), 8, 8);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(randFloat(-5, 5), randFloat(-1, 1), randFloat(-5, 5));
      cloud.add(m);
    }
    cloud.position.set(randFloat(-400, 400), randFloat(40, 60), randFloat(-400, 400));
    cloudGroup.add(cloud);
  }
  cloudGroup.userData.isCloudGroup = true;
  scene.add(cloudGroup);
  scene.userData.clouds = cloudGroup;
}

function addMountains(scene) {
  const mat = new THREE.MeshToonMaterial({ color: 0x757575 });
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const dist = 480;
    const geo = new THREE.ConeGeometry(randFloat(40, 70), randFloat(60, 120), 6);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(Math.cos(angle) * dist, 20, Math.sin(angle) * dist);
    scene.add(m);
  }
}

/** 毎フレーム呼び出す：雲の移動、リサイズ対応 */
export function updateEnvironment(scene, windSpeed, dt) {
  const clouds = scene.userData.clouds;
  if (clouds) {
    clouds.children.forEach((c) => {
      c.position.x += windSpeed * 0.02 * dt * 60;
      if (c.position.x > 450) c.position.x = -450;
    });
  }
}

export function handleResize(camera, renderer) {
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}
