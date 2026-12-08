# MASTERMIND — AI へのルール

> 王道マスターマインド（Hit & Blow）の中核ロジックを DOM から切り離して組み上げ、トラップカード・当てる側/当てられる側の両ロール・あとからのビジュアル差し替えに対応したプロトタイプ。

## コマンド
- `npm run dev` — 開発サーバー
- `npm run test` — Vitest 単体テスト＆ソルバー自動対戦テスト
- `npm run typecheck` — 型チェックのみ
- `npm run build` — 型チェック + 本番ビルド（作業の区切りごとに必ず通す）

## 構成
- `index.html` — ズーム禁止 viewport・モード切替・盤面・アシストバー・出題セットアップ・入力ドック・設定/戦績モーダル
- `src/style.css` — スマホ縦画面（390×844）と PC（1280×800）対応、`touch-action: manipulation` によるダブルタップズーム抑止付き実用 UI
- `src/core/types.ts` — ルール定数・プリセット（4種+カスタム）・ロール/AI難易度/トラップ状態型・設定正規化
- `src/core/traps.ts` — トラップカード 4 種（タイムボム / ジャミング / スモーク / 色封印）・配置検証・CPU 自動配置・踏んだ時の解決ロジック
- `src/core/rng.ts` — 決定論的シード PRNG（Mulberry32）
- `src/core/evaluator.ts` — Hit & Blow 判定・秘密コード生成・探索空間計算・封印色を含む入力検証・コードエンコード
- `src/core/solver.ts` — 罠情報（遮断/曖昧/除外セル/色封印）対応の候補追跡とミニマックス最適手・AI 解答アルゴリズム・1桁開示ヒント
- `src/core/storage.ts` — `localStorage` の戦績（解読/防衛別）・設定保存（旧 v1 後方互換＆厳格バリデーション付き）
- `src/core/engine.ts` — UI 非依存のゲーム状態機械（`MastermindEngine`：当てる側＋当てられる側）＋ルール拡張フック
- `src/core/*.test.ts` — 判定・トラップ・ソルバー/AI・エンジン・保存の自動テスト
- `src/ui/palette.ts` — 視認性重視の 10 色パレット定義（コアから分離）
- `src/main.ts` — DOM 生成レンダラー・`dblclick`/`gesturestart` 抑止・キーボード/クリック操作・デバッグ入口 `window.__mastermind`
- `tools/test/verify.py` — Playwright 自動検証＆スマホ/PC スクリーンショット撮影

## デバッグの入口
- `window.__mastermind`：`.engine` / `.state()` / `.stats()` / `.secret()` / `.traps()` / `.newGame(config?, seed?)` / `.setAssist(assist)` / `.setRole(role, seed?)` / `.setAiLevel(level)` / `.submit(guess)` / `.requestHint()` / `.requestReveal()` / `.startMakerMatch(seed?)` / `.stepAi()` / `.runAi()` / `.resetStats()`

## ルール
- `src/core/` は DOM やブラウザ API に直接依存しない（`StorageLike` 経由で注入・自動検出）
- 外部文字列やユーザー入力を `innerHTML` に入れない（DOM 生成 + `textContent` のみ）
- バランス数値や制限値は `src/core/types.ts` / `src/core/solver.ts` / `src/core/traps.ts` の定数にまとめる
- 見た目・レイアウトを変えたら Playwright で 390×844 と 1280×800 のスクリーンショットを撮って確認する
