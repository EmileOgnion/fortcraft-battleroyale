// ============================================================
// ファイル名: skin.js
// 説明: プレイヤーの見た目カスタマイズ。
//       ・好きな画像をアップロードして体のスキン（マテリアル）として使用
//       ・カメラで自分の顔を撮影し、そのままキャラクターの顔面に貼り付け
//       画像はローカルで加工し、同期用に小さく圧縮したdataURLを個人stateへ保存する。
// ============================================================
import * as THREE from "three";

const MAX_TEX_SIZE = 256; // 同期コスト削減のため送信前に縮小する

export class SkinSystem {
  constructor(multiplayer, { skinFileInput, cameraBtn, cameraModal, videoEl, shotBtn, closeCamBtn, previewCanvas }) {
    this.mp = multiplayer;
    this.els = { skinFileInput, cameraBtn, cameraModal, videoEl, shotBtn, closeCamBtn, previewCanvas };
    this.onSkinChange = null; // (dataUrl) => void  ローカル反映用コールバック
    this.onFaceChange = null; // (dataUrl) => void

    this._bind();
  }

  _bind() {
    this.els.skinFileInput.addEventListener("change", (e) => this._handleSkinFile(e.target.files?.[0]));
    this.els.cameraBtn.addEventListener("click", () => this.openCamera());
    this.els.closeCamBtn.addEventListener("click", () => this.closeCamera());
    this.els.shotBtn.addEventListener("click", () => this.takeShot());
  }

  async _handleSkinFile(file) {
    if (!file) return;
    const dataUrl = await this._fileToResizedDataUrl(file, MAX_TEX_SIZE);
    this._applyAndBroadcast("skinTexture", dataUrl, this.onSkinChange);
  }

  _fileToResizedDataUrl(file, maxSize) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(this._resizeToDataUrl(img, maxSize));
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  _resizeToDataUrl(img, maxSize) {
    const canvas = document.createElement("canvas");
    canvas.width = maxSize; canvas.height = maxSize;
    const ctx = canvas.getContext("2d");
    // 中央を正方形クロップして縮小
    const s = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, maxSize, maxSize);
    return canvas.toDataURL("image/jpeg", 0.7);
  }

  async openCamera() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      this.els.videoEl.srcObject = this.stream;
      this.els.cameraModal.classList.remove("hidden");
    } catch (e) {
      alert("カメラを利用できませんでした（権限が許可されているか確認してください）。");
    }
  }

  closeCamera() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.els.cameraModal.classList.add("hidden");
  }

  /** 撮影：正方形に中央クロップし、そのままキャラクターの顔テクスチャとして適用 */
  takeShot() {
    const video = this.els.videoEl;
    const s = Math.min(video.videoWidth, video.videoHeight);
    const canvas = this.els.previewCanvas;
    canvas.width = MAX_TEX_SIZE; canvas.height = MAX_TEX_SIZE;
    const ctx = canvas.getContext("2d");
    // 鏡像補正（自撮りプレビューと同じ向きになるよう反転）
    ctx.translate(MAX_TEX_SIZE, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, (video.videoWidth - s) / 2, (video.videoHeight - s) / 2, s, s, 0, 0, MAX_TEX_SIZE, MAX_TEX_SIZE);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    this._applyAndBroadcast("faceTexture", dataUrl, this.onFaceChange);
    this.closeCamera();
  }

  _applyAndBroadcast(stateKey, dataUrl, localCallback) {
    localCallback?.(dataUrl);
    // Playroomの個人stateに保存して他プレイヤーにも同期（送信量が大きい場合は自動で失敗することがある点に注意）
    this.mp.setMine(stateKey, dataUrl);
  }

  /** 他プレイヤーのスキン/顔テクスチャをThree.jsテクスチャとして読み込む */
  static loadTextureFromDataUrl(dataUrl) {
    return new Promise((resolve) => {
      const loader = new THREE.TextureLoader();
      loader.load(dataUrl, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; resolve(tex); }, undefined, () => resolve(null));
    });
  }
}
