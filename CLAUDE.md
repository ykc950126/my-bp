# My BP — 設計語言與元件資產庫

> 一句話：**把難以言傳的風格、介面、原理，變成 AI 一讀就懂的具名資產。**

## 這個倉庫解決什麼問題

設計風格與介面原理通常活在人的腦中與聊天記錄裡。當 AI 要接手做新東西時，
它只能猜——猜出來的東西走鐘，而你又要重新解釋一次。

本倉庫的做法：**先定義，再引用**。任何風格 / 介面 / 原理一旦被你確認，
就寫成一份具名資產（Asset）。之後做任何新東西，AI 引用資產名稱即可，
不需要你重複解釋。

## 架構原則

- **資產即契約**：每份資產都有固定結構，AI 靠結構讀懂，不靠猜。
- **抽取不污染**：對外使用時走 `library/_exports/`（抽取產物），
  原始資產永不被下游專案改動。改進只回寫原始資產並升版。
- **一處定義，多處引用**：同一風格只在一份資產裡定義；
  組合（Composition）只做引用，不複製內容。
- **可視化優先**：抽象原理必須附可視示例。說不清的，就做一個能看的。
- **沉澱有門檻**：不是什麼都進庫。進庫的東西必須「下次還用得上」。

## 目錄地圖

| 路徑 | 用途 |
|---|---|
| `library/styles/` | 風格資產：色彩、材質、氛圍、動態語言 |
| `library/interfaces/` | 介面資產：版面、元件契約、互動模式 |
| `library/principles/` | 原理資產：設計準則、取捨原則、判斷依據 |
| `library/components/` | 元件資產：可抽取的實作單元 |
| `library/compositions/` | 組合資產：多資產組裝成的完整視圖 |
| `library/_meta/` | 資產規格、索引、模板 |
| `studio/` | 可視化 UI 介面（與 AI 交流的主場） |
| `docs/` | 規範、決策記錄、業務背景 |
| `.dsh/skills/` | 專案技能（AI 的可複用能力） |

## 規範索引

- 資產規格: `library/_meta/ASSET-SPEC.md`
- 抽取規範: `docs/standards/extraction.md`
- 架構規範: `docs/standards/architecture.md`
- 沉澱規範: `docs/standards/sedimentation.md`
- 流程規範: `docs/standards/process.md`

## 決策記錄

- ADR-0001: 採用設計語言資產庫架構
- ADR-0002: 抽取走 exports 層，原始資產不被下游污染

## 共享背景

- 詞彙: `GLOSSARY.md` ｜ 業務知識: `docs/business/` ｜ 決策背景: `docs/adr/`

## Agent 指南

- **任何新東西先問：這該引用哪份資產？** 找不到就代表缺一份資產，先補資產再動手。
- 術語衝突以 `GLOSSARY.md` 為準；新術語確定時立即補錄。
- 可複用能力沉澱到 `.dsh/skills/`；可複用視覺沉澱到 `library/`。
- 修改資產必須升版並在 `CHANGELOG` 記錄，不得靜默改動。
- 對外交付一律走抽取流程（`docs/standards/extraction.md`）。
