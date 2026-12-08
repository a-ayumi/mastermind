# MASTERMIND — AI へのルール

> 王道マスターマインド（Hit & Blow）の中核ロジックを DOM から切り離して組み上げ、あとからビジュアルやアレンジルールを差し替えられる構成にしたプロトタイプ。

## コマンド
- `npm run dev` — 開発サーバー
- `npm run test` — Vitest 単体テスト＆ソルバー自動対戦テスト
- `npm run typecheck` — 型チェックのみ
- `npm run build` — 型チェック + 本番ビルド（作業の区切りごとに必ず通す）

## 構成
- `index.html` — 盤面・アシストバー・入力ドック・設定モーダル・戦績モーダル
- `src/style.css` — スマホ縦画面（390×844）と PC（1280×800）対応のミニマルな実用 UI
- `src/core/types.ts` — ルール定数・プリセット（4種+カスタム）・状態型・設定正規化
- `src/core/rng.ts` — 決定論的シード PRNG（Mulberry32）
- `src/core/evaluator.ts` — Hit & Blow 判定・秘密コード生成・探索空間計算・コードエンコード
- `src/core/solver.ts` — 残り候補追跡（10万通りまで厳密列挙）とミニマックス/サンプリング最適手・1桁開示ヒント
- `src/core/storage.ts` — `localStorage` の戦績・設定保存（型・範囲の厳格バリデーション付き）
- `src/core/engine.ts` — UI 非依存のゲーム状態機械（`MastermindEngine`）＋ルール拡張フック
- `src/core/*.test.ts` — 判定・ソルバー・エンジン・保存の自動テスト
- `src/ui/palette.ts` — 視認性重視の 10 色パレット定義（コアから分離）
- `src/main.ts` — DOM 生成レンダラー・キーボード/クリック操作・デバッグ入口 `window.__mastermind`
- `tools/test/verify.py` — Playwright 自動検証＆スマホ/PC スクリーンショット撮影

## デバッグの入口
- `window.__mastermind`：`.engine` / `.state()` / `.stats()` / `.secret()` / `.newGame(config?, seed?)` / `.setAssist(assist)` / `.submit(guess)` / `.requestHint()` / `.requestReveal()` / `.resetStats()`

## ルール
- `src/core/` は DOM やブラウザ API に直接依存しない（`StorageLike` 経由で注入・自動検出）
- 外部文字列やユーザー入力を `innerHTML` に入れない（DOM 生成 + `textContent` のみ）
- バランス数値や制限値は `src/core/types.ts` / `src/core/solver.ts` の定数にまとめる
- 見た目・レイアウトを変えたら Playwright で 390×844 と 1280×800 のスクリーンショットを撮って確認する
