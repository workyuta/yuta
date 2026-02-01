# アイコンファイル

このディレクトリには以下のサイズのアイコンが必要です：

- `icon16.png` - 16x16 ピクセル
- `icon48.png` - 48x48 ピクセル
- `icon128.png` - 128x128 ピクセル

## アイコン作成方法

1. 任意の画像編集ソフト（Figma、Photoshop、GIMPなど）でアイコンを作成
2. 緑色（#00B900）をベースカラーとして使用することを推奨
3. 上記の3サイズでエクスポート
4. このディレクトリに保存

## 簡易アイコンの生成（オプション）

以下のSVGをベースに使用できます：

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="20" fill="#00B900"/>
  <text x="64" y="85" font-size="60" fill="white" text-anchor="middle" font-family="Arial, sans-serif" font-weight="bold">L</text>
</svg>
```

オンラインツール（例：https://cloudconvert.com/svg-to-png）でPNGに変換できます。
