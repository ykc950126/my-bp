# 腳本

| 腳本 | 用途 | 何時跑 |
|---|---|---|
| `build-index.mjs` | 掃描 `library/` 產出 `_meta/index.json` | **每次新增／修改資產後** |
| `extract.mjs` | 把 stable 資產抽成獨立產物 | 要在外部專案使用資產時 |
| `verify.mjs` | 系統自檢（12 項） | 改動架構後、定期 |

## build-index.mjs

```bash
node scripts/build-index.mjs
```

掃描五個資產目錄，解析每份 `ASSET.md` 的 frontmatter，產出索引。
索引是工作室與 AI 的**唯一發現入口**——不更新索引，新資產就等於不存在。

同時做規格一致性檢查，發現問題會列為 warning（不中斷）：
- 缺 `ASSET.md`
- frontmatter 缺失或無 `id`
- `id` 與目錄名不符
- `type` 與所在目錄不符

## extract.mjs

```bash
node scripts/extract.mjs <asset-id>           # 抽取單一資產
node scripts/extract.mjs <asset-id> --list    # 只列出會抽什麼，不產出
node scripts/extract.mjs --all                # 抽取所有 stable 資產
```

產出 `library/_exports/<asset-id>@<version>/`，內含：
- 資產檔案（`ASSET.md` 一律包含；`files/`、`tokens.json`、`preview.html` 有則帶上）
- `README.md` — 怎麼用、依賴什麼、來自哪個版本
- `MANIFEST.json` — 來源、版本、抽取時間、**每檔 sha256**

### 守門檢查（程式強制，不靠自律）

抽取前逐項檢查，不符即拒絕並說明原因：

| 檢查 | 拒絕理由 |
|---|---|
| `status === 'stable'` | draft/review 還在變，抽出去就是製造漂移 |
| `extractable === true` | 資產明確標示為不可抽取 |
| 有可抽取檔案 | 空資產沒有意義 |

### 為什麼要清空目標目錄再抽取

抽取前會先刪除 `_exports/<id>@<version>/`。
否則上一次抽取的殘留檔案會偽裝成這次的內容——
這種問題極難察覺，且會一路帶進下游專案。

## 注意事項

- **`_exports/` 內的檔案禁止手改**——它是可重生成快照，手改會在下次抽取時無聲消失
- 這些腳本用 Node 執行。若 `node` 不在 PATH 中，用執行環境提供的絕對路徑
- 腳本不依賴任何 npm 套件，只用 Node 內建模組
