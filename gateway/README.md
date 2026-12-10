# NEEDLE AI — Memory Gateway

把 Agent 的「任務交接」加密存在鏈下，讀取前依 ME Network 上 MemoryRegistry 的狀態逐項驗證。
沒有資料庫：**版本以鏈上為準**，鏈下密文以鏈上承諾當檔名。

## 快速開始

```powershell
npm install
npm run setup   # 第一次：建立 .env 並產生記憶加密金鑰
npm start       # http://localhost:3000（Demo 畫面）
npm test        # 38 個單元／API 測試（不連網）
npm run e2e     # 在 ME Network 測試網跑完整流程（用 contracts/.env 的測試錢包）
```

## Demo 畫面（public/）

一頁三條「跑道」：Agent A（記錄者）｜交接區｜Agent B（接手者），底部是鏈上紀錄。
頂部的六個步驟就是 Demo 劇本，畫面上只有「下一步」的按鈕是紅色：

1. 請 Agent A 整理交接（模型把對話整理成交接草稿）
2. 確認並上鏈保存（加密存鏈下，MetaMask 送出 `commitVersion`）
3. 授權 Agent B 讀取（MetaMask 送出 `grantAccess`）
4. 讓 B 讀取並回答（棒子穿過六道檢查，通過才交給模型回答）
5. 竄改密文 → 再問 B（停在「雜湊」）→ 還原
6. 撤銷授權 → 再問 B（停在「授權」）

身分標籤每個瀏覽器各自產生；按「開新身分」可以從第 1 步重來。鏈上紀錄會存在瀏覽器裡，重新整理不會消失。

## 兩個 Agent 的模型

在 `.env` 設定（見 `.env.example`）：

| 設定 | 預設 | 說明 |
| --- | --- | --- |
| `AGENT_A_PROVIDER` | `codex` | 用電腦上的 Codex，以 ChatGPT 帳號（例如 Plus）登入，不需要 API 金鑰 |
| `AGENT_B_PROVIDER` | `gemini` | 需要 `GEMINI_API_KEY`；沒填時暫用 ChatGPT，畫面會標示「Gemini 尚未設定金鑰」。模型預設 `gemini-3.1-flash-lite`（固定版本，約 1 秒）；別名 `gemini-flash-latest` 尖峰時常忙碌，不建議 Demo 用 |

也可以用 `grok`、`groq`、`openai`（各自需要金鑰）。

### Grok 版本

讓 xAI 的 Grok 當接手者：在 `.env` 填 `XAI_API_KEY`（到 [console.x.ai](https://console.x.ai) 申請），然後

```powershell
npm run start:grok   # Agent A = ChatGPT，Agent B = Grok（不用改 .env 的 AGENT_B_PROVIDER）
npm run e2e:grok     # 在測試網跑完整流程，並請 Grok 在授權後接手回答；竄改、撤權後確認不會呼叫模型
```

2026-12-10 實測：`npm run e2e:grok` 13 項全部通過，Grok（grok-4.7）讀交接後約 4 秒回答進度；竄改擋在「雜湊」（409）、撤權擋在「授權」（403），兩次都沒有呼叫模型。

- 模型預設 `grok-4.7`（`XAI_MODEL` 可改）。它一定會先思考，預設把思考程度設為 `low` 讓回答快一點（`XAI_REASONING_EFFORT` 可改成 `medium`、`high`）。
- 沒填金鑰時跟 Gemini 一樣暫用 ChatGPT，畫面會標示「Grok 尚未設定金鑰」。
- 也可以在 `.env` 直接設 `AGENT_B_PROVIDER=grok`，或用 `npm start -- --agent-a=grok` 讓 Grok 當記錄者。Codex 只用來回答文字：執行指令、瀏覽器、外掛等工具都關閉，在空資料夾的唯讀沙箱執行，不讀使用者的 Codex 設定，也不留對話紀錄。

| 方法 | 路徑 | 用途 |
| --- | --- | --- |
| POST | `/api/agent/propose` | `{ conversation }` → Agent A 的交接草稿（尚未儲存） |
| POST | `/api/agent/answer` | `{ identityId, question }` → 先過 6 項驗證，通過才由 Agent B 回答；沒過就回傳停在哪一項 |

合約地址預設讀 `../contracts/deployments/mechainTestnet.json`。

## 流程

```
Agent A 提出交接 → 使用者確認 → POST /api/memory/prepare（加密、存鏈下、回傳承諾）
→ 使用者錢包送出 commitVersion(identityId, expectedVersion, commitment)
→ 使用者錢包 grantAccess(identityId, agent-b 地址, 1, 0)
→ POST /api/memory/read（agent-b）→ 通過 6 項驗證才交付內容
```

讀取時的 6 項驗證（任一失敗就拒絕，並回傳每一項的結果給介面顯示）：

| 順序 | 檢查 | 失敗時 |
| --- | --- | --- |
| 1 | Agent 是否存在 | 400 `UNKNOWN_AGENT` |
| 2 | 鏈上是否有讀取授權 | 403 `NOT_AUTHORIZED` |
| 3 | 鏈上是否有記憶版本 | 404 `NO_MEMORY` |
| 4 | 鏈下密文是否存在 | 404 `BLOB_MISSING` |
| 5 | 密文雜湊 = 鏈上承諾 | 409 `INTEGRITY_FAILED` |
| 6 | AES-GCM 解密驗證（綁定身分） | 409 `DECRYPTION_FAILED` |

## API

| 方法 | 路徑 | 用途 |
| --- | --- | --- |
| GET | `/api/config` | 鏈資訊、合約地址與 ABI、Agent 地址（前端初始化用） |
| GET | `/api/identity/:controller?label=` | 計算身分 ID：`keccak256(abi.encode(controller, label))` |
| POST | `/api/memory/prepare` | `{ identityId, agent, handoff }` → `{ commitment, expectedVersion }` |
| POST | `/api/memory/read` | `{ identityId, agent }` → `{ handoff, version, checks }` |
| GET | `/api/state/:identityId` | 版本歷史、每版密文完整性、各 Agent 授權 |
| GET | `/api/explorer/:txHash` | EVM 交易 Hash → 區塊瀏覽器連結 |
| POST | `/api/demo/tamper`、`/api/demo/restore` | Demo 用：竄改／還原目前版本的密文（`DEMO_MODE=false` 可關閉） |
| POST | `/rpc` | 給瀏覽器錢包用的 RPC 轉接 |

`handoff` 格式：`{ task_id?, goal, status?, completed?[], next_action, blockers?[], decisions?[{decision, reason}] }`

## 瀏覽器錢包（MetaMask）

MetaMask 不接受用程式加入 `http://` 的遠端 RPC，但接受 localhost，所以前端加入網路時用 `/api/config` 回傳的 `rpcUrl`（`http://localhost:3000/rpc`）。
轉接只放行 `eth_`／`net_`／`web3_` 方法，簽章永遠在錢包裡。使用者錢包要先到水龍頭領 MEC。

## 已知限制（MVP 決定，簡報要說明）

- **Agent 只用名稱識別，不驗簽章**：名稱對應到固定地址（由名稱雜湊而來，沒有私鑰）再查鏈上授權。任何能呼叫本機 Gateway 的程式都能冒用 Agent 名稱。
- **Gateway 持有加密金鑰**：解密在 Gateway 進行，仍是集中式信任。
- **只綁 127.0.0.1**：RPC 轉接與竄改端點都只給本機使用，不適合直接放到公開網路。
- **撤權不會讓 Agent 忘記**：只阻止之後的讀取。
- **Agent B 沒設 Gemini 金鑰時兩個 Agent 都是 ChatGPT**：畫面會標示；要符合「兩家不同模型」的驗收條件，請填 `GEMINI_API_KEY`。
- **ChatGPT 經 Codex 每次約 6–10 秒**：用的是 ChatGPT 帳號的額度，不是 API 計費。
- **Gemini 超過 45 秒沒回應就放棄**：畫面會顯示「可能暫時忙碌，請再試一次」，不會一直等。
