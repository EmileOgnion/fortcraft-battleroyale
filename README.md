# FortCraft Battle Royale

ブラウザだけで遊べるバトルロイヤル風ゲーム。Three.js + Playroom.jsで製作し、GitHub Pagesのみで完結します。

## 🎮 遊び方
1. 以下のURLをブラウザで開く（GitHub Pages）
   `https://あなたのユーザー名.github.io/fortcraft-battleroyale/`
2. 「部屋を作成」で部屋コードを発行、または「部屋に参加」で友達の部屋コードを入力
3. 全員が「準備完了」になったらホストが「ゲーム開始」
4. バトルバスから降下してバトルロイヤル開始！

## 🚀 GitHub Pagesへの公開方法
1. このリポジトリをFork、またはこのフォルダをそのままpush
2. Settings → Pages → Source: Deploy from a branch → main / (root)
3. 数分後に `https://あなたのユーザー名.github.io/fortcraft-battleroyale/` でアクセス可能

## 🛠️ 技術スタック
- Frontend: HTML5, CSS3, JavaScript (ES Modules), Three.js (CDN)
- Multiplayer: Playroom.js (CDN, 無料枠)
- Hosting: GitHub Pages（完全無料）

## ⚠️ 注意事項
- Playroom.jsの無料枠を使用しています。無料枠の上限はPlayroomの料金ページを確認してください。
- ホスト（部屋を作った人）が切断すると、自動的に別の参加者がホストになります。
- インターネット接続が必要です。
- 本リポジトリは最初の動作版（コア機能のみ）です。元の詳細仕様のうち省略した範囲は下記「既知の制限」を参照してください。

## 既知の制限（今回のビルドで未実装・簡略化した部分）
- 建築編集の3×3タイル編集は簡略実装（見た目の開口表現が簡易的）
- マップの起伏（丘・谷）は未生成（平坦な地形）
- Playroomのstate同期は骨組みのみ。射撃・建築・AI・ストームの完全なホスト権威同期ロジックは各ファイルのコメントを参考に追加実装が必要
- 武器種・レア度のバリエーションは代表値のみ実装（全レア度・全ステータスは未収録）
- 落下ダメージ、坂道判定、近接攻撃（ツルハシ）、ピング表示の実測、インベントリのドラッグ&ドロップは未実装

## 📜 ライセンス
MIT License
