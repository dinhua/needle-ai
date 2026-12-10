// Gateway 設定：從 gateway/.env 讀取，合約地址預設取自 contracts/deployments/mechainTestnet.json。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(ROOT, ".env"), quiet: true });

const DEPLOYMENT_FILE = path.resolve(ROOT, "..", "contracts", "deployments", "mechainTestnet.json");

function readRegistryAddress() {
  if (process.env.REGISTRY_ADDRESS) return process.env.REGISTRY_ADDRESS;
  if (fs.existsSync(DEPLOYMENT_FILE)) return JSON.parse(fs.readFileSync(DEPLOYMENT_FILE, "utf8")).address;
  return null;
}

/** 讀啟動參數 --name=value（例如 --agent-b=grok）；沒有就回傳 null。 */
export function cliArg(name, argv = process.argv) {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) || null : null;
}

export function loadConfig() {
  const port = Number(process.env.PORT || 3000);
  return {
    port,
    host: process.env.HOST || "127.0.0.1",
    publicUrl: `http://localhost:${port}`,
    rpcUrl: process.env.ME_EVM_RPC || "http://118.175.0.249:8545",
    chainId: 400,
    registryAddress: readRegistryAddress(),
    gatewayKey: process.env.GATEWAY_KEY || null,
    dataDir: path.resolve(ROOT, process.env.DATA_DIR || "data"),
    demoMode: process.env.DEMO_MODE !== "false",
    defaultLabel: process.env.IDENTITY_LABEL || "needle:main",
    // 兩個 Agent 背後的模型：codex（ChatGPT 帳號）、gemini、grok、groq、openai
    // 啟動參數優先於 .env，例如 npm run start:grok（= --agent-b=grok）
    agentProviders: {
      "agent-a": cliArg("agent-a") || process.env.AGENT_A_PROVIDER || "codex",
      "agent-b": cliArg("agent-b") || process.env.AGENT_B_PROVIDER || "gemini",
    },
  };
}
