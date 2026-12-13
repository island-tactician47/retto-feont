#!/usr/bin/env bash
# 公開用フォルダを組み立てる。
#   使い方: build.sh <mainの中身> <loop/improveの中身 または ""> <出力先> <この道具のフォルダ>
# 出力先の直下に main をそのまま置き（本番）、preview/ に loop/improve を置く（試作版）。
# 試作版は本番と混ざらないように次の4点だけ変える。
#   1. 保存データを分ける（preview-shim.js が localStorage のキーを "preview:" 付きに読み替える。
#      初めて開いたときだけ本番の保存データを写して、続きから試せるようにする）
#   2. service worker を試作版専用のもの（preview-sw.js）に差し替える
#   3. タイトルとホーム画面の名前に「試作版」を付ける
#   4. 画面の隅に「試作版」と版の目印を小さく出す（preview-shim.js）
set -euo pipefail

MAIN="$1"; PREV="$2"; OUT="$3"; TOOL="$4"

rm -rf "$OUT"
mkdir -p "$OUT"

copy_tree() {   # .git と .github は公開しない
  (cd "$1" && tar --exclude=./.git --exclude=./.github -cf - .) | (cd "$2" && tar -xf -)
}

copy_tree "$MAIN" "$OUT"
git -C "$MAIN" rev-parse --short HEAD > "$OUT/.build-main" 2>/dev/null || echo "?" > "$OUT/.build-main"
echo "-" > "$OUT/.build-preview"

if [ -n "$PREV" ]; then
  P="$OUT/preview"
  mkdir -p "$P"
  copy_tree "$PREV" "$P"
  sha=$(git -C "$PREV" rev-parse --short HEAD 2>/dev/null || echo "?")
  echo "$sha" > "$OUT/.build-preview"

  cp "$TOOL/preview-shim.js" "$P/preview-shim.js"
  sed -i "s/__PREVIEW_SHA__/$sha/" "$P/preview-shim.js"
  cp "$TOOL/preview-sw.js" "$P/sw.js"

  # 他のどのスクリプトより先に読み込む
  sed -i -E '0,/<head[^>]*>/s//&<script src="preview-shim.js"><\/script>/' "$P/index.html"
  sed -i -E 's#<title>([^<]*)</title>#<title>【試作版】\1</title>#' "$P/index.html"
  grep -q 'src="preview-shim.js"' "$P/index.html" || { echo "試作版: index.html に preview-shim.js を差し込めなかった" >&2; exit 1; }

  # ホーム画面に追加したときの名前（iPhone）
  sed -i -E 's#(<meta name="apple-mobile-web-app-title" content=")([^"]*)"#\1試作 \2"#' "$P/index.html"

  for mf in "$P/manifest.json"; do
    [ -f "$mf" ] || continue
    python3 - "$mf" <<'PY'
import json, sys
p = sys.argv[1]
m = json.load(open(p, encoding="utf-8"))
m["name"] = "【試作版】" + m.get("name", "")
m["short_name"] = "試作 " + m.get("short_name", "")
json.dump(m, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PY
  done
fi

touch "$OUT/.nojekyll"
echo "組み立て完了: main $(cat "$OUT/.build-main") / 試作版 $(cat "$OUT/.build-preview")"
