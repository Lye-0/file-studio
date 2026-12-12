# Project progress

ファイル工房。ブラウザ内で処理する Next.js アプリ。[README](../README.md) に操作・起動手順。main の実装基準は `d91782c`。実機検証が残る。

## Features
- 共通ファイル | implemented | HomeShell・fileDrag で複数選択、行が追従する並べ替え、タブ間ドラッグ。選択時の「…」から開く、改名、保存、ZIP、共有。PDF先頭ページ・非ネイティブ画像のプレビュー、テーマ切替。Feedback で確認・名前変更・ページ選択、上部通知を共通化。ページ再読込で消える。
- 変換 | implemented | 前後プレビュー・進捗矢印、複数画像・音声、ICO/PDF出力、サムネイルで選んだPDFページのPNG/JPG化、失敗分の再試行。HEIC/HEIFは入力のみ。ConvertPanel・convert.worker。
- 画像編集 | implemented | EditPanel で同形式保存、%・px指定、縦横比固定、回転・反転、品質、プレビュー。複数入力は1件ずつ編集。
- PDF編集 | implemented | 画像・PDFの一括結合、プレビュー追従のページ移動（pdfDrag）、回転、削除、分割、個別・一括・ZIP保存。元の回転角を保持。PdfEditPanel・src/lib/workspace.ts。
- スキャン | implemented | カメラ・写真、明暗差による四隅検出、手動調整、射影補正、色調補正、連続撮影、PDF・画像・ZIP出力。Scanner・Camera・src/lib/scanner/geometry.ts。原画像はスキャン内に保持。保存・ドラッグ時は補正結果を出力。全画面・「写る範囲を広げる」、撮影音、ライト等はカメラ設定から。
- 開発 | implemented | npm run dev は127.0.0.1、dev:lan は0.0.0.0。証明書ありでHTTPS。.lan は各PCで用意。FFmpeg、vips、PDF.jsを起動・ビルド前に同期。

## Verification
- Node 24.22.1。build・型チェック成功、lint はエラー0・画像警告7。単体2件、Chrome統合15件成功。疑似映像で10回撮影、タッチ模擬・幅375/390/393px、PCから両待受とHTTPS応答を確認。全形式の網羅試験は未実施。

## Active handoffs
- [スマホ実機の確認](tasks/mobile-check.md) | main | 初版の検知・切り取りはユーザー確認あり。改修後の実機は未検証
