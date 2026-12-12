# スマホ実機の確認
- Branch: main
- HEAD: 2ce4270d338309dd7b6dbac3212edc2fa58bcb00
- Status: in-progress
- Updated: 2026-12-12
- [README](../../README.md) に沿って同じ信頼できるLAN上の端末からHTTPSで開く。証明書・秘密鍵はGit管理外。
- iOS / iPadOS Safari と Android Chrome で権限拒否・再起動、アプリ音切替とOS音、カメラ切替、縦横回転、四隅と映像の一致を確認。OSが強制する音の消音は保証不可。
- 白い机、低照度、傾いた紙で検知と手動調整、ピンチ、ドラッグ、10〜20枚の高解像度撮影、メモリ、ZIP・PDF保存と共有を検証。検出は明暗差と輪郭に依存。
- [Chromeテスト](../../tests/workspace.spec.ts) は疑似映像・タッチ模擬で成功。実機と端末間接続は未確認。
