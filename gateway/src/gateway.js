// Gateway 核心：寫入前加密、讀取前依鏈上狀態逐項驗證。不依賴 HTTP，方便測試。
import { ZeroAddress } from "ethers";
import { SCOPE } from "./chain.js";
import { assertBytes32, commitmentOf, decryptBlob, encryptBlob } from "./crypto.js";
import { ValidationError } from "./errors.js";
import { normalizeHandoff } from "./handoff.js";

/**
 * @param {object} deps
 * @param {import("ethers").Contract} deps.registry  MemoryRegistry（唯讀即可）
 * @param {import("./store.js").BlobStore} deps.store
 * @param {Buffer} deps.key  AES-256 金鑰
 * @param {Record<string, {name: string, address: string}>} deps.agents
 */
export function createGateway({ registry, store, key, agents }) {
  const agentOf = (name) => {
    const agent = agents[name];
    if (!agent) throw new ValidationError(`未知的 Agent：${name}（可用：${Object.keys(agents).join("、")}）`);
    return agent;
  };

  /**
   * 使用者確認 Agent 提出的交接內容後呼叫：加密、存到鏈下，回傳要上鏈的承諾。
   * 之後由使用者的錢包送出 commitVersion(identityId, expectedVersion, commitment)。
   */
  async function prepareMemory({ identityId, handoff, agent }) {
    identityId = assertBytes32(identityId);
    agentOf(agent);
    const doc = normalizeHandoff(handoff, { agent });
    const blob = encryptBlob(key, identityId, Buffer.from(JSON.stringify(doc), "utf8"));
    const commitment = store.put(blob);
    const [version] = await registry.getVersion(identityId);
    return { identityId, commitment, expectedVersion: Number(version), blobBytes: blob.length, handoff: doc };
  }

  /**
   * Agent 讀取記憶。依序檢查（提案 4.5 節）：
   *   1. Agent 是否存在  2. 鏈上是否有讀取授權  3. 鏈上最新版本
   *   4. 鏈下密文是否存在  5. 密文雜湊是否等於鏈上承諾  6. AES-GCM 解密驗證
   * 每一步結果都放在 checks 裡，讓介面逐項顯示；任一步失敗就停止並拒絕交付。
   */
  async function readMemory({ identityId, agent }) {
    identityId = assertBytes32(identityId);
    const checks = [];
    const pass = (check, detail) => checks.push({ check, ok: true, detail });
    const fail = (status, check, code, detail) => {
      checks.push({ check, ok: false, detail });
      return { ok: false, status, code, message: detail, checks };
    };

    const info = agents[agent];
    if (!info) return fail(400, "agent", "UNKNOWN_AGENT", `未知的 Agent：${agent}`);
    pass("agent", `${info.name} → ${info.address}`);

    const allowed = await registry.hasAccess(identityId, info.address, SCOPE.READ);
    if (!allowed) return fail(403, "authorization", "NOT_AUTHORIZED", "鏈上沒有有效的讀取授權，拒絕存取");
    pass("authorization", "鏈上讀取授權有效");

    const [version, commitment] = await registry.getVersion(identityId);
    if (version === 0n) return fail(404, "version", "NO_MEMORY", "這個身分還沒有任何記憶版本");
    pass("version", `鏈上最新版本 V${version}，承諾 ${commitment}`);

    const blob = store.get(commitment);
    if (!blob) return fail(404, "storage", "BLOB_MISSING", "找不到這個版本的鏈下密文");
    pass("storage", `找到鏈下密文（${blob.length} bytes）`);

    const actual = commitmentOf(blob);
    if (actual !== commitment.toLowerCase()) {
      return fail(409, "integrity", "INTEGRITY_FAILED", `密文雜湊 ${actual} 與鏈上承諾不符，資料可能遭竄改，拒絕使用`);
    }
    pass("integrity", "密文雜湊與鏈上承諾相符");

    let handoff;
    try {
      handoff = JSON.parse(decryptBlob(key, identityId, blob).toString("utf8"));
    } catch {
      return fail(409, "decryption", "DECRYPTION_FAILED", "解密驗證失敗（金鑰或身分不符），拒絕使用");
    }
    pass("decryption", "AES-GCM 解密與驗證標籤通過");

    return { ok: true, status: 200, identityId, version: Number(version), commitment, handoff, checks };
  }

  /** 控制台用：鏈上版本歷史、每個版本的鏈下狀態、各 Agent 的授權。 */
  async function getState(identityId) {
    identityId = assertBytes32(identityId);
    const [version, commitment, updatedAt, controller] = await registry.getVersion(identityId);

    const versions = await Promise.all(
      Array.from({ length: Number(version) }, async (_, i) => {
        const v = i + 1;
        const c = await registry.getCommitment(identityId, v);
        const blob = store.get(c);
        return {
          version: v,
          commitment: c,
          stored: Boolean(blob),
          intact: blob ? commitmentOf(blob) === c.toLowerCase() : null,
          tampered: store.isTampered(c),
        };
      })
    );

    const access = Object.fromEntries(
      await Promise.all(
        Object.values(agents).map(async ({ name, address }) => {
          const [read, readExpiry] = await Promise.all([
            registry.hasAccess(identityId, address, SCOPE.READ),
            registry.accessExpiry(identityId, address, SCOPE.READ),
          ]);
          return [name, { address, read, readExpiry: readExpiry.toString() }];
        })
      )
    );

    return {
      identityId,
      registered: controller !== ZeroAddress,
      controller: controller === ZeroAddress ? null : controller,
      version: Number(version),
      commitment: Number(version) ? commitment : null,
      updatedAt: Number(updatedAt) ? new Date(Number(updatedAt) * 1000).toISOString() : null,
      versions,
      access,
    };
  }

  /** Demo 用：竄改／還原目前版本的鏈下密文。 */
  async function setTampered(identityId, tampered) {
    identityId = assertBytes32(identityId);
    const [version, commitment] = await registry.getVersion(identityId);
    if (version === 0n) throw new ValidationError("這個身分還沒有任何記憶版本");
    const changed = tampered ? store.tamper(commitment) : store.restore(commitment);
    return { version: Number(version), commitment, tampered: store.isTampered(commitment), changed };
  }

  return { prepareMemory, readMemory, getState, setTampered };
}
