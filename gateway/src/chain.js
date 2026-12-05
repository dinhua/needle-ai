// 與 ME Network 上 MemoryRegistry 合約互動（Gateway 只讀；寫入由使用者的瀏覽器錢包簽）。
import {
  AbiCoder,
  Contract,
  JsonRpcProvider,
  dataSlice,
  getAddress,
  keccak256,
  toUtf8Bytes,
} from "ethers";

export const SCOPE = { READ: 1, WRITE: 2 };

export const REGISTRY_ABI = [
  "function getVersion(bytes32 identityId) view returns (uint32 version, bytes32 commitment, uint64 updatedAt, address controller)",
  "function getCommitment(bytes32 identityId, uint32 version) view returns (bytes32)",
  "function hasAccess(bytes32 identityId, address agent, uint8 scope) view returns (bool)",
  "function accessExpiry(bytes32 identityId, address agent, uint8 scope) view returns (uint64)",
  "function commitVersion(bytes32 identityId, uint32 expectedVersion, bytes32 commitment) returns (uint32)",
  "function grantAccess(bytes32 identityId, address agent, uint8 scope, uint64 expiresAt)",
  "function revokeAccess(bytes32 identityId, address agent, uint8 scope)",
  "event MemoryCommitted(bytes32 indexed identityId, uint32 indexed version, bytes32 commitment, bytes32 previousCommitment, address indexed updater)",
  "event AccessGranted(bytes32 indexed identityId, address indexed agent, uint8 scope, uint64 expiresAt)",
  "event AccessRevoked(bytes32 indexed identityId, address indexed agent, uint8 scope)",
  "error VersionMismatch(bytes32 identityId, uint32 expected, uint32 actual)",
  "error NotController(bytes32 identityId, address caller)",
  "error NotAuthorizedWriter(bytes32 identityId, address caller)",
  "error UnknownIdentity(bytes32 identityId)",
];

export function createProvider(rpcUrl, chainId) {
  return new JsonRpcProvider(rpcUrl, chainId, { staticNetwork: true });
}

export function createRegistry(provider, address) {
  if (!address) throw new Error("找不到 MemoryRegistry 合約地址：請先部署合約，或在 .env 設定 REGISTRY_ADDRESS");
  return new Contract(address, REGISTRY_ABI, provider);
}

/** identityId = keccak256(abi.encode(controller, label))，與 contracts/scripts/lib/me.js 相同。 */
export const identityIdOf = (controller, label) =>
  keccak256(AbiCoder.defaultAbiCoder().encode(["address", "string"], [getAddress(controller), label]));

/**
 * 依使用者決定（MVP 簡化）：Gateway 不驗 Agent 簽章，Agent 只用名稱識別，
 * 名稱對應到固定地址，再用這個地址查鏈上授權。地址由名稱雜湊而來，沒有人持有它的私鑰。
 */
export const agentAddressOf = (name) => getAddress(dataSlice(keccak256(toUtf8Bytes(`needle:agent:${name}`)), 12));

const HUB_REST = "https://beta-hub-1317.explorer-testnet.me";

export const explorerTxUrl = (cosmosTxHash) =>
  `https://www.explorer-testnet.me/zh-TW/transactions/${cosmosTxHash}?netType=hub`;

/** 區塊瀏覽器只認 Cosmos 交易 Hash：把 EVM 交易 Hash 換成可點開的連結。查不到回傳 null。 */
export async function explorerLinkOf(evmTxHash, { retries = 6, delayMs = 2000 } = {}) {
  const query = encodeURIComponent(`ethereum_tx.ethereumTxHash='${evmTxHash}'`);
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(`${HUB_REST}/cosmos/tx/v1beta1/txs?events=${query}`);
      if (res.ok) {
        const cosmosTxHash = (await res.json()).tx_responses?.[0]?.txhash;
        if (cosmosTxHash) return { cosmosTxHash, explorerUrl: explorerTxUrl(cosmosTxHash) };
      }
    } catch {
      // 索引還沒跟上或網路暫時失敗：重試
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return null;
}
