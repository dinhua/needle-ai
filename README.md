# NEEDLE AI — 跨 Agent 可驗證記憶接力

## Built with Grok (English)

**NEEDLE AI lets one AI agent pick up exactly where another one left off — and proves the handoff wasn't tampered with.**
Agent A (ChatGPT) turns a conversation into a structured task handoff (goal, done, next step, blockers, decisions). The handoff is encrypted off-chain, and its hash commitment plus "which agent may read it" are recorded on the **ME Network** testnet. Before any agent gets the memory, the Gateway runs six checks against on-chain state: agent identity, on-chain authorization, on-chain version, ciphertext present, hash matches the commitment, and decryption.

**On this branch, Grok is the agent that takes over.** Grok (`grok-4.7` via the xAI API) has never seen the original conversation. It receives the verified handoff and answers "Where are we?" with the real progress and next step. Memory belongs to the user, not to any one model, so switching agents doesn't mean starting over.

```powershell
cd gateway
npm install
npm run setup          # creates .env and the memory encryption key; then add XAI_API_KEY to .env
npm run start:grok     # http://localhost:3000 — Agent A = ChatGPT, Agent B = Grok
npm run e2e:grok       # full flow on ME Network testnet (uses the test wallet in contracts/.env), with Grok answering after authorization
```

**Tested on 2026-12-10 (`npm run e2e:grok`): 13/13 checks passed, with real ME Network testnet transactions.**

| Step | Result | Testnet transaction |
| --- | --- | --- |
| Commit handoff V1 (`commitVersion`) | block 5774645 | [view](https://www.explorer-testnet.me/zh-TW/transactions/2B125D37316ABBA1622012BE07D3094A0315549BBFC44B810791FEF594BA70B0?netType=hub) |
| Authorize Agent B (`grantAccess`) | block 5774647 | [view](https://www.explorer-testnet.me/zh-TW/transactions/5BB4793B9AAC6F01DE4F981216116FBDA871E1239131D6B3817D778D55353662?netType=hub) |
| Grok takes over and answers | 200, about 4 s, `grok-4.7` | — |
| Tamper with the ciphertext, ask again | blocked at the hash check (409); Grok is never called | — |
| Revoke access (`revokeAccess`), ask again | blocked at authorization (403); Grok is never called | [view](https://www.explorer-testnet.me/zh-TW/transactions/5F94BB29BE085CAFC19DC302269FEC3880E91C60A25F4EDACC86787768611F6F?netType=hub) |

The Grok integration lives in [`gateway/src/llm.js`](gateway/src/llm.js): an OpenAI-compatible call to `https://api.x.ai/v1/chat/completions`, with `reasoning_effort: "low"` for fast answers. Details are in [`gateway/README.md`](gateway/README.md#grok-版本). The API key stays in `gateway/.env` and is never sent to the browser.

---

讓另一個 AI Agent 直接接手前一個 Agent 的工作，使用者不用再解釋一遍。
交接內容加密存在鏈下；**ME Network** 記錄每個版本的承諾（雜湊）和「哪個 Agent 可以讀」。
Gateway 交出記憶前，會依鏈上狀態逐項驗證，任何一項沒過就拒絕。

MetaEarth BEACON 2026 黑客松｜「AI 與信任基礎設施」賽道

![Agent B 通過六道檢查後接手回答](docs/screenshots/2-agent-b-answers.png)

## 給評審：在 ME Network 上實際運作的部分

- **MemoryRegistry 合約**（ME Network EVM 測試網，chain ID 400）
  - 合約地址：`0x11acF3ACC0dD03b1AfD2CCBAE2E0F75E23Da7bde`
  - ME 地址：`me1zxk08txqm5pmrt7jejaw9c8htc3a5777auq9gf`
- Demo 畫面上的「保存記憶」「授權 Agent B」「撤銷授權」，每一個都是使用者在 MetaMask 簽名、送到這個合約的真實交易。
- Agent B 每次讀取前，Gateway 都會讀鏈上的授權狀態與版本承諾來驗證，不是只看本機資料。
- 交易紀錄與區塊瀏覽器連結：見 [contracts/README.md 的「鏈上證據」](contracts/README.md#鏈上證據me-network-測試網2026-12-05)。Demo 畫面底部的「鏈上紀錄」也會列出每筆交易的瀏覽器連結。

| 動作 | 區塊 | 區塊瀏覽器 |
| --- | --- | --- |
| 部署 MemoryRegistry | 5684165 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/0BA8C80F945F14926A073F79E28F51DA38D5E5BD8F13E7899AA131E43624B6B1?netType=hub) |
| 提交記憶版本 V1 | 5684169 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/3519328A39659EF8CC25360BB663922A3BECDD7A60D6BD4585600EA2FB8C61ED?netType=hub) |
| 授權 Agent B 讀取 | 5684170 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/FC2A8B339B997C5AC742B4C5983AE10F966E50BEAFFC2A6E82B2F7B8B1CBBE1D?netType=hub) |
| 撤銷 Agent B 讀取 | 5684172 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/09FB6A3D540AD6EBF22C582B61F947CF995EC64ADF68D6D3151D5C77F8D0AB6F?netType=hub) |

## Demo 劇本（畫面頂部的六個步驟）

| 步驟 | 發生什麼事 | 截圖 |
| --- | --- | --- |
| 1. 整理交接 | Agent A 把對話整理成交接草稿（目標、進度、下一步、卡關、決定） | [看圖](docs/screenshots/1-agent-a-draft.png) |
| 2. 上鏈保存 | 使用者確認後，內容加密存到鏈下，MetaMask 送出 `commitVersion` | |
| 3. 授權 B | MetaMask 送出 `grantAccess`，Agent B 才有讀取權 | |
| 4. B 接手 | 棒子穿過六道檢查，全部通過才把交接交給 Agent B 回答 | [看圖](docs/screenshots/2-agent-b-answers.png) |
| 5. 竄改測試 | 改掉鏈下密文一個位元組 → 停在「雜湊」，Agent B 拿不到記憶 → 還原 | [看圖](docs/screenshots/3-tamper-blocked.png) |
| 6. 撤權 | MetaMask 送出 `revokeAccess` → 停在「授權」，Agent B 拿不到記憶 | [看圖](docs/screenshots/4-revoke-blocked.png) |

手機版：[看圖](docs/screenshots/5-mobile.png)

## 兩家不同公司的模型

| Agent | 模型 | 角色 |
| --- | --- | --- |
| Agent A（記錄者） | ChatGPT（OpenAI），經電腦上的 Codex 以 ChatGPT 帳號登入 | 把對話整理成交接草稿 |
| Agent B（接手者） | Gemini（Google），預設 `gemini-3.1-flash-lite` | 只根據通過驗證的交接回答「我們做到哪裡？」 |

Agent B 看不到 Agent A 的對話，只能拿到通過六道檢查的交接。可改用其他模型，見 [gateway/README.md](gateway/README.md#兩個-agent-的模型)。

## 讀取前的六道檢查

| 順序 | 檢查 | 依據 |
| --- | --- | --- |
| 1 | 身分：Agent 是否存在 | Gateway |
| 2 | 授權：鏈上是否有有效的讀取授權 | ME Network |
| 3 | 版本：鏈上是否有記憶版本 | ME Network |
| 4 | 密文：鏈下密文是否存在 | 鏈下儲存 |
| 5 | 雜湊：密文雜湊是否等於鏈上承諾 | ME Network |
| 6 | 解密：AES-GCM 解密驗證（綁定身分） | Gateway |

## 專案結構

```
contracts/   MemoryRegistry 合約（Solidity 0.8.24，Hardhat）、部署紀錄、測試
gateway/     Memory Gateway（Node.js／Express）＋ Demo 畫面（gateway/public）
docs/        截圖
```

- 合約細節、ME Network 相容性實測（PUSH0、區塊瀏覽器要用 Cosmos 交易 Hash 等）：[contracts/README.md](contracts/README.md)
- Gateway API、六道檢查的錯誤碼、已知限制：[gateway/README.md](gateway/README.md)
- Demo 畫面的設計系統：[gateway/DESIGN.md](gateway/DESIGN.md)

## 自己跑起來

需要：

- Node.js 20 以上
- 瀏覽器＋MetaMask，錢包裡要有測試網 MEC（到 [水龍頭](https://www.mec.me/zh-TW/faucet) 選 Hub、填 `me1` 地址領取）
- Agent A：電腦上安裝 Codex 並用 ChatGPT 帳號登入；或在 `.env` 把 `AGENT_A_PROVIDER` 改成 `gemini`／`groq`／`openai` 並填金鑰
- Agent B：Gemini API 金鑰（Google AI Studio 免費申請）

```powershell
cd gateway
npm install
npm run setup   # 建立 .env 並產生記憶加密金鑰
# 打開 gateway/.env，填 GEMINI_API_KEY
npm start       # 打開 http://localhost:3000
```

合約已部署在測試網，不需要重新部署；Gateway 會讀 `contracts/deployments/mechainTestnet.json` 的合約地址。
第一次連接錢包時，畫面會請 MetaMask 加入 ME Network 測試網。

測試：

```powershell
cd gateway;   npm test   # 38 個單元／API 測試（不連網）
cd contracts; npm test   # 17 個合約測試
```

## 已知限制

這是黑客松 MVP，以下限制在簡報中會說明：

- Agent 只用名稱識別，Gateway 不驗 Agent 的簽章。
- 解密在 Gateway 進行，Gateway 持有加密金鑰，仍是集中式信任。
- Gateway 只綁本機（127.0.0.1），不適合直接放上公開網路。
- 撤權只阻止之後的讀取，不會讓 Agent 忘記已經讀過的內容。

完整列表見 [gateway/README.md](gateway/README.md#已知限制mvp-決定簡報要說明) 與 [contracts/README.md](contracts/README.md#已知限制mvp-簡化簡報要誠實說明)。

## 授權

目前未指定開源授權；程式碼提供評審審閱與執行。
