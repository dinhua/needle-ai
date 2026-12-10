// 在 ME Network 測試網上跑完整 Gateway 流程（npm run e2e）。
// 用 contracts/.env 的測試錢包代替使用者的瀏覽器錢包，交易經過 Gateway 的 /rpc 轉接送出，
// 與 MetaMask 走的路線相同。
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Contract, JsonRpcProvider, Wallet } from "ethers";
import { explorerLinkOf } from "../src/chain.js";
import { ROOT, loadConfig } from "../src/config.js";
import { startServer } from "../src/server.js";

const contractsEnv = path.resolve(ROOT, "..", "contracts", ".env");
const { PRIVATE_KEY } = fs.existsSync(contractsEnv) ? dotenv.parse(fs.readFileSync(contractsEnv)) : {};
if (!PRIVATE_KEY) {
  console.error("✘ 找不到 contracts/.env 的 PRIVATE_KEY（測試網錢包）");
  process.exit(1);
}

const HANDOFF = {
  task_id: "hackathon-001",
  goal: "完成 NEEDLE AI 黑客松 Demo",
  status: "in_progress",
  completed: ["定義三層架構", "MemoryRegistry 部署到 ME Network 測試網", "Gateway 加密與驗證完成"],
  next_action: "串接 Agent B 的模型 API，讓它讀交接內容後回答「我們做到哪裡？」",
  blockers: ["確認兩個模型 API 的金鑰與額度"],
  decisions: [{ decision: "記憶只做一份任務交接", reason: "截止前只求 Demo 能跑" }],
};

// --with-answer：每次讀取之後也請 Agent B 的模型回答（會用到模型額度），例如 npm run e2e:grok
const WITH_ANSWER = process.argv.includes("--with-answer");

const { server, url } = await startServer(loadConfig(), { port: 0 });
const results = [];
let failed = false;

try {
  const api = async (method, route, body) => {
    const res = await fetch(`${url}${route}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  const expect = (step, actual, wanted, detail = "") => {
    const ok = actual === wanted;
    if (!ok) failed = true;
    results.push({ 步驟: step, 預期: wanted, 實際: actual, 結果: ok ? "✔" : "✘" });
    console.log(`${ok ? "✔" : "✘"} ${step}：${actual}${detail ? `（${detail}）` : ""}`);
  };
  const send = async (step, txPromise) => {
    const receipt = await (await txPromise).wait();
    const link = await explorerLinkOf(receipt.hash);
    console.log(`⛓ ${step}  區塊 ${receipt.blockNumber}\n   ${link?.explorerUrl ?? receipt.hash}`);
    return receipt;
  };
  const read = () => api("POST", "/api/memory/read", { identityId, agent: "agent-b" });
  const ask = () => api("POST", "/api/agent/answer", { identityId, question: "我們做到哪裡？" });

  const config = (await api("GET", "/api/config")).body;
  const provider = new JsonRpcProvider(`${url}/rpc`, config.chainId, { staticNetwork: true });
  const wallet = new Wallet(PRIVATE_KEY, provider);
  const registry = new Contract(config.registryAddress, config.registryAbi, wallet);
  const label = `needle:e2e:${Date.now()}`;
  const { identityId } = (await api("GET", `/api/identity/${wallet.address}?label=${encodeURIComponent(label)}`)).body;

  console.log(`Gateway  ${url}（交易經 ${url}/rpc 送出）`);
  console.log(`錢包     ${wallet.address}`);
  console.log(`身分 ID  ${identityId}（${label}）\n`);

  expect("尚未授權時 Agent B 讀取", (await read()).status, 403);

  const prepared = await api("POST", "/api/memory/prepare", { identityId, handoff: HANDOFF, agent: "agent-a" });
  expect("Agent A 的交接內容加密存入鏈下", prepared.status, 200, `承諾 ${prepared.body.commitment}`);
  await send(
    "錢包送出 commitVersion（V1）",
    registry.commitVersion(identityId, prepared.body.expectedVersion, prepared.body.commitment)
  );

  expect("已上鏈但未授權時 Agent B 讀取", (await read()).status, 403);

  await send("錢包授權 Agent B 讀取", registry.grantAccess(identityId, config.agents["agent-b"].address, 1, 0));
  const ok = await read();
  expect("授權後 Agent B 讀取", ok.status, 200, `下一步：${ok.body.handoff?.next_action}`);
  expect("讀回的內容與 Agent A 寫入的一致", ok.body.handoff?.next_action, HANDOFF.next_action);
  if (WITH_ANSWER) {
    const m = config.agents["agent-b"].model;
    const a = await ask();
    expect(`授權後 Agent B（${m.label}）接手回答`, a.status, 200, `${a.body.model?.model ?? ""} · ${((a.body.ms ?? 0) / 1000).toFixed(1)} 秒`);
    if (m.fallback) console.log(`   ⚠ ${m.fallback}`);
    console.log(`   問：${a.body.question}\n   答：${a.body.answer ?? a.body.message}`);
  }

  await api("POST", "/api/demo/tamper", { identityId });
  const tampered = await read();
  expect("竄改鏈下密文後讀取", tampered.status, 409, tampered.body.code);
  if (WITH_ANSWER) expect("竄改後 Agent B 回答（應被擋下，不呼叫模型）", (await ask()).status, 409);
  await api("POST", "/api/demo/restore", { identityId });
  expect("還原密文後讀取", (await read()).status, 200);

  await send("錢包撤銷 Agent B 讀取", registry.revokeAccess(identityId, config.agents["agent-b"].address, 1));
  expect("撤權後 Agent B 讀取", (await read()).status, 403);
  if (WITH_ANSWER) expect("撤權後 Agent B 回答（應被擋下，不呼叫模型）", (await ask()).status, 403);

  const state = (await api("GET", `/api/state/${identityId}`)).body;
  expect("控制台狀態：鏈上版本", state.version, 1);
  expect("控制台狀態：Agent B 授權", state.access["agent-b"].read, false);

  console.log("\n驗證清單（授權後那次讀取）：");
  for (const c of ok.body.checks ?? []) console.log(`  ${c.ok ? "✔" : "✘"} ${c.check}：${c.detail}`);
} catch (error) {
  failed = true;
  console.error("✘", error.shortMessage || error.message || error);
} finally {
  server.close();
}

console.log(failed ? "\n✘ 端到端測試失敗" : `\n✔ 端到端測試全部通過（${results.length} 項）`);
process.exitCode = failed ? 1 : 0;
