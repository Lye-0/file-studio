# スマホ実機の確認
- Branch: main
- HEAD: d91782c52df8928cb66bff1b6b0bfc4adbecdf5a
- Status: in-progress
- Updated: 2026-12-12
- [README](../../README.md) に沿って同じ信頼できるLAN上の端末からHTTPSで開く。証明書・秘密鍵はGit管理外。
- iOS / iPadOS Safari と Android Chrome で権限拒否・再起動、アプリ音切替とOS音、カメラ切替、縦横回転、四隅と映像の一致を確認。OSが強制する音の消音は保証不可。
- 白い机、低照度、傾いた紙で検知と手動調整、ピンチ、ドラッグ、10〜20枚の高解像度撮影、メモリ、ZIP・PDF保存と共有を検証。検出は明暗差と輪郭に依存。
- [Chromeテスト](../../tests/workspace.spec.ts) は疑似映像・タッチ模擬で成功。改修前の検出と切り取りはユーザーが動作を確認。前版はChromeで再生が完了してもiPhoneでは無音。現在はWAVを先読みし、対応端末で再生用セッションを指定、再生終了を待って確認画面に進む。iPhoneで試聴・撮影時の音量、起動時のちらつき、全画面と「写る範囲を広げる」の切替、ドラッグ追従を再確認する。
