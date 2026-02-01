# Google Apps Script セットアップガイド

## 1. 新規プロジェクトの作成

1. [Google Apps Script](https://script.google.com/) にアクセス
2. 「新しいプロジェクト」をクリック
3. プロジェクト名を「LINE User Read Status Tool」などに変更

## 2. コードの設置

1. `Code.gs` の内容をすべてコピー
2. Apps Scriptエディタに貼り付け（既存の内容は置き換え）
3. 保存（Ctrl/Cmd + S）

## 3. スプレッドシートの設定（オプション）

### 既存のスプレッドシートを使用する場合

1. 使用したいGoogleスプレッドシートを開く
2. URLから`SPREADSHEET_ID`を取得
   ```
   https://docs.google.com/spreadsheets/d/[SPREADSHEET_ID]/edit
   ```
3. `Code.gs` の `CONFIG.SPREADSHEET_ID` にIDを設定

### 新規スプレッドシートを自動作成する場合

- `CONFIG.SPREADSHEET_ID` を空のままにすると、バインドされたスプレッドシートが使用されます
- または、GASの「拡張機能」→「Apps Script」からスプレッドシートにバインドされたスクリプトとして作成

## 4. ウェブアプリとしてデプロイ

1. 「デプロイ」ボタン → 「新しいデプロイ」をクリック
2. 歯車アイコン → 「ウェブアプリ」を選択
3. 設定を入力:
   - **説明**: 任意（例: v1.0）
   - **実行するユーザー**: 自分
   - **アクセスできるユーザー**: 全員（認証なし）

4. 「デプロイ」をクリック
5. 表示されたウェブアプリURLをコピー

   ```
   https://script.google.com/macros/s/AKfycb.../exec
   ```

## 5. 動作確認

ブラウザで以下のURLにアクセスして確認:

```
https://[YOUR_GAS_URL]?action=status
```

成功時のレスポンス:
```json
{
  "success": true,
  "message": "LINE User Read Status Tool is running",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

## 6. シートの初期化

Apps Scriptエディタで `initializeSheet` 関数を実行:

1. 関数セレクタで `initializeSheet` を選択
2. 「実行」ボタンをクリック
3. 初回実行時は権限の承認が必要

## API リファレンス

### POST /exec - ユーザーデータ登録

**リクエスト:**
```json
{
  "users": [
    {
      "name": "ユーザー名",
      "readStatus": "既読",
      "tags": ["タグA", "タグB"],
      "userId": "user123"
    }
  ],
  "batchId": "batch-001",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

**レスポンス:**
```json
{
  "success": true,
  "batchId": "batch-001",
  "processed": 50,
  "duplicates": 3,
  "totalRows": 1050
}
```

### GET /exec?action=status - ステータス確認

### GET /exec?action=stats - 統計情報

**レスポンス:**
```json
{
  "success": true,
  "stats": {
    "totalUsers": 1000,
    "readCount": 750,
    "unreadCount": 200,
    "unknownCount": 50,
    "readRate": "75.00%"
  }
}
```

### GET /exec?action=clear - データクリア

## トラブルシューティング

### 「権限がありません」エラー

- 「アクセスできるユーザー」が「全員」になっているか確認
- 再デプロイを試す

### スプレッドシートが見つからない

- `SPREADSHEET_ID` が正しいか確認
- スプレッドシートへのアクセス権限があるか確認

### レスポンスが返らない

- ウェブアプリURLが正しいか確認（/exec で終わる）
- デプロイが完了しているか確認

## 再デプロイ時の注意

コードを変更した場合は再デプロイが必要:

1. 「デプロイ」→「デプロイを管理」
2. 鉛筆アイコンをクリック
3. バージョン: 「新しいバージョン」を選択
4. 「デプロイ」をクリック

**注意**: URLは変わりませんが、新しいバージョンが反映されます。
