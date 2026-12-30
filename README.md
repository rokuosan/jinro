# 月影人狼 (Tsukikage Jinro)

1台の **iPad mini** を手渡して対面で遊べる、進行自動制御の人狼ゲームです。
Cloudflare Workers と SQLite Durable Object (`ChronicleVault`) 上で動作します。

## 主な特徴

- **iPad mini 最適化の対面パス回し UX**:
  - 誤操作・覗き見を防ぐ長押し解除ゲート（`HoldToConfirmButton`）
  - 役職による画面の色漏れ・効果音漏れを防ぐ均一ダークモード（`#080a0f`）と同一解錠音
  - 市民・狂人・妖狐にも夜のダミー選択（「夜の疑念メモ」）を用意し、手番の長さから役職を推測させない設計
  - 試合中は Wake Lock で画面消灯を防止
- **5〜16人対応・6人デフォルト最適編成**:
  - 市民 / 占い師 / 霊媒師 / 騎士 / 人狼 / 狂人 / 妖狐 の7役職を完全実装
  - 6人定番バランス（人狼1・狂人1・占い師1・騎士1・市民2）をはじめ9種のプリセットを収録
- **システム自動進行と柔軟なルール**:
  - 昼の議論タイマー（一時停止・±30/60秒・通知音）、公開CO・盤面メモボード
  - 「iPad 秘密パス投票」と「3・2・1・せーの！指差し＋集計」の両方式に対応
  - 決選投票（弁明タイマー30秒）、処刑時遺言タイマー20秒、ランダム追放 / 処刑なしルール
  - 1手前に戻す Undo 機能（最大10手）、誤終了防止の確認ダイアログ
- **PC 管理者ビュー（リアルタイム同期・`/admin`）**:
  - Cloudflare Durable Object (`LiveRoomVault`) + WebSocket による低遅延双方向同期
  - 6桁ペアリングコード＋新規接続ロック＋iPad 上部の接続台数表示で同卓の覗き見を防止
  - **GM神視点**（全役職・手番・夜の GJ / 呪殺見込み・秘密投票状況・吊り縄バランス・真実タイムライン）と **公開モニター**（プロジェクター向けのネタバレ非表示盤面）をワンクリック / `H` キーで切替
  - PC 側から議論タイマー操作と公開CO・盤面メモ編集を遠隔同期可能
- **感想戦ログ & QR 共有**:
  - 終局後に配役・ハイライト・真実の行動ログを Cloudflare SQLite Durable Object に保存
  - QR コードを発行して参加メンバー全員のスマートフォンで振り返り可能

## 技術構成

- **パッケージ管理**: Bun `1.5.0`（`bunfig.toml` に `minimumReleaseAge = 86400`）
- **ツールチェーン**: Vite+ `1.12.0`（Oxfmt / Oxlint / Vitest 統合）
- **ランタイム / デプロイ**: Node.js `26.15.0` + Cloudflare `cf` CLI `1.4.0` + `cloudflare.config.ts`
- **フロントエンド**: React 19, Tailwind CSS v4, lucide-react, uqr
- **スキーマ検証**: Valibot `1.6.0`
- **バックエンド**: Cloudflare Workers + Hono `5.0.6` + SQLite Durable Objects (`ChronicleVault` / `LiveRoomVault`)

## コマンド

```sh
bun install --frozen-lockfile
bun run types       # Cloudflare Worker 型生成
bun run dev         # ローカル開発サーバー (cf dev)
bun run fmt:check   # Oxfmt フォーマット検査
bun run lint        # Oxlint 型対応リント
bun run typecheck   # app / worker / test の tsc 型検査
bun run check       # 統合チェック
bun run test        # Vitest + Cloudflare Worker 統合テスト
bun run build       # プロダクションビルド (cf build)
bun run deploy      # Cloudflare Workers デプロイ (cf deploy)
```
