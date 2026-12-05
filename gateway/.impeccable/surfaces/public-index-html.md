---
version: 1
slug: "public-index-html"
primary_target: "public/index.html"
related_targets: []
---

## Scope

- Surface: `public/index.html`, the single Demo screen served by the Gateway. Mode: Operate.
- Audience and job: the project owner operates it live for hackathon judges; judges must follow one memory handoff from Agent A to Agent B and see every trust check.
- Task order (the demo script): Agent A drafts a handoff → owner confirms → wallet commits the version → wallet grants Agent B → Agent B reads and answers 「我們做到哪裡？」 → revoke → tamper → restore.
- Constraints: Traditional Chinese UI; MetaMask for every chain write; ChatGPT (Codex) replies take ~10 s, so pending states must be visible; fallback model must be labeled.
- Decided unattended: the user skipped the question round, so the assigned direction was taken without a decision page. Competitive alternate kept for the user: boarding pass + gate board.

## Direction contract

THESIS: 交接是一場接力：記憶是棒子，只有在交接區通過六道檢查，棒子才會從 Agent A 的跑道交到 Agent B 手上。拒絕深色霓虹的加密貨幣儀表板，也拒絕灰白卡片 SaaS。

OWN-WORLD: 田徑場。跑道磚紅（tartan）是殼層主色，白色跑道線就是欄位分隔；草地綠＝通過，掉棒紅加斜紋＝失敗，計時看板的窄體數字＋等寬數字表格；Agent 以號碼布標示道次；版本與交易像成績表。

STORY: 評審看到 Agent A 寫出交接 → 使用者用錢包簽名上鏈 → 授權 B → 棒子穿過六道檢查 → B 接著回答；撤權或竄改時，棒子停在失敗的那一道並說明原因。

FIRST VIEWPORT: 1440×900。頂部磚紅賽道列：NEEDLE AI、ME Network 測試網狀態、劇本步驟 1–6、錢包按鈕。下方三條跑道：第 1 道 Agent A（情境、交接草稿、確認保存），中央交接區（六道檢查刻度、棒子、鏈上版本、授權開關、竄改示範），第 3 道 Agent B（提問、回答、引用的事實）。底部成績表列出每筆鏈上交易與瀏覽器連結。唯一帶動作色的是劇本下一步的按鈕。

FORM: 接力賽交接區，grounded list 第 4 名；seed:814a7b5d6a2491e8。
- RAISE（分秒翻牌看板）：檢查列位置永遠固定，只有狀態翻面。
- RAISE（暖色消費 App）：動作色只給「現在能按的下一步」。
- RAISE（Saville 唱片封套）：同一個事實畫面上只出現一次。
- RAISE（Crouwel 網格）：跑道線就是真正的版面格線，不是裝飾。
- RAISE（手冊壓克力頁）：每道檢查只有四種狀態（待驗、驗證中、通過、失敗），每種都有圖示＋文字，不只靠顏色。

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Agent B provider: Gemini planned; ChatGPT fallback until the user adds a key.
- The user may still re-roll or take the boarding-pass alternate.
