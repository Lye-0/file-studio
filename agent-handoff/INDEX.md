# Project progress

File Studio（ファイル工房）。ブラウザ内で処理する Next.js アプリ。[README](../README.md) に操作・起動手順。改名の実装基準は `ebb4c44`。実機検証が残る。

## Features
- 入出力 | implemented | 共通待機画面 Intake、青系の両テーマ、MorphX、キーボード対応の共通プルダウンChoice、固定寸法の OutputActions。保存領域への追加は一覧の追加操作・一覧へのドロップ・出力のフォルダー＋操作のみ（同名同内容は重複防止）。他タブへ渡すだけでは追加しない。
- 共通ファイル | implemented | HomeShell・fileDrag で複数選択、傾けたサムネイルが集まる一括並べ替え、transfer.cssのドロップ先表示、内部画像の再取り込み防止、タブ間ドラッグ。dragScrollでページと一覧を自動スクロール。useWorkspaceScrollで作業領域が縮んだときにページ下端を超えた位置だけ補正。選択時の「…」から開く、改名、保存、ZIP、共有。FilePreviewで画像・音声・PDF各ページを確認。PdfFilmstripで横スクロールしてページ選択。サムネイルで選択、ファイル名でプレビュー、テーマ切替。Feedback で確認・名前変更・ページ選択、上部通知を共通化。ページ再読込で消える。
- 変換 | implemented | 前後プレビュー・進捗矢印・複数結果の選択出力、複数画像・音声、ICO/PDF出力、サムネイルで選んだPDFページのPNG/JPG化、失敗分の再試行。HEIC/HEIFは入力のみ。ConvertPanel・convert.worker。
- 画像編集 | implemented | EditPanel で同形式保存、%・px指定、縦横比固定、回転・反転、品質、プレビュー。複数入力は1件ずつ編集。
- PDF編集 | implemented | 画像・PDFの一括結合、プレビュー追従のページ移動（pdfDrag）、回転、削除、分割、個別・一括・ZIP保存。元の回転角を保持。PdfEditPanel・src/lib/workspace.ts。
- スキャン | implemented | カメラ・写真、明暗差による四隅検出、手動調整、射影補正、色調補正、連続撮影、PDF・画像・ZIP出力。Scanner・Camera・src/lib/scanner/geometry.ts。原画像はスキャン内に保持。全画面Canvas。画角切替は削除。撮影音は Web Audio と WAV の自動切替。ScanReviewで補正と保存設定の変更をプレビュー。JPEG圧縮はCanvas、回転は射影処理内。表示失敗時は補正PNGに切り替える。カメラ表示中は文書を固定し、VisualViewportで初期寸法と操作ボタンを可視画面内に収める。閉じると元のスクロール位置へ戻す。
- 開発 | implemented | npm run dev は127.0.0.1、dev:lan は0.0.0.0。証明書ありでHTTPS。.lan は各PCで用意。Next.js 16.4.5。FFmpegのAPIとWorker、vips、PDF.jsを起動・ビルド前に差分同期。配布JSはLF固定。
- PWA | implemented | manifest.ts、Offline.tsx、scripts/build-offline.mjs。npm run buildでpublic/sw.jsを生成。Chromeのインストール判定と通信遮断時のスキャン・変換を確認。

## Verification
- Node 24.22.1。build・型チェック成功、lint はエラー0・画像警告8。単体2件、Chrome統合44件成功。依存監査0件。PDF画像化に長辺4096px・1000万画素の上限と例外時解放、vips取得失敗の再試行に対応。疑似映像で10回撮影、タッチ模擬・幅320/375/390/393px、PCから両待受とHTTPS応答を確認。全形式の網羅試験は未実施。

- 名称 | implemented | GitHub Lye-0/file-studio、Vercel file-studioへ同じIDで改名。package名file-studio。公開URLはfile-studio-lye.vercel.app。新旧URLのHTTP 200を確認。旧URLは互換用に維持。ローカル作業ディレクトリ名もfile-studioへ変更済み。改名コミットはorigin/mainに含まれる。自動デプロイの反映状態は別途確認。

点検結果は[プロジェクト点検](features/project-review.md)。

ファイル選択の方針は確定。元のデザイン・全域クリック・DDを維持し、iPhone / Safari標準メニューの黒いぼかしはユーザー了承の許容仕様（2026-12-12）。実験用の拡大・縮尺・専用入力・Files直行案は不採用で撤去済み。詳細は[スマホ実機の確認](tasks/mobile-check.md)。

## Active handoffs
- [スマホ実機の確認](tasks/mobile-check.md) | main | 初版の検知・切り取りはユーザー確認あり。改修後の実機は未検証
