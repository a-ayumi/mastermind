# CODE GAMBIT — iOS App Store / TestFlight リリース手順書

Capacitor により `ios/` Xcode プロジェクト、`@capacitor/haptics`（触覚フィードバック）、`@capacitor-community/admob`（AdMob バナー＋ATT 許可ダイアログ）が組み込み済みです。

## 1. Mac での初回ビルド & 実機 / シミュレータ起動

```bash
git clone https://github.com/a-ayumi/mastermind.git
cd mastermind
npm ci
npm run ios:sync
npm run ios:open
```

Xcode が開いたら：
1. 左ナビゲーターの **App** ターゲット → **Signing & Capabilities** を開く
2. **Team** に自分の Apple Developer Program アカウントを選択
3. **Bundle Identifier** が `com.codegambit.app`（または取得した固有 ID）であることを確認
4. 実機 iPhone または iOS Simulator を選んで **▶ Run** で起動確認

## 2. 本番リリース前の差し替えチェックリスト

### A. AdMob 本番 ID への切り替え（TestFlight 確認中はテスト ID のままで OK）
- `ios/App/App/Info.plist`
  - `GADApplicationIdentifier`: 現在は Google 公式テスト ID（`ca-app-pub-3940256099942544~1458002511`）→ AdMob コンソールで発行した本番 iOS アプリ ID に差し替え
- `src/native/iosBridge.ts`
  - `IOS_BANNER_AD_UNIT_ID`: 本番 iOS バナー広告ユニット ID に差し替え
  - `ADMOB_TESTING_MODE = false` に変更して `npm run ios:sync`

### B. App Store Connect 課金アイテム（StoreKit / IAP）
`src/core/progression.ts` の `SHOP_PRODUCTS` に定義済みの 4 商品 ID を App Store Connect で登録：
- `com.codegambit.app.adfree`（非消費型：広告完全非表示パック ¥480）
- `com.codegambit.app.propass`（非消費型：グランドマスター・パス ¥980）
- `com.codegambit.app.chips300`（消費型：秘術チップ 300枚 ¥160）
- `com.codegambit.app.chips1200`（消費型：秘術チップ 1,200枚 ¥480）

※ 審査時は **「購入を復元（Restore Purchases）」** ボタン（ショップ画面に配置済み）が必須です。本番リリース前に RevenueCat (`@revenuecat/purchases-capacitor`) または StoreKit 2 プラグインを `purchaseShopProduct` / `btnShopRestore` に接続してください。

### C. 設定済みアセット＆App Store 必須ファイル（作業不要）
- **アプリアイコン**: `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`（1024×1024 RGB・透過なし）にオリジナルコインアイコンを設定済み
- **スプラッシュ画面**: `ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732*.png` にダーク＋金枠コインエンブレムを設定済み
- **Privacy Manifest**: `ios/App/App/PrivacyInfo.xcprivacy`（UserDefaults / ATT / AdMob 申告）を配置済み（※Xcode のターゲット「Copy Bundle Resources」に含まれているか念のため確認してください）
- **App Store Connect 登録用 URL（GitHub Pages 配信済み）**:
  - プライバシーポリシー URL: `https://a-ayumi.github.io/mastermind/privacy.html`
  - サポート URL: `https://a-ayumi.github.io/mastermind/support.html`

## 3. TestFlight へのアップロード手順

1. Xcode 上部のデバイス選択を **Any iOS Device (arm64)** に変更
2. メニューから **Product → Archive** を実行
3. Organizer ウィンドウが開いたら **Distribute App → App Store Connect → Upload**
4. 数分後、App Store Connect の **TestFlight** タブにビルドが表示される
5. 輸出コンプライアンス質問に回答（標準 HTTPS のみの場合は免除）し、自分の Apple ID を内部テスターに追加して iPhone の TestFlight アプリで実機検証！
