# AI Werewolf Prototype

人間1人とAI4人で遊ぶ、ブラウザ向け人狼ゲームの試作プロジェクト。

## 目的
AIプレイヤーの情報管理・推理・発言・投票と、昼夜のゲーム進行が成立する最小構成を作る。

## 初期仕様
- 5人（人間1人＋AI4人）
- 村人3人・人狼1人・占い師1人
- 人間はどの役職にもなり得る
- 昼夜ターン制
- AIはルールベース／確率ベース
- AIの発言は判断ロジックに基づく定型文
- プレイヤーの会議発言は選択式
- PC・iPhoneのブラウザに対応

詳細は `SPEC.md` を参照。

## 開発ルール
開発エージェントは、作業前に `AGENTS.md`、`SPEC.md`、`PROGRESS.md` を読むこと。

## 想定技術
- React
- TypeScript
- Vite

## 開発環境の準備
Node.js のLTS版をインストールし、バージョンを確認する。

```bash
node -v
npm -v
```

## プロジェクト作成
このフォルダ内にまだViteプロジェクトが作成されていない場合、以下を実行する。

```bash
npm create vite@latest . -- --template react-ts
npm install
npm run dev
```

既に `package.json` が存在する場合は、上記の初期化コマンドを再実行せず、既存の構成を確認する。

## 開発サーバー
```bash
npm run dev
```

表示されたローカルURLをブラウザで開く。

## ビルド確認
```bash
npm run build
```

## テスト
Node.js組み込みのテストランナーでゲームロジックのテストを実行する。

```bash
npm test
```

## プロジェクト範囲
このリポジトリは人狼専用。Among Us版は、人狼の試作が一区切りついた後に別プロジェクトとして設計・作成する。
