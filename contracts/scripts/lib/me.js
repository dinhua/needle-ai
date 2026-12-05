// ME Network 共用工具：地址轉換、鏈檢查、部署紀錄。
const fs = require("fs");
const path = require("path");
const { bech32 } = require("bech32");
const { ethers, network } = require("hardhat");

const EXPECTED_CHAIN_ID = 400n; // Cosmos 端 chain ID 為 mechain_400-1
const FAUCET_URL = "https://www.mec.me/zh-TW/faucet";
const SCOPE = { READ: 1, WRITE: 2 };

/**
 * 0x 地址 → me1 地址（同一組 20 bytes，只是換 bech32 編碼）。
 * 實測：兩種格式查到的是同一個帳戶、同一筆餘額。
 * 注意：官方 SDK 預設的 'cosmos' 錢包用另一種推導方式，地址會不同；EVM 一律用 'eth' 類型。
 */
function toMeAddress(evmAddress) {
  const bytes = ethers.getBytes(ethers.getAddress(evmAddress));
  return bech32.encode("me", bech32.toWords(bytes));
}

function toEvmAddress(meAddress) {
  const { prefix, words } = bech32.decode(meAddress);
  if (prefix !== "me") throw new Error(`不是 me1 地址：${meAddress}`);
  return ethers.getAddress(ethers.hexlify(Uint8Array.from(bech32.fromWords(words))));
}

/** EVM 端餘額是 18 位小數（1 MEC = 1e8 umec = 1e18 EVM wei），可直接用 formatEther。 */
const formatMec = (wei) => `${ethers.formatEther(wei)} MEC`;

const HUB_REST = "https://beta-hub-1317.explorer-testnet.me";

/**
 * 區塊瀏覽器只認 Hub 上的 Cosmos 交易 Hash（64 位大寫十六進位），用 EVM 的 0x Hash 會查不到。
 * 實測此連結格式可直接打開交易詳情（狀態、區塊、發起者、Gas）。
 */
const explorerTxUrl = (cosmosTxHash) =>
  `https://www.explorer-testnet.me/zh-TW/transactions/${cosmosTxHash}?netType=hub`;

/** EVM 交易 Hash → Cosmos 交易 Hash。剛上鏈時索引可能慢幾秒，會自動重試；查不到回傳 null。 */
async function cosmosTxHashOf(evmTxHash, { retries = 6, delayMs = 2000 } = {}) {
  if (network.name !== "mechainTestnet") return null;
  const query = encodeURIComponent(`ethereum_tx.ethereumTxHash='${evmTxHash}'`);
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(`${HUB_REST}/cosmos/tx/v1beta1/txs?events=${query}`);
      if (res.ok) {
        const hash = (await res.json()).tx_responses?.[0]?.txhash;
        if (hash) return hash;
      }
    } catch {
      // 網路暫時失敗就重試
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return null;
}

/** 回傳 { cosmosTxHash, explorerUrl }；本機網路或查不到時兩者皆為 null。 */
async function explorerLinkOf(evmTxHash) {
  const cosmosTxHash = await cosmosTxHashOf(evmTxHash);
  return { cosmosTxHash, explorerUrl: cosmosTxHash ? explorerTxUrl(cosmosTxHash) : null };
}

async function assertChain() {
  const { chainId } = await ethers.provider.getNetwork();
  if (network.name === "mechainTestnet" && chainId !== EXPECTED_CHAIN_ID) {
    throw new Error(`RPC 回報的 chain ID 是 ${chainId}，預期 ${EXPECTED_CHAIN_ID}。請確認 ME_EVM_RPC 設定。`);
  }
  return chainId;
}

async function requireSigner() {
  const [signer] = await ethers.getSigners();
  if (!signer) {
    throw new Error("找不到 PRIVATE_KEY。請複製 .env.example 為 .env，填入「測試網專用」錢包的私鑰。");
  }
  return signer;
}

function printFaucetHelp(evmAddress) {
  console.log("\n這個地址目前沒有測試幣。請到水龍頭領取：");
  console.log(`  1. 打開 ${FAUCET_URL}`);
  console.log(`  2. 「測試網地址」填入：${toMeAddress(evmAddress)}`);
  console.log("  3. 每個地址每天可領 2 MEC（UTC 00:00 = 台灣 08:00 重置），部署一次約只需 0.00001 MEC 以下");
}

const deploymentFile = (suffix = "") =>
  path.join(__dirname, "..", "..", "deployments", `${network.name}${suffix}.json`);

function readDeployment() {
  const file = deploymentFile();
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

function writeDeployment(record, suffix = "") {
  const file = deploymentFile(suffix);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(record, null, 2) + "\n");
  return file;
}

/** identityId = keccak256(abi.encode(controller, label))：綁定控制者，避免與別人的 ID 撞名。 */
const identityIdOf = (controller, label) =>
  ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["address", "string"], [controller, label]));

/** 承諾 = keccak256(加密後的負載)。對密文雜湊，不洩漏明文，也無法被字典猜測。 */
const commitmentOf = (ciphertextBytes) => ethers.keccak256(ciphertextBytes);

module.exports = {
  EXPECTED_CHAIN_ID,
  FAUCET_URL,
  SCOPE,
  assertChain,
  commitmentOf,
  cosmosTxHashOf,
  explorerLinkOf,
  explorerTxUrl,
  formatMec,
  identityIdOf,
  printFaucetHelp,
  readDeployment,
  requireSigner,
  toEvmAddress,
  toMeAddress,
  writeDeployment,
};
