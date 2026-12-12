# プロジェクト点検
- Updated: 2026-12-12
- 対象: 全4タブ、共通ファイル操作、Worker、PWA、同期スクリプト、名称・デプロイ設定と既存テスト。
- 修正: vips初回WASM取得失敗時のPromiseを破棄し、同じページの再試行で復帰。PDF画像化を長辺4096px・1000万画素に制限し、例外時もCanvasとPDFリソースを解放。旧単ページAPIも同じ処理へ統合。
- 依存: Next.js / eslint-config-next 16.3.8 → 16.4.5。npm auditで指摘されたNext.jsのcritical等、開発用cross-spawn・minimatch等も互換更新。全依存の監査0件。侵入可否を検証したものではない。
- 更新互換性: Turbopack 16.4.5でFFmpegの動的Worker URLを解決できず、ESM APIも既存Worker同様publicへ差分同期してネイティブimport。WAV→FLACの出力ヘッダーを確認。生成するPWAキャッシュにも追加。
- 検証: 本番build・型チェック成功。lintエラー0、ローカル画像のimg警告8。単体2件、Chrome統合40件と追加の音声変換1件成功。
- 残る確認: 全入力/出力形式の組み合わせ網羅、Safari実機の撮影音・カメラ・スクロール・メモリ制約・PWA。[スマホ実機の確認](../tasks/mobile-check.md)を参照。
- 公開: この点検の修正はローカルのみ。push・本番デプロイは未実施。

