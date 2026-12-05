import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { ZeroAddress, ZeroHash, getAddress } from "ethers";
import { AGENTS } from "../src/agents.js";
import { createApp, isAllowedRpcMethod } from "../src/app.js";
import { SCOPE, identityIdOf } from "../src/chain.js";
import { commitmentOf, decryptBlob, encryptBlob } from "../src/crypto.js";
import { ValidationError } from "../src/errors.js";
import { createGateway } from "../src/gateway.js";
import { normalizeHandoff } from "../src/handoff.js";
import { BlobStore } from "../src/store.js";

const CONTROLLER = "0x15Ad2ee417Ed36A928A5C8bcc1E8A9746ceaf392";
const ID = identityIdOf(CONTROLLER, "needle:test");
const OTHER_ID = identityIdOf(CONTROLLER, "needle:other");
const HANDOFF = {
  task_id: "hackathon-001",
  goal: "完成 NEEDLE AI 黑客松 Demo",
  completed: ["定義三層架構", "部署 MemoryRegistry"],
  next_action: "串接 Agent B 並錄製 Demo 影片",
  blockers: ["確認兩個模型 API 額度"],
  decisions: [{ decision: "記憶只做一份任務交接", reason: "時間不夠" }],
};

/** 模擬 MemoryRegistry 的唯讀介面，回傳型別與 ethers 一致（uint 為 bigint）。 */
function fakeRegistry() {
  const identities = new Map();
  const grants = new Map();
  const grantKey = (id, agent, scope) => `${id.toLowerCase()}|${getAddress(agent)}|${scope}`;
  return {
    commit(id, commitment) {
      const s = identities.get(id.toLowerCase()) ?? { version: 0, history: [] };
      s.version += 1;
      s.commitment = commitment;
      s.history[s.version] = commitment;
      identities.set(id.toLowerCase(), s);
    },
    grant: (id, agent) => grants.set(grantKey(id, agent, SCOPE.READ), 2n ** 64n - 1n),
    revoke: (id, agent) => grants.delete(grantKey(id, agent, SCOPE.READ)),
    async getVersion(id) {
      const s = identities.get(id.toLowerCase());
      return s ? [BigInt(s.version), s.commitment, 1764932400n, CONTROLLER] : [0n, ZeroHash, 0n, ZeroAddress];
    },
    async getCommitment(id, version) {
      return identities.get(id.toLowerCase())?.history[Number(version)] ?? ZeroHash;
    },
    async hasAccess(id, agent, scope) {
      return grants.has(grantKey(id, agent, scope));
    },
    async accessExpiry(id, agent, scope) {
      return grants.get(grantKey(id, agent, scope)) ?? 0n;
    },
  };
}

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "needle-gw-"));
  const registry = fakeRegistry();
  const store = new BlobStore(dir);
  const key = crypto.randomBytes(32);
  const gateway = createGateway({ registry, store, key, agents: AGENTS });
  return { dir, registry, store, key, gateway };
}

/** 模擬「使用者確認 → Gateway 加密 → 錢包上鏈」。 */
async function commitHandoff(ctx, id = ID) {
  const prepared = await ctx.gateway.prepareMemory({ identityId: id, handoff: HANDOFF, agent: "agent-a" });
  ctx.registry.commit(id, prepared.commitment);
  return prepared;
}

describe("chain helpers", () => {
  it("identityId 與合約專案、鏈上 Demo 算出的一致", () => {
    assert.equal(
      identityIdOf(CONTROLLER, "needle:demo:hackathon-001"),
      "0xbc097e8cf4e1be87f926d70556996e92ef9b6688205cea16c1efde180272393a"
    );
  });

  it("兩個 Agent 的地址固定且不同", () => {
    assert.notEqual(AGENTS["agent-a"].address, AGENTS["agent-b"].address);
    assert.equal(AGENTS["agent-b"].address, getAddress(AGENTS["agent-b"].address));
  });
});

describe("crypto", () => {
  const key = crypto.randomBytes(32);
  const plaintext = Buffer.from("秘密的任務交接", "utf8");

  it("加密後可解密，且密文不含明文", () => {
    const blob = encryptBlob(key, ID, plaintext);
    assert.equal(blob.includes(plaintext), false);
    assert.deepEqual(decryptBlob(key, ID, blob), plaintext);
  });

  it("同樣內容每次加密結果都不同（隨機 IV）", () => {
    assert.notEqual(commitmentOf(encryptBlob(key, ID, plaintext)), commitmentOf(encryptBlob(key, ID, plaintext)));
  });

  it("金鑰錯誤或身分不同都無法解密", () => {
    const blob = encryptBlob(key, ID, plaintext);
    assert.throws(() => decryptBlob(crypto.randomBytes(32), ID, blob));
    assert.throws(() => decryptBlob(key, OTHER_ID, blob));
  });
});

describe("handoff", () => {
  it("正規化並補上 metadata", () => {
    const doc = normalizeHandoff({ ...HANDOFF, goal: "  完成 Demo  " }, { agent: "agent-a", now: new Date(0) });
    assert.equal(doc.goal, "完成 Demo");
    assert.equal(doc.status, "in_progress");
    assert.equal(doc.last_agent, "agent-a");
    assert.equal(doc.confirmed_by_user, true);
    assert.equal(doc.updated_at, "1970-01-01T00:00:00.000Z");
  });

  it("拒絕缺欄位、錯誤狀態與過多項目", () => {
    assert.throws(() => normalizeHandoff({ next_action: "x" }), ValidationError);
    assert.throws(() => normalizeHandoff({ goal: "x" }), ValidationError);
    assert.throws(() => normalizeHandoff({ ...HANDOFF, status: "maybe" }), ValidationError);
    assert.throws(() => normalizeHandoff({ ...HANDOFF, completed: Array(31).fill("x") }), ValidationError);
    assert.throws(() => normalizeHandoff({ ...HANDOFF, decisions: ["不是物件"] }), ValidationError);
  });
});

describe("gateway", () => {
  let ctx;
  beforeEach(() => {
    ctx = setup();
  });

  it("prepareMemory：加密存檔，檔名就是承諾，並回傳鏈上目前版本", async () => {
    const prepared = await ctx.gateway.prepareMemory({ identityId: ID, handoff: HANDOFF, agent: "agent-a" });
    const blob = ctx.store.get(prepared.commitment);
    assert.equal(commitmentOf(blob), prepared.commitment);
    assert.equal(prepared.expectedVersion, 0);
    assert.equal(blob.includes(Buffer.from(HANDOFF.goal)), false, "鏈下檔案不可含明文");

    ctx.registry.commit(ID, prepared.commitment);
    const second = await ctx.gateway.prepareMemory({ identityId: ID, handoff: HANDOFF, agent: "agent-a" });
    assert.equal(second.expectedVersion, 1);
  });

  it("prepareMemory：拒絕未知 Agent 與錯誤的 identityId", async () => {
    await assert.rejects(ctx.gateway.prepareMemory({ identityId: ID, handoff: HANDOFF, agent: "x" }), ValidationError);
    await assert.rejects(ctx.gateway.prepareMemory({ identityId: "0x12", handoff: HANDOFF, agent: "agent-a" }), ValidationError);
  });

  it("readMemory：未授權 → 403，授權後 → 200 並取回交接內容", async () => {
    await commitHandoff(ctx);
    let result = await ctx.gateway.readMemory({ identityId: ID, agent: "agent-b" });
    assert.equal(result.status, 403);
    assert.equal(result.code, "NOT_AUTHORIZED");

    ctx.registry.grant(ID, AGENTS["agent-b"].address);
    result = await ctx.gateway.readMemory({ identityId: ID, agent: "agent-b" });
    assert.equal(result.status, 200);
    assert.equal(result.version, 1);
    assert.equal(result.handoff.next_action, HANDOFF.next_action);
    assert.deepEqual(
      result.checks.map((c) => c.check),
      ["agent", "authorization", "version", "storage", "integrity", "decryption"]
    );
    assert.ok(result.checks.every((c) => c.ok));
  });

  it("readMemory：撤權後新的請求被拒絕", async () => {
    await commitHandoff(ctx);
    ctx.registry.grant(ID, AGENTS["agent-b"].address);
    ctx.registry.revoke(ID, AGENTS["agent-b"].address);
    const result = await ctx.gateway.readMemory({ identityId: ID, agent: "agent-b" });
    assert.equal(result.status, 403);
  });

  it("readMemory：竄改鏈下密文 → 409 完整性失敗；還原後恢復正常", async () => {
    await commitHandoff(ctx);
    ctx.registry.grant(ID, AGENTS["agent-b"].address);

    const tampered = await ctx.gateway.setTampered(ID, true);
    assert.equal(tampered.tampered, true);
    let result = await ctx.gateway.readMemory({ identityId: ID, agent: "agent-b" });
    assert.equal(result.status, 409);
    assert.equal(result.code, "INTEGRITY_FAILED");
    assert.equal(result.handoff, undefined, "驗證失敗時不可交付內容");

    await ctx.gateway.setTampered(ID, false);
    result = await ctx.gateway.readMemory({ identityId: ID, agent: "agent-b" });
    assert.equal(result.status, 200);
  });

  it("readMemory：把別的身分的密文登記過來 → 雜湊相符但解密失敗", async () => {
    const prepared = await commitHandoff(ctx, OTHER_ID);
    ctx.registry.commit(ID, prepared.commitment);
    ctx.registry.grant(ID, AGENTS["agent-b"].address);
    const result = await ctx.gateway.readMemory({ identityId: ID, agent: "agent-b" });
    assert.equal(result.status, 409);
    assert.equal(result.code, "DECRYPTION_FAILED");
  });

  it("readMemory：未知 Agent → 400；沒有記憶 → 404；密文遺失 → 404", async () => {
    assert.equal((await ctx.gateway.readMemory({ identityId: ID, agent: "agent-x" })).status, 400);

    ctx.registry.grant(ID, AGENTS["agent-b"].address);
    assert.equal((await ctx.gateway.readMemory({ identityId: ID, agent: "agent-b" })).code, "NO_MEMORY");

    ctx.registry.commit(ID, `0x${"ab".repeat(32)}`);
    assert.equal((await ctx.gateway.readMemory({ identityId: ID, agent: "agent-b" })).code, "BLOB_MISSING");
  });

  it("getState：列出版本歷史、完整性與授權", async () => {
    await commitHandoff(ctx);
    await commitHandoff(ctx);
    ctx.registry.grant(ID, AGENTS["agent-b"].address);
    await ctx.gateway.setTampered(ID, true);

    const state = await ctx.gateway.getState(ID);
    assert.equal(state.version, 2);
    assert.equal(state.controller, CONTROLLER);
    assert.deepEqual(
      state.versions.map(({ version, stored, intact, tampered }) => ({ version, stored, intact, tampered })),
      [
        { version: 1, stored: true, intact: true, tampered: false },
        { version: 2, stored: true, intact: false, tampered: true },
      ]
    );
    assert.equal(state.access["agent-b"].read, true);
    assert.equal(state.access["agent-a"].read, false);
  });

  it("getState：未註冊的身分", async () => {
    const state = await ctx.gateway.getState(ID);
    assert.equal(state.registered, false);
    assert.equal(state.version, 0);
    assert.deepEqual(state.versions, []);
  });
});

describe("HTTP API", () => {
  let ctx;
  let server;
  let base;
  const upstreamCalls = [];

  before(async () => {
    ctx = setup();
    const config = {
      chainId: 400,
      publicUrl: "http://localhost:0",
      rpcUrl: "http://upstream.invalid",
      registryAddress: "0x11acF3ACC0dD03b1AfD2CCBAE2E0F75E23Da7bde",
      defaultLabel: "needle:main",
      demoMode: true,
    };
    const fetchImpl = async (url, init) => {
      upstreamCalls.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x190" }), { status: 200 });
    };
    const app = createApp({ gateway: ctx.gateway, agents: AGENTS, config, fetchImpl, explorerLink: async () => null });
    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => server.close());

  const post = (url, body, raw = false) =>
    fetch(`${base}${url}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: raw ? body : JSON.stringify(body),
    });

  it("GET /api/config 給前端需要的鏈與合約資訊", async () => {
    const config = await (await fetch(`${base}/api/config`)).json();
    assert.equal(config.chainIdHex, "0x190");
    assert.equal(config.agents["agent-b"].address, AGENTS["agent-b"].address);
    assert.ok(config.registryAbi.length > 0);
  });

  it("GET /api/identity 計算身分 ID，地址錯誤回 400", async () => {
    const ok = await (await fetch(`${base}/api/identity/${CONTROLLER}?label=needle:test`)).json();
    assert.equal(ok.identityId, ID);
    assert.equal((await fetch(`${base}/api/identity/not-an-address`)).status, 400);
  });

  it("完整流程：prepare → 上鏈 → read 回傳對應的 HTTP 狀態碼", async () => {
    const prepare = await post("/api/memory/prepare", { identityId: ID, handoff: HANDOFF, agent: "agent-a" });
    assert.equal(prepare.status, 200);
    const { commitment } = await prepare.json();

    assert.equal((await post("/api/memory/read", { identityId: ID, agent: "agent-b" })).status, 403);
    ctx.registry.commit(ID, commitment);
    ctx.registry.grant(ID, AGENTS["agent-b"].address);
    const read = await post("/api/memory/read", { identityId: ID, agent: "agent-b" });
    assert.equal(read.status, 200);
    assert.equal((await read.json()).handoff.goal, HANDOFF.goal);

    assert.equal((await post("/api/demo/tamper", { identityId: ID })).status, 200);
    assert.equal((await post("/api/memory/read", { identityId: ID, agent: "agent-b" })).status, 409);
    assert.equal((await post("/api/demo/restore", { identityId: ID })).status, 200);
    assert.equal((await post("/api/memory/read", { identityId: ID, agent: "agent-b" })).status, 200);
  });

  it("輸入錯誤回 400：缺欄位、壞掉的 JSON", async () => {
    assert.equal((await post("/api/memory/prepare", { identityId: ID, handoff: {}, agent: "agent-a" })).status, 400);
    assert.equal((await post("/api/memory/prepare", "{bad json", true)).status, 400);
  });

  it("/rpc 只轉送 eth_/net_/web3_ 方法，並附 CORS 標頭", async () => {
    const ok = await post("/rpc", { jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("access-control-allow-origin"), "*");
    assert.equal((await ok.json()).result, "0x190");
    assert.equal(upstreamCalls.at(-1).body.method, "eth_chainId");

    const before = upstreamCalls.length;
    const blocked = await post("/rpc", [
      { jsonrpc: "2.0", id: 1, method: "eth_blockNumber" },
      { jsonrpc: "2.0", id: 2, method: "admin_peers" },
    ]);
    assert.equal(blocked.status, 403);
    assert.equal(upstreamCalls.length, before, "整批被擋時不可送出任何請求");

    assert.equal(isAllowedRpcMethod("eth_sendRawTransaction"), true);
    assert.equal(isAllowedRpcMethod("personal_sign"), false);
    assert.equal(isAllowedRpcMethod(undefined), false);
  });

  it("/api/explorer 查不到時回 404，Hash 格式錯誤回 400", async () => {
    assert.equal((await fetch(`${base}/api/explorer/0x${"aa".repeat(32)}`)).status, 404);
    assert.equal((await fetch(`${base}/api/explorer/0x123`)).status, 400);
  });
});
