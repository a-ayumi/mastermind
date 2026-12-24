# MASTERMIND — AI へのルール

> 王道マスターマインド（Hit & Blow）の中核ロジックを DOM から切り離して組み上げ、1994年 PC-98 / セガサターン風の高精細 480×448 ドット絵で **3 名のオリジナルディーラーそれぞれに専用背景・演出・後ろのメンバー** を備え（ヴァレンティ：荒廃カイロ・バー＋強化ドット街歩き＋室内 NPC 3 人 / アウレリウス：VHS デッキ＋ブラウン管 TV 内のトゥーン・ワールド＋トゥーン怪獣 3 体 / カイン：無人のレトロ・カードショップ）、色域独立 JOJO カラーシフト（`A` + `J1〜J6`）、卓上完結型の予告トラップ演出＆キャラモーション、厚手刻印アンティークコイン、当てる側/当てられる側の両ロールを実装したゲーム。

## コマンド
- `npm run dev` — 開発サーバー
- `npm run test` — Vitest 単体テスト＆ソルバー自動対戦テスト
- `npm run typecheck` — 型チェックのみ
- `npm run build` — 型チェック + 本番ビルド（作業の区切りごとに必ず通す）

## 構成
- `index.html` — ズーム禁止 viewport・PWA アイコン/マニフェスト紐付け・タイトルバー廃止・右上「設定」ボタン集約（新規/降参/ディーラー選択/ロール/配色/CRT/戦績/表情/ルール）・舞台直下セリフ枠・履歴最下部・スマホ縦 1カラム構成（最大幅 480px）＋底部 320×50 広告枠
- `public/icons/` & `public/manifest.webmanifest` — 傷ありアンティークコインのオリジナルアプリアイコン（`icon-512` / `icon-192` / `apple-touch-icon` / `favicon-32`）＆ホーム画面追加用 PWA マニフェスト
- `src/style.css` — `--ui-*` 動的パレット連動レトロ二重枠テーマ・`image-rendering: pixelated`・刻印メダルトレイボタン（文字なしメダル単体）・3人ディーラー選択グリッド・集約設定モーダル・`touch-action: manipulation`・モバイル縦画面（390×844）＆ PC（1280×800）対応
- `public/assets/stage/` — `bg_ruined.png`（カイロ・バー）、`bg_aurelius_toon.png`（飛び出す絵本トゥーン・ワールド）、`overlay_vhs_tv.png`（VHS デッキ＆CRT テレビ枠）、`bg_kain_cardshop.png`（無人レトロ・カードショップ）、`table_448.png`（480×448 大理石テーブル）、カイロ室内 NPC 3 人＋表情差分、トゥーン怪獣 3 体（`npc_toon_{dragon,jester,cyclops}_{calm,smug,shock}.png`）、`valenti_*.png`（全 11 表情）、`aurelius_*.png`（v2・全 6 表情）、`kain_*.png`（v2・3 表情）
- `tools/gen_dealer_stages.py` — 背景変換（96色減色）＋Playwright Chromium Canvas で `overlay_vhs_tv.png` とトゥーン怪獣 9 枚を生成するアセット生成スクリプト
- `src/ui/palette.ts` — 10 色エナメルメダル配色定義（金縁 `rim`/`rimMid`/`rimShadow`・明暗・紋章）
- `src/ui/medallions.ts` — 卓上 3D 厚手アンティークコイン描画（`drawTableMedallion`：数字/顔/マーク/柄の4種）と履歴用 32×32 ドット絵メダル生成（`getCoinSpriteUrl`）の共通モジュール
- `src/ui/cairoLifePx.ts` — 強化版 16〜20×28〜32px 4 フレーム自動輪郭 CPS-2 街歩きスプライト（接地影付き：5種の旅人・白ハヤブサ・小鳥・まだらテリア犬・子ども・酔っ払い客）
- `src/ui/dealerStagesPx.ts` — アウレリウス用 CRT 透過クリップ・トゥーン星屑・VHS `PLAY ▶`/タイムコード/トラッキング乱れ・VCR 7セグ LED、カイン用カードショーケースのホロ光沢・埃の粒子・壁時計振り子・闇の脈動演出
- `src/ui/jojoPalettes.ts` — `A`（白昼基準）＋強ジョジョ極彩 `J1〜J6` の HSV 色域独立スワップ定義＆UI CSS 変数反映
- `src/ui/dealer.ts` — 3 人のオリジナルディーラー（`valenti` / `aurelius` / `kain`）のプロフィール・表情マッピング・個性別台詞（予告トラップ・罠発動・解読/出題・勝利カットイン）
- `src/ui/stageCanvas.ts` — 480×448 20fps 多層 2.5D パララックス描画・3 ディーラー別の背景/キャスト/演出切替・全レイヤー対応 HSV 色域スワップ・NPC 表情切替＆吹き出し＆直接タップ反応（トゥーン跳ね含む）・卓上直接タップ操作・キャラ動作・メダル着地バウンス＆ピン順次点灯・舞台完結型トラップ演出
- `src/ui/tablePropsPx.ts` — `table_448.png` と調和する 1px 整数ドット絵の卓上小物＆アニメ演出（真鍮削り出し残チップ山＋刻印プレート・部分予告刻印付きタロット罠カード＆反転火花・真鍮テーブル操作ボタン・チップ強奪飛行/目隠し闇霧/色縛り鉄鎖・舞台左上カットイン帯・NPC レトロ吹き出し `drawNpcSpeechBubble`・冷や汗＆驚き線 `drawNpcShockMarks`・グラス波紋・湯気・CPS-2 風闘気オーラ）
- `src/ui/props.ts` — 絵文字を使わないレトロ SVG 紋章（罠3種：チップ強奪/目隠し/色縛り・伏せトランプ扇・気迫グラス）
- `src/core/types.ts` — ルール定数・プリセット（4種+カスタム）・ロール/AI難易度/トラップ状態＆予告ヒント型・設定正規化
- `src/core/traps.ts` — カジノテーマ罠 3 種（チップ強奪 / 目隠し / 色縛り）・部分予告ヒント生成（`buildTrapHints`：桁番号 or メダル色）・配置検証・CPU 自動配置・解決ロジック
- `src/core/rng.ts` — 決定論的シード PRNG（Mulberry32）
- `src/core/evaluator.ts` — Hit & Blow 判定・秘密コード生成・探索空間計算・封印色を含む入力検証・コードエンコード
- `src/core/solver.ts` — 罠情報対応の候補追跡・ミニマックス最適手・AI 解答アルゴリズム
- `src/core/storage.ts` — `localStorage` の戦績・設定保存（旧 v1 後方互換＆厳格バリデーション）
- `src/core/engine.ts` — UI 非依存のゲーム状態機械（`MastermindEngine`）
- `src/core/*.test.ts` — 判定・トラップ＆予告ヒント・ソルバー/AI・エンジン・保存の自動テスト
- `src/main.ts` — DOM 生成レンダラー・集約設定（ディーラー切替含む）/ギャラリー/戦績モーダル・表示設定保存・`dblclick`/`gesturestart` 抑止・キーボード操作・`window.__mastermind`
- `tools/test/verify.py` — Playwright 自動検証（全 41 画像読込・PWA マニフェスト＆アイコン 200 確認・カイロ NPC & トゥーン怪獣タップ・舞台完結トラップ演出・3 ディーラー切替＆配色・モバイル/PC 撮影）

## デバッグの入口
- `window.__mastermind`：`.engine` / `.state()` / `.stats()` / `.secret()` / `.traps()` / `.dealer()` / `.dealerPreloaded()` / `.setDealer(id)` / `.getDealer()` / `.setPalette(mode)` / `.getPalette()` / `.previewMood(mood|null)` / `.newGame(config?, seed?)` / `.setAssist(assist)` / `.setRole(role, seed?)` / `.setAiLevel(level)` / `.submit(guess)` / `.requestHint()` / `.requestReveal()` / `.startMakerMatch(seed?)` / `.stepAi()` / `.runAi()` / `.resetStats()`

## ルール
- `src/core/` は DOM やブラウザ API に直接依存しない（`StorageLike` 経由で注入・自動検出）
- 外部文字列やユーザー入力を `innerHTML` に入れない（DOM 生成 + `textContent` のみ）
- キャラクター・UI・小物はすべてオリジナルデザインとする
- 見た目・レイアウトを変えたら Playwright で 390×844 と 1280×800 のスクリーンショットを撮って確認する
