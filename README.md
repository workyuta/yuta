# LINE Official Account Manager - User Read Status Tool

LINE Official Account Managerから、ユーザーの「既読/未読」ステータスを抽出し、Googleスプレッドシートに出力するツールです。

## 機能

- **動的スクレイピング**: 画面を自動スクロールしながら、数千人規模のユーザーデータを重複なく取得
- **既読判定**: HTML構造を解析し、既読/未読を自動判別
- **バッチ送信**: ブラウザのクラッシュを防ぐため、50人ごとにGASへデータをPOST送信
- **スプレッドシート連携**: 「名前」「既読ステータス」「取得日時」「タグ」を自動記録
- **検知回避**: ランダムな待機時間（1.0〜3.0秒）を挿入

## ツール構成

```
yuta/
├── gas/                    # Google Apps Script
│   └── Code.gs            # バックエンドコード
├── bookmarklet/           # ブックマークレット版
│   ├── extractor.js       # メインスクリプト
│   └── bookmarklet.txt    # 圧縮版（コピー用）
├── chrome-extension/      # Chrome拡張機能版
│   ├── manifest.json
│   ├── popup.html
│   ├── popup.js
│   ├── content.js
│   └── icons/
└── README.md
```

## セットアップ手順

### Step 1: Google Apps Scriptのセットアップ

1. [Google Apps Script](https://script.google.com/) にアクセス
2. 「新しいプロジェクト」を作成
3. `gas/Code.gs` の内容をコピーして貼り付け
4. （オプション）`CONFIG.SPREADSHEET_ID` に既存スプレッドシートのIDを設定
5. 「デプロイ」→「新しいデプロイ」をクリック
6. 種類:「ウェブアプリ」を選択
7. 設定:
   - 説明: 任意
   - 実行するユーザー: 自分
   - アクセスできるユーザー: 全員
8. 「デプロイ」をクリックし、ウェブアプリURLをコピー

### Step 2A: ブックマークレットの設定（簡易版）

1. `bookmarklet/extractor.js` を開く
2. `GAS_ENDPOINT_URL` を Step 1 で取得したURLに変更
3. `bookmarklet/bookmarklet.txt` の圧縮コードをブックマークのURLに設定
4. LINE Official Account Managerを開き、ブックマークをクリック

### Step 2B: Chrome拡張機能の設定（推奨）

1. `chrome-extension/icons/` にアイコン画像を配置
2. Chromeで `chrome://extensions/` を開く
3. 「デベロッパーモード」をON
4. 「パッケージ化されていない拡張機能を読み込む」をクリック
5. `chrome-extension` フォルダを選択
6. 拡張機能のポップアップでGAS URLを設定

## 使い方

### Chrome拡張機能版

1. LINE Official Account Manager（https://chat.line.biz/）を開く
2. チャット画面またはユーザー一覧画面に移動
3. （必要に応じて）タグでフィルタリング
4. 拡張機能アイコンをクリック
5. 「抽出開始」ボタンをクリック
6. 完了まで待機（進捗はリアルタイム表示）
7. Googleスプレッドシートで結果を確認

### ブックマークレット版

1. LINE Official Account Managerを開く
2. 対象の画面に移動
3. ブックマークをクリック
4. UIパネルの「抽出開始」をクリック
5. 完了まで待機

## 出力形式

スプレッドシートには以下の列で出力されます：

| 列 | 内容 |
|----|------|
| A | 名前 |
| B | 既読ステータス（既読/未読/不明） |
| C | 取得日時 |
| D | タグ（カンマ区切り） |
| E | ユーザーID |

## GAS API エンドポイント

### ステータス確認
```
GET https://[YOUR_GAS_URL]?action=status
```

### 統計情報取得
```
GET https://[YOUR_GAS_URL]?action=stats
```

### データクリア
```
GET https://[YOUR_GAS_URL]?action=clear
```

## 設定オプション

### ブックマークレット / Chrome拡張機能共通

| 設定 | 初期値 | 説明 |
|------|--------|------|
| BATCH_SIZE | 50 | 何人ごとにGASへ送信するか |
| SCROLL_DELAY_MIN | 1000ms | スクロール間隔の最小値 |
| SCROLL_DELAY_MAX | 3000ms | スクロール間隔の最大値 |
| MAX_STALL_COUNT | 5 | 新規ユーザーが見つからない場合の終了判定回数 |

## 注意事項

- **利用規約**: LINE Official Account Managerの利用規約を確認し、自己責任でご使用ください
- **レート制限**: 短時間での大量アクセスは避けてください
- **セッション**: ブラウザのログインセッションを利用するため、ログイン状態を維持してください
- **DOM構造**: LINEのUI更新によりセレクタが変更される可能性があります

## トラブルシューティング

### ユーザーリストが見つからない

- ページが完全に読み込まれるまで待つ
- チャット画面またはユーザー一覧画面にいることを確認
- ブラウザのコンソール（F12）でエラーを確認

### GASへの送信が失敗する

- GAS URLが正しく設定されているか確認
- GASが正しくデプロイされているか確認
- 「アクセスできるユーザー」が「全員」になっているか確認

### 既読/未読が「不明」になる

- LINE側のUI変更により判定ロジックの調整が必要な場合があります
- `extractReadStatus` 関数内のセレクタを更新してください

## ライセンス

MIT License

## 更新履歴

- v1.0.0 - 初回リリース
