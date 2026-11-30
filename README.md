# 列島フロント（iPhoneオフライン版 / GitHub Pages用）

v2.29 から、正式版（`src/`）と同じ**部品のまま**です（1つの html にはまとめません）。このフォルダは `src/` の複製で、手では直しません（`python src/tools/sync_pwa.py`、または `python src/check.py --write` でそろえる）。

## 中身
- `index.html`（ゲームの画面。`src/game.html` と同じ）・`css/`・`js/`・`data/`・`manifest.json`・`sw.js`・`icon-180.png`
- **フォルダ構成ごと**そのまま置くこと（`index.html` だけでは動かない）

## 公開手順（初回だけ）
1. GitHub でリポジトリを作る（Public。今は `retto-feont`）
2. このフォルダの中身を、フォルダ構成ごとアップロード（またはコミットして push）
3. Settings → Pages → Branch を「main / (root)」にして Save
4. 数分後に https://<ユーザー名>.github.io/<リポジトリ名>/ で開ける

## iPhoneで
1. Safariで上のURLを開く（この1回だけ通信が必要）
2. 共有ボタン →「ホーム画面に追加」
3. 以降はホームのアイコンから起動。機内モードでも遊べる

## 引き継ぎデータの移し方
旧ページ（単一html版・artifact版）で「📤 引き継ぎコードを書き出す」→ コピー →
新しいホーム画面版で「📥 コードから読み込む」に貼り付け。

## 更新するとき
1. `src/` を直したら `src/確認.bat`（または `python src/check.py`）で確認し、通ったら `python src/check.py --write` で、このフォルダを src と同じにする
2. `sw.js` の VERSION を書き換える（例：v2.29-1 → v2.29-2）
3. このフォルダの中身を push
4. iPhoneでアプリを2回開き直すと新版になる（1回目で裏取得、2回目で反映）
