# 流程規範

## 日常流程

### 建一份新資產

1. 對 AI 說「我要加一個新風格／介面／原理」→ `curator` 接手
2. curator 依序問：**意圖 → 具體數值 → 反例**
3. 產出 `library/<type>/<id>/ASSET.md`，狀態 `draft`
4. 你檢視，確認可用 → 說「這份可以了」→ `steward` 推進到 `stable`
5. 跑 `node scripts/build-index.mjs`

### 抽取到專案使用

1. 對 AI 說「把 X 抽出來用到 Y 專案」→ `extractor` 接手
2. 檢查資產是否 `stable` + `extractable`（程式會強制）
3. 產出 `library/_exports/<id>@<version>/`
4. 整包複製進目標專案
5. 在目標專案留 `EXTRACTION-NOTES.md`

### 定期維護

- **稽核**：說「檢查一下庫」→ `auditor` 產出報告（只報不修）
- **沉澱**：說「去 GitHub 沉澱一下」→ `sedimenter` 提 PR
- **升版**：說「幫我升版」→ `steward` 執行

## 狀態推進的責任歸屬

| 動作 | 誰能做 |
|---|---|
| 建立資產（draft） | AI |
| draft → review | 你（或你授權） |
| review → stable | **只有你** |
| stable → deprecated | **只有你** |
| 升版號 | AI（依你的確認） |
| 修改內容 | AI，但必須升版並記 CHANGELOG |

**為什麼 stable 只能由你推進**：這是庫的品質保證機制。
若 AI 能自己宣告 stable，那 stable 就失去意義——
抽取出去的東西可能還沒定案，下游會拿到會變的基礎。

## GitHub 沉澱

### 前置

若尚未建立遠端倉庫：

```bash
git init
git add -A
git commit -m "初始：設計資產庫架構"
# 在 GitHub 建立空倉庫後：
git remote add origin <your-repo-url>
git push -u origin main
```

### 沉澱節奏

- `sedimenter` 產出候選 → 提 PR（標題 `sediment: <簡述>`）
- PR 內文必須有：來源證據、為什麼够格（用過第二次）、待你確認事項
- 你合併 → 才推進 stable
- 你拒絕 → 記錄原因，不重提

**不自動 push 到主要分支。** 沉澱是判斷，判斷權在你。

## 三個時刻

這套流程只在三個時刻需要你介入：

1. **確認意圖**——建新資產時，curator 問你「為什麼要這個」
2. **推進狀態**——draft 變 stable，只有你能做
3. **審沉澱 PR**——決定哪些值得留

其餘時間 AI 都能自治。

## 品質門檻

| 門檻 | 檢查者 | 強制方式 |
|---|---|---|
| 資產結構完整 | `curator` / `auditor` | 人工（依 ASSET-SPEC） |
| 只有 stable 可抽取 | `extractor` | **程式強制**（extract.mjs） |
| 抽取不污染 | `extractor` | 規範 + 三層結構 |
| 沉澱需用過第二次 | `sedimenter` | 人工（PR 需附證據） |
| 改動必升版 | `steward` | 人工（CHANGELOG） |

標記「程式強制」的項目不依賴自律——這是最容易在人為疏忽時出錯的地方，
所以放進程式碼而非文件裡。
