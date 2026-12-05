// HTTP API。只綁 127.0.0.1：RPC 轉接與 Demo 竄改端點都只給本機使用。
import path from "node:path";
import express from "express";
import { isAddress } from "ethers";
import { REGISTRY_ABI, SCOPE, explorerLinkOf, identityIdOf } from "./chain.js";
import { ROOT } from "./config.js";
import { publicModel } from "./agent-runtime.js";
import { ValidationError } from "./errors.js";
import { ModelError } from "./llm.js";

/** 瀏覽器錢包經 /rpc 轉接時允許的方法：只讀查詢與送出「已簽好」的交易，簽章永遠在錢包裡。 */
export const isAllowedRpcMethod = (method) => typeof method === "string" && /^(eth|net|web3)_/.test(method);

export function createApp({ gateway, agents, config, models = {}, runtime = null, fetchImpl = fetch, explorerLink = explorerLinkOf }) {
  const app = express();
  app.use(express.json({ limit: "64kb" }));
  app.disable("x-powered-by");

  app.get("/api/config", (_req, res) => {
    res.json({
      chainId: config.chainId,
      chainIdHex: `0x${config.chainId.toString(16)}`,
      chainName: "ME Network Testnet (EVM)",
      nativeCurrency: { name: "MEC", symbol: "MEC", decimals: 18 },
      rpcUrl: `${config.publicUrl}/rpc`,
      registryAddress: config.registryAddress,
      registryAbi: REGISTRY_ABI,
      scopes: SCOPE,
      defaultLabel: config.defaultLabel,
      agents: Object.fromEntries(
        Object.values(agents).map(({ name, label, address }) => [
          name,
          { label, address, model: models[name] ? publicModel(models[name]) : null },
        ])
      ),
      faucetUrl: "https://www.mec.me/zh-TW/faucet",
      demoMode: config.demoMode,
    });
  });

  app.get("/api/identity/:controller", (req, res) => {
    const { controller } = req.params;
    if (!isAddress(controller)) throw new ValidationError("controller 必須是 0x 地址");
    const label = typeof req.query.label === "string" && req.query.label ? req.query.label : config.defaultLabel;
    res.json({ controller, label, identityId: identityIdOf(controller, label) });
  });

  app.post("/api/memory/prepare", async (req, res) => {
    const { identityId, handoff, agent } = req.body ?? {};
    res.json(await gateway.prepareMemory({ identityId, handoff, agent }));
  });

  app.post("/api/memory/read", async (req, res) => {
    const { identityId, agent } = req.body ?? {};
    const result = await gateway.readMemory({ identityId, agent });
    res.status(result.status).json(result);
  });

  app.get("/api/state/:identityId", async (req, res) => {
    res.json(await gateway.getState(req.params.identityId));
  });

  app.get("/api/explorer/:txHash", async (req, res) => {
    const { txHash } = req.params;
    if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) throw new ValidationError("txHash 必須是 0x 開頭的交易 Hash");
    const link = await explorerLink(txHash);
    res.status(link ? 200 : 404).json(link ?? { message: "區塊瀏覽器暫時查不到這筆交易，稍後再試" });
  });

  if (runtime) {
    // Agent A：把對話整理成交接草稿（還沒存、也沒上鏈）
    app.post("/api/agent/propose", async (req, res) => {
      res.json(await runtime.propose({ conversation: req.body?.conversation }));
    });
    // Agent B：先過 6 項驗證，通過才把交接交給模型回答；沒通過就回傳失敗在哪一項
    app.post("/api/agent/answer", async (req, res) => {
      const result = await runtime.answer({ identityId: req.body?.identityId, question: req.body?.question });
      res.status(result.ok ? 200 : result.status).json(result);
    });
  }

  if (config.demoMode) {
    app.post("/api/demo/tamper", async (req, res) => res.json(await gateway.setTampered(req.body?.identityId, true)));
    app.post("/api/demo/restore", async (req, res) => res.json(await gateway.setTampered(req.body?.identityId, false)));
  }

  // 瀏覽器錢包用的 RPC 轉接：MetaMask 不接受用程式加入 http:// 的遠端 RPC，但接受 localhost。
  app.options("/rpc", (_req, res) => cors(res).sendStatus(204));
  app.post("/rpc", async (req, res) => {
    cors(res);
    const calls = Array.isArray(req.body) ? req.body : [req.body];
    const blocked = calls.find((call) => !isAllowedRpcMethod(call?.method));
    if (blocked) {
      return res.status(403).json({
        jsonrpc: "2.0",
        id: blocked?.id ?? null,
        error: { code: -32601, message: `不允許的方法：${blocked?.method}` },
      });
    }
    const upstream = await fetchImpl(config.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body),
    });
    res.status(upstream.status).type("application/json").send(await upstream.text());
  });

  // 前端用的 ethers（ESM 版），直接從本機 node_modules 提供，不依賴外部 CDN
  app.get("/vendor/ethers.js", (_req, res) => {
    res.type("text/javascript").sendFile(path.join(ROOT, "node_modules", "ethers", "dist", "ethers.min.js"));
  });
  app.use(express.static(path.join(ROOT, "public")));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof ValidationError || err.type === "entity.parse.failed") {
      return res.status(400).json({ ok: false, code: "BAD_REQUEST", message: err.message });
    }
    if (err instanceof ModelError) {
      return res.status(err.status).json({ ok: false, code: err.code, message: err.message });
    }
    console.error(err);
    res.status(502).json({ ok: false, code: "UPSTREAM_ERROR", message: err.shortMessage || err.message });
  });

  return app;
}

function cors(res) {
  return res.set({
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
}
