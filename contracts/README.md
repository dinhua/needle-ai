# NEEDLE AI — MemoryRegistry 合約

把「記憶版本承諾」與「Agent 授權狀態」記錄在 **ME Network EVM 測試網**。記憶本身加密存放在鏈下，永不上鏈。

## 鏈上證據（ME Network 測試網，2026-12-05）

合約地址：`0x11acF3ACC0dD03b1AfD2CCBAE2E0F75E23Da7bde`（ME 地址 `me1zxk08txqm5pmrt7jejaw9c8htc3a5777auq9gf`）

| 動作 | 區塊 | 區塊瀏覽器 |
| --- | --- | --- |
| 部署 MemoryRegistry | 5684165 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/0BA8C80F945F14926A073F79E28F51DA38D5E5BD8F13E7899AA131E43624B6B1?netType=hub) |
| 提交記憶版本 V1 | 5684169 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/3519328A39659EF8CC25360BB663922A3BECDD7A60D6BD4585600EA2FB8C61ED?netType=hub) |
| 授權 Agent B 讀取 | 5684170 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/FC2A8B339B997C5AC742B4C5983AE10F966E50BEAFFC2A6E82B2F7B8B1CBBE1D?netType=hub) |
| 撤銷 Agent B 讀取 | 5684172 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/09FB6A3D540AD6EBF22C582B61F947CF995EC64ADF68D6D3151D5C77F8D0AB6F?netType=hub) |
| 提交記憶版本 V2（帶上 V1 承諾） | 5684258 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/E763CE3203E45002E2B27DD745F9EAAA35DDA567884FBB1AAC8CF14FE55A7703?netType=hub) |
| 授權 Agent B 讀取 | 5684259 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/7BD60175CCD19C62579391F488E9080CB763D2A9CC741C554AF970BB52158CB5?netType=hub) |
| 撤銷 Agent B 讀取 | 5684260 | [查看交易](https://www.explorer-testnet.me/zh-TW/transactions/021257A4D56CD2F7378AD8E013D20C91296196BBCC43DC09580370B7D80F45D5?netType=hub) |

完整紀錄（含 EVM 交易 Hash）：`deployments/mechainTestnet.json`、`deployments/mechainTestnet-demo.json`（只保存最近一次 Demo）。

## 快速開始

```powershell
npm install
npm test            # 17 個測試，包含「不含 PUSH0」的相容性檢查
npm run simulate    # 不需私鑰、不花幣：在真實測試網上模擬部署並估 gas
```

### 部署到測試網

1. 準備一個**測試網專用**的新錢包（不要用有真實資產的錢包）。
2. 複製 `.env.example` 為 `.env`，填入 `PRIVATE_KEY`。
3. `npm run account`：顯示這個錢包的 `0x` 與 `me1` 地址和餘額。
4. 到 [水龍頭](https://www.mec.me/zh-TW/faucet) 選 **Hub**，「錢包位址」填入 **me1 地址**，領 2 MEC（需要電子信箱驗證碼）。
5. `npm run deploy`：部署合約，結果與區塊瀏覽器連結存到 `deployments/mechainTestnet.json`。
6. `npm run demo`：在鏈上跑一次「提交新版本 → 授權 Agent B → 撤權 → 竄改偵測」，每筆交易附瀏覽器連結，存到 `deployments/mechainTestnet-demo.json`。

本機不花幣的完整流程：`npx hardhat run scripts/demo-flow.js`

## 合約介面

| 函式 | 誰可以呼叫 | 用途 |
| --- | --- | --- |
| `commitVersion(id, expectedVersion, commitment)` | 控制者／有 WRITE 權限的 Agent；身分不存在時任何人（成為控制者） | 登記新版本，`expectedVersion` 防併發覆蓋 |
| `grantAccess(id, agent, scope, expiresAt)` | 控制者 | 授權，`scope`：1 = READ、2 = WRITE；`expiresAt` 為 0 代表不過期 |
| `revokeAccess(id, agent, scope)` | 控制者 | 撤權，只影響之後的存取 |
| `getVersion(id)` | 任何人 | 最新版本、承諾、更新時間、控制者 |
| `getCommitment(id, version)` | 任何人 | 指定版本的承諾 |
| `hasAccess(id, agent, scope)` | 任何人 | 鏈上權限狀態（Gateway 仍須驗證請求者簽章） |

事件：`IdentityRegistered`、`MemoryCommitted`（含前一版承諾，形成雜湊鏈）、`AccessGranted`、`AccessRevoked`。

**約定：**

- `identityId = keccak256(abi.encode(controller, label))`
- `commitment = keccak256(加密後的負載位元組)`

這兩個輔助函式都在 `scripts/lib/me.js`，Gateway 請直接沿用。

## ME Network 實測紀錄（2026-12-05）

| 項目 | 結果 |
| --- | --- |
| EVM RPC `http://118.175.0.249:8545` | 正常，`eth_chainId` = `0x190`（400），持續出塊 |
| Cosmos 端 chain ID | `mechain_400-1`，與 EVM 400 是**同一條鏈**（Ethermint 命名慣例） |
| **PUSH0 指令** | **不支援**。鏈參數雖寫 `shanghai_block: 0`，實際執行回 `invalid opcode: PUSH0`。必須用 `evmVersion: "paris"` 編譯 |
| 餘額與單位 | `me1` 與 `0x` 是同一個帳戶；1 MEC = 1e8 umec = 1e18 EVM wei，可直接用 `formatEther` |
| Gas | base fee 7 wei，部署約 59 萬 gas，費用小於 0.00001 MEC |
| 模擬部署 | 在測試網上用 `eth_call` 執行建構程式碼，回傳的 2,498 bytes 與編譯結果一致 |
| 實際部署與 Demo | 成功；7 筆交易共花約 0.00000007 MEC |
| 水龍頭 | 選 Hub 分頁、填 `me1` 地址，實測 2 MEC 立即到帳，EVM 端可直接使用 |
| 區塊瀏覽器 | **用 EVM 的 `0x` 交易 Hash 查不到**，要用 Hub 的 Cosmos 交易 Hash。腳本會自動轉換並產生連結（`scripts/lib/me.js` 的 `explorerLinkOf`） |

## 已知限制（MVP 簡化，簡報要誠實說明）

- **搶註**：身分 ID 先提交者成為控制者。用上面的 `identityId` 公式綁定控制者地址即可避免撞名。
- **控制者無法轉移**：遺失私鑰就失去控制權（提案 R10，正式版再做）。
- **撤權不會讓 Agent 忘記**：只阻止之後從 Gateway 取得新資料。
- **鏈上權限 ≠ 身分驗證**：`hasAccess == true` 只代表那個地址有權限，Gateway 必須驗證請求者真的持有該地址的私鑰。
- **HTTP RPC**：HTTPS 網頁無法直接呼叫（混合內容會被擋），要由後端讀寫鏈上狀態。
