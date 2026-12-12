# Project progress

ファイル工房。ブラウザ内で処理する Next.js アプリ。[README](../README.md) に操作・起動手順。main の実装基準は `2ce4270`。実機検証が残る。

## Features
- 共通ファイル | implemented | HomeShell・Transfer で複数選択、並べ替え、タブ・一覧間のドラッグ、開く、改名、保存、ZIP、対応端末の共有。ページ再読込で消える。
- 変換 | implemented | 複数画像・音声、ICO/PDF出力、PDF全ページ・指定ページのPNG/JPG化、失敗分の再試行。HEIC/HEIFは入力のみ。ConvertPanel・convert.worker。
- 画像編集 | implemented | EditPanel で同形式保存、%・px指定、縦横比固定、回転・反転、品質、プレビュー。複数入力は1件ずつ編集。
- PDF編集 | implemented | 画像・PDFの一括結合、ページ移動、回転、削除、分割、個別・一括・ZIP保存。元の回転角を保持。PdfEditPanel・src/lib/workspace.ts。
- スキャン | implemented | カメラ・写真、明暗差による四隅検出、手動調整、射影補正、色調補正、連続撮影、PDF・画像・ZIP出力。Scanner・Camera・src/lib/scanner/geometry.ts。アプリ音のみ切替可能。
- 開発 | implemented | npm run dev は127.0.0.1、dev:lan は0.0.0.0。証明書ありでHTTPS。.lan は各PCで用意。FFmpeg、vips、PDF.jsを起動・ビルド前に同期。

## Verification
- Node 24.22.1。build・型チェック成功、lint はエラー0・画像警告6。単体2件、Chrome統合9件成功。疑似映像で10回撮影、タッチ模擬・幅375/390px、PCから両待受とHTTPS応答を確認。全形式の網羅試験は未実施。

## Active handoffs
- [スマホ実機の確認](tasks/mobile-check.md) | main | 実機未検証
