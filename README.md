# 列島フロント（iPhoneオフライン版 / GitHub Pages用）

v2.29 から、正式版（`src/`）と同じ**部品のまま**です（1つの html にはまとめません）。

このリポジトリと PC の `src/` は**双方向で同期**します。リポ側（GitHub 上の PR）でも、PC 側（`src/`）でも直してよく、git を通して両方をそろえます（手順は下の「双方向同期」）。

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

## 双方向同期
PC では、このリポを入れたフォルダ（`src/check.py --write` の書き出し先）を git のクローンにしておく。

### PC で直すとき
1. `python src/tools/pull_from_pwa.py` で、GitHub の変更を `src/` に取り込む
   - `src/` にまだ書き出していない変更があれば、何もせず止まる（先に書き出して commit する）
   - なければ書き出し先フォルダで `git pull` し、`index.html` → `src/game.html`、`css/`・`js/`・`data/` → `src/` の同じ場所へ戻す
2. `src/` を直し、`src/確認.bat`（または `python src/check.py`）で確認
3. 通ったら `python src/check.py --write` で書き出し、`sw.js` の VERSION を上げる（例：v2.40-1 → v2.40-2）
4. 書き出し先フォルダで `git add -A`・`git commit`・`git push`
   - push が断られたら、先に GitHub 側が進んでいる。`pull_from_pwa.py` で合わせ、もう一度確認して push

### リポ（GitHub）で直すとき
- 直してよいのは `index.html`・`css/`・`js/`・`data/`・`sw.js`。`src/` にしかない部品（`check.py` など）はリポにない
- ファイルを足したら `index.html` の読み込みと `sw.js` の FILES にも足す
- `sw.js` の VERSION を上げる
- `main` へは PR を通して入れる。PC は次の `git pull` と `pull_from_pwa.py` で受け取る

### 書き出しで消さないもの
`check.py --write`（`sync_pwa.py`）は、`.git/`・`.gitattributes`・`README.md`・`CHANGELOG.md` を消したり上書きしたりしない。

## iPhoneへの反映
`main` に入った版が GitHub Pages に出る。iPhoneでアプリを2回開き直すと新版になる（1回目で裏取得、2回目で反映）。
