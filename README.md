# file-format-converter
ほとんどローカル完結！

<br>
<br>

# 主な機能

このアプリには、次の3つの機能があります。

- 変換
- 画像編集
- PDF編集

<br>
<br>


# 1. 変換

画像・音声・PDFを別の形式へ変換できます。


## 対応形式

| 種類 | 入力形式 | 出力形式 |
|---|---|---|
| **画像** | PNG / JPG / JPEG / WebP / AVIF / GIF / BMP / TIFF / TIF / HEIC / HEIF / SVG | PNG / JPG / WebP / AVIF / GIF / BMP / TIFF / ICO / PDF |
| **音声** | MP3 / WAV / FLAC / OGG / AAC / M4A | MP3 / WAV / FLAC / OGG / AAC / M4A |
| **PDF** | PDF | PNG / JPG |

> 入力形式によって、選択できる出力形式は異なります。
>
> HEIC / HEIF は入力に対応していますが、HEIC / HEIF への出力には現在対応していません。

## 画像変換の対応関係

| 入力 | 主な出力 |
|---|---|
| PNG | JPG / WebP / AVIF / GIF / BMP / TIFF / ICO / PDF |
| JPG / JPEG | PNG / WebP / AVIF / GIF / BMP / TIFF / ICO / PDF |
| WebP | PNG / JPG / AVIF / GIF / BMP / TIFF / ICO / PDF |
| AVIF | PNG / JPG / WebP / GIF / BMP / TIFF / ICO / PDF |
| GIF | PNG / JPG / WebP / AVIF / BMP / TIFF / ICO / PDF |
| BMP | PNG / JPG / WebP / AVIF / GIF / TIFF / ICO / PDF |
| TIFF / TIF | PNG / JPG / WebP / AVIF / GIF / BMP / ICO / PDF |
| HEIC / HEIF | PNG / JPG / WebP / AVIF |
| SVG | PNG / JPG / WebP / AVIF / PDF |

## 音声変換の対応関係

| 入力 | 出力 |
|---|---|
| MP3 | WAV / FLAC / OGG / AAC / M4A |
| WAV | MP3 / FLAC / OGG / AAC / M4A |
| FLAC | MP3 / WAV / OGG / AAC / M4A |
| OGG | MP3 / WAV / FLAC / AAC / M4A |
| AAC | MP3 / WAV / FLAC / OGG / M4A |
| M4A | MP3 / WAV / FLAC / OGG / AAC |

## PDF変換

| 入力 | 出力 | 備考 |
|---|---|---|
| PDF | PNG | 現在は1ページ目のみ |
| PDF | JPG | 現在は1ページ目のみ |

複数ページPDFの並べ替え・回転・分割・結合などは、「PDF編集」を使用してください。

## 特殊な出力

| 出力形式 | 内容 |
|---|---|
| ICO | 画像からICOを生成。必要に応じて最大256pxに調整 |
| PDF | 画像からPDFを生成 |

<br>
<br>
<br>


# 2. 画像編集

画像をプレビューしながら編集できます。

## 編集できる項目

| 項目        | 内容                                         |
| --------- | ------------------------------------------ |
| **出力形式**  | PNG / JPG / WebP / AVIF / GIF / BMP / TIFF |
| **画像サイズ** | %指定 / px指定                                 |
| **回転**    | 0° / 90° / 180° / 270°                     |
| **反転**    | 左右反転 / 上下反転                                |
| **品質**    | JPG / WebP / AVIFで1〜100%                   |

画像編集では、

`JPG → JPG`
`PNG → PNG`
`WebP → WebP`

のように、**形式を変えずに編集だけ行うこともできます。**

## 画像サイズ

画像サイズは2種類の方法で指定できます。

| 方法       | 内容             |
| -------- | -------------- |
| **%指定**  | 元画像に対して10〜200% |
| **px指定** | 幅・高さをピクセル単位で指定 |

px指定では、縦横比の固定にも対応しています。


<br>
<br>
<br>

# 3. PDF編集

PDFのページ構成を編集するための簡易PDFエディタです。



| 機能          | 内容                     |
| ----------- | ---------------------- |
| **並べ替え**    | サムネイルをドラッグしてページ順を変更    |
| **回転**      | 選択ページを左・右へ90°回転        |
| **削除**      | 選択ページを削除               |
| **分割**      | 選択ページを含め、それ以降を別PDFに分割  |
| **結合**      | 別のPDFを現在のPDFへ追加        |
| **PDF間移動**  | ページを別のPDFブロックへドラッグして移動 |
| **個別保存**    | 各PDFを個別にダウンロード         |
| **ZIP一括保存** | 編集後PDFをZIPにまとめて保存      |
| **PDF一括保存** | ZIPにせず各PDFをまとめて保存      |

## ライセンス

本リポジトリで作成したソースコードは **MIT License** で公開しています。全文は [LICENSE](LICENSE) を参照してください。

依存ライブラリ・同梱する第三者コード・外部ツールには、それぞれのライセンスが適用されます。

`public/ffmpeg/`、`public/vips/`、`public/pdfjs/` 内の第三者コード・WASMは、プロジェクト独自のMITライセンスの対象外です。各配布元のライセンスと著作権表示に従ってください。

## スマートフォンから開発画面を確認する

Node.js 24.22.1 で `npm ci` 後、用途に応じて以下のどちらかを起動します。

- `npm run dev` は 127.0.0.1 のみで待ち受けます。
- `npm run dev:lan` は 0.0.0.0 で待ち受けます。同じLANのスマホでは、ターミナルに表示されたPCのWi-Fiまたは有線LANのURLを開きます。証明書があれば HTTPS、なければ HTTP で起動します。

スマホでカメラを試す場合は初回のみ以下のように証明書を作成します。IPはPCの実際のLANアドレスに置き換えてください。

```sh
npm run cert:lan -- 192.168.1.20
npm run dev:lan
```

- OpenSSL（Windowsは Git for Windows 同梱版も可）が必要です。既存の証明書は環境変数 `LAN_KEY` と `LAN_CERT` で指定できます。その場合は生成不要です。
- 開発用の端末に **.lan/ca.crt だけ** を安全に転送し、生成時の SHA-256 指紋を照合して信頼します。iOS/iPadOS はプロファイルのインストール後に「設定 → 一般 → 情報 → 証明書信頼設定」で有効化します。Android はセキュリティの証明書インストール画面で CA 証明書を選びます。機種や管理設定によって利用できない場合があります。テスト終了後に信頼設定と証明書を削除してください。秘密鍵を共有しないでください。
- スマホで `https://192.168.1.20:3000` を開き、カメラを許可します。証明書エラーがないことを確認してください。IP変更時や29日後には古い信頼設定を削除し、.lan をプロジェクト外へ退避して再発行します。
- 表示確認だけなら `npm run dev:lan:http` で HTTP を利用できます。カメラや SharedArrayBuffer が必要な機能は HTTPS で検証してください。
- LAN共有時はVPNなども含む全IPv4インターフェースに公開されます。到達できる他の端末も開発画面や開発用情報にアクセスできるため、公共ネットワークやポート転送は避け、確認後は Ctrl+C で停止してください。接続できない場合は Wi-Fi の端末間通信制限と PC のプライベートネットワークのファイアウォールを確認してください。
