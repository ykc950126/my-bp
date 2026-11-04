# My BP — 設計語言與元件資產庫

> **把難以言傳的風格、介面、原理，變成 AI 一讀就懂的具名資產。**

## 它解決什麼問題

你有設計想法，但 AI 每次都要你重新解釋一遍，而且解釋完它還是抓不到重點。
難以言傳的部分——氛圍、節奏、取捨原則——在傳遞中完全遺失。

這個庫的做法是：**先定義，再引用。**

1. 你把一個風格／介面／原理講清楚 → 它變成一份**具名資產**。
2. 之後任何新專案，AI 引用資產名稱即可，你不用重複解釋。
3. 要用的時候抽出來用，**下游怎麼改都不影響原始資產**。

## 快速開始

```bash
# 1. 開啟工作室（可視化介面）
node studio/serve.mjs
#    然後打開 http://127.0.0.1:4173/studio/

# 2. 更新資產索引（新增資產後執行）
node scripts/build-index.mjs

# 3. 抽取資產到專案使用
node scripts/extract.mjs <asset-id>
```

## 怎麼用

| 你想做什麼 | 對 AI 說 | 誰接手 |
|---|---|---|
| 把一個風格／原理念進庫 | 「我要加一個新風格…」 | `curator` |
| 把資產抽出來用到別的專案 | 「把 X 抽出來用到 Y」 | `extractor` |
| 做一個完整畫面 | 「做一個完整畫面」 | `composer` |
| 檢查庫有沒有問題 | 「檢查一下庫」 | `auditor` |
| 沉澱好用的東西到 GitHub | 「去 GitHub 沉澱一下」 | `sedimenter` |
| 升版／修規格違規 | 「幫我升版」 | `steward` |

這些是**專案技能**——AI 在新會話中會自動看到它們。

## 目錄結構

```
CLAUDE.md                 規則入口（人與 AI 都讀）
GLOSSARY.md               詞彙表（術語的法律）
README.md                 你在這裡
library/
  styles/                 風格資產：色彩、材質、氛圍、動態
  interfaces/             介面資產：版面、元件契約、互動
  principles/             原理資產：準則、取捨原則
  components/             元件資產：可抽取實作
  compositions/           組合資產：多資產組裝
  _meta/
    ASSET-SPEC.md         資產規格 ← 最重要的一份文件
    index.json            自動產生的索引
  _exports/               抽取產物（可重生成，勿手改）
studio/                   可視化工作室
  serve.mjs               本地伺服器
  index.html              介面
scripts/
  build-index.mjs         建索引
  extract.mjs             抽取（含守門檢查）
docs/
  adr/                    決策記錄
  standards/              規範（架構、抽取、沉澱、agent）
.dsh/skills/              專案技能（六個 agent）
```

## 核心機制（三句話講完）

1. **資產即契約**：固定結構讓 AI 靠結構讀懂，不靠猜。
   → `library/_meta/ASSET-SPEC.md`

2. **意圖優先於外觀**：每份資產必須說清楚「為什麼」，
   以及「什麼情況下不適用」。AI 才能在新情境做對的判斷。
   → 見 ASSET-SPEC 第 3、6 節

3. **抽取不污染**：交付的是唯讀快照，不是路徑引用。
   → `docs/standards/extraction.md`

## 狀態流轉（重要）

```
draft ──你確認──> review ──示例可用──> stable ──過時──> deprecated
```

- AI 產出的一律是 `draft`，**不得自稱 stable**
- 只有你能推進到 `stable`
- **只有 `stable` 資產可以被抽取**（程式強制，不靠自律）

## 六個 Agent

| Agent | 職責 |
|---|---|
| `curator` 館長 | 把口述變成合規資產 |
| `extractor` 抽取員 | 抽出獨立產物 |
| `composer` 組裝者 | 用多資產組完整視圖 |
| `auditor` 稽核員 | 找規格違規與漂移 |
| `sedimenter` 沉澱員 | 定時提煉到 GitHub |
| `steward` 管家 | 升版、修復、索引 |

完整契約見 `docs/standards/agents.md`。

## 給新接手的人（或 AI）

閱讀順序：

1. 這份 README
2. `CLAUDE.md` — 規則與原則
3. `library/_meta/ASSET-SPEC.md` — 資產結構
4. `docs/standards/agents.md` — 你是誰、該做什麼
5. `GLOSSARY.md` — 術語（衝突以此為準）

## 設計取捨

本庫刻意選擇**檔案而非資料庫**：AI 直接可讀、Git 原生版本化、
你直接可改、不會被工具鎖住。代價是沒有查詢介面——
但 `scripts/build-index.mjs` 產生的索引已足夠。

本庫刻意要求**反例必填**：說不出「不該怎麼用」，就代表還沒想清楚。
這是最容易被跳過、也最有價值的一欄。
