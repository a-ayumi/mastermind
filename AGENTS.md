# MASTERMIND — AI へのルール

> 王道マスターマインド（Hit & Blow）の中核ロジックを DOM から切り離して組み上げ、1994年 PC-98 / セガサターン風の高精細 480×360 ドット絵「荒廃カイロ・バー賭卓」、色域独立 JOJO カラーシフト（`A` + `J1〜J6`）、激しい全 11 表情のオリジナルディーラー（ヴァレンティ：血走り・鼻水錯乱・真白魂抜け・白髪完全敗北）、卓上と操作盤で共通の刻印エナメルメダル、トラップカード、当てる側/当てられる側の両ロールを実装したゲーム。

## コマンド
- `npm run dev` — 開発サーバー
- `npm run test` — Vitest 単体テスト＆ソルバー自動対戦テスト
- `npm run typecheck` — 型チェックのみ
- `npm run build` — 型チェック + 本番ビルド（作業の区切りごとに必ず通す）

## 構成
- `index.html` — ズーム禁止 viewport・PC 2カラム / スマホ縦 1カラム構成・480×360 ドット絵舞台・配色切替バー・操作盤・表情/配色ギャラリー/設定/戦績モーダル
- `src/style.css` — `--ui-*` 動的パレット連動レトロ二重枠テーマ・`image-rendering: pixelated`・刻印メダルトレイボタン・`touch-action: manipulation`・モバイル縦画面（390×844）＆ PC（1280×800）対応
- `public/assets/stage/` — `bg_ruined.png`（480×360 荒廃カイロ・バー背景）、`table_clean.png`（480×360 立体丸テーブル）、`valenti_*.png`（全 11 表情ドット絵：`calm` / `smug` / `glare` / `nervous` / `panic` / `sweat_freeze` / `unhinged` / `meltdown` / `breakdown` / `soul_drain` / `utter_defeat`）
- `src/ui/palette.ts` — 10 色エナメルメダル配色定義（金縁 `rim`/`rimMid`/`rimShadow`・明暗・紋章）
- `src/ui/medallions.ts` — 卓上 3D メダル描画（`drawTableMedallion`）と操作盤/履歴用 32×32 ドット絵メダル生成（`getCoinSpriteUrl`）の共通モジュール
- `src/ui/jojoPalettes.ts` — `A`（白昼基準）＋強ジョジョ極彩 `J1〜J6` の HSV 色域独立スワップ定義＆UI CSS 変数反映
- `src/ui/dealer.ts` — 全 11 表情の盤面連動・台詞・自動パレットシフト・勝利時 3 段階崩壊カットイン（`meltdown` → `soul_drain` → `utter_defeat`）
- `src/ui/stageCanvas.ts` — 480×360 3層 2.5D パララックス描画・HSV 色域キャッシュ（血走り目＆白化髪顔保護）・全色メダルバンク・現在手番メダル行・湯気/ランタン/飛び汗/魂抜けウィスプ/震え/集中線演出
- `src/ui/props.ts` — 絵文字を使わないレトロ SVG 紋章（罠4種・伏せトランプ扇・気迫グラス）
- `src/core/types.ts` — ルール定数・プリセット（4種+カスタム）・ロール/AI難易度/トラップ状態型・設定正規化
- `src/core/traps.ts` — トラップカード 4 種（タイムボム / ジャミング / スモーク / 色封印）・配置検証・CPU 自動配置・解決ロジック
- `src/core/rng.ts` — 決定論的シード PRNG（Mulberry32）
- `src/core/evaluator.ts` — Hit & Blow 判定・秘密コード生成・探索空間計算・封印色を含む入力検証・コードエンコード
- `src/core/solver.ts` — 罠情報対応の候補追跡・ミニマックス最適手・AI 解答アルゴリズム・1桁開示ヒント
- `src/core/storage.ts` — `localStorage` の戦績・設定保存（旧 v1 後方互換＆厳格バリデーション）
- `src/core/engine.ts` — UI 非依存のゲーム状態機械（`MastermindEngine`）
- `src/core/*.test.ts` — 判定・トラップ・ソルバー/AI・エンジン・保存の自動テスト
- `src/main.ts` — DOM 生成レンダラー・ギャラリー/設定/戦績モーダル・表示設定保存・`dblclick`/`gesturestart` 抑止・キーボード操作・`window.__mastermind`
- `tools/test/verify.py` — Playwright 自動検証（全 13 画像読込・色域シフト・表情遷移・ギャラリー・モバイル/PC 撮影）

## デバッグの入口
- `window.__mastermind`：`.engine` / `.state()` / `.stats()` / `.secret()` / `.traps()` / `.dealer()` / `.dealerPreloaded()` / `.setPalette(mode)` / `.getPalette()` / `.previewMood(mood|null)` / `.newGame(config?, seed?)` / `.setAssist(assist)` / `.setRole(role, seed?)` / `.setAiLevel(level)` / `.submit(guess)` / `.requestHint()` / `.requestReveal()` / `.startMakerMatch(seed?)` / `.stepAi()` / `.runAi()` / `.resetStats()`

## ルール
- `src/core/` は DOM やブラウザ API に直接依存しない（`StorageLike` 経由で注入・自動検出）
- 外部文字列やユーザー入力を `innerHTML` に入れない（DOM 生成 + `textContent` のみ）
- キャラクター・UI・小物はすべてオリジナルデザインとする
- 見た目・レイアウトを変えたら Playwright で 390×844 と 1280×800 のスクリーンショットを撮って確認する
