# 列島フロント（iPhoneオフライン版 / GitHub Pages用）

## 公開手順（初回だけ）
1. GitHubで新しいリポジトリを作る（例: retto-front、Public）
2. このフォルダの4ファイル（index.html / manifest.json / sw.js / icon-180.png）をアップロード
   （リポジトリ画面の「Add file → Upload files」にドラッグ＆ドロップでOK）
3. Settings → Pages → Branch を「main / (root)」にして Save
4. 数分後に https://<ユーザー名>.github.io/retto-front/ で開ける

## iPhoneで
1. Safariで上のURLを開く（この1回だけ通信が必要）
2. 共有ボタン →「ホーム画面に追加」
3. 以降はホームのアイコンから起動。機内モードでも遊べる

## 引き継ぎデータの移し方
旧ページ（artifact版）で「📤 引き継ぎコードを書き出す」→ コピー →
新しいホーム画面版で「📥 コードから読み込む」に貼り付け。

## 更新するとき
1. `../src/ビルド.bat` をダブルクリック（index.html が部品から作り直される）
2. sw.js の VERSION を書き換える
3. 4ファイルをアップロード
4. iPhoneでアプリを2回開き直すと新版になる（1回目で裏取得、2回目で反映）
