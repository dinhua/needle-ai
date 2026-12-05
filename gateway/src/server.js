// 啟動 Gateway：npm start
import { pathToFileURL } from "node:url";
import { createAgentRuntime } from "./agent-runtime.js";
import { AGENTS } from "./agents.js";
import { createApp } from "./app.js";
import { createModelClient, resolveModel } from "./llm.js";
import { createProvider, createRegistry } from "./chain.js";
import { loadConfig } from "./config.js";
import { parseKey } from "./crypto.js";
import { createGateway } from "./gateway.js";
import { BlobStore } from "./store.js";

export async function startServer(config = loadConfig(), { port = config.port } = {}) {
  const key = parseKey(config.gatewayKey);
  const provider = createProvider(config.rpcUrl, config.chainId);
  const registry = createRegistry(provider, config.registryAddress);
  const gateway = createGateway({ registry, store: new BlobStore(config.dataDir), key, agents: AGENTS });
  const models = Object.fromEntries(
    Object.entries(config.agentProviders).map(([name, wanted]) => [name, createModelClient(resolveModel(wanted))])
  );
  const runtime = createAgentRuntime({ gateway, models });
  const app = createApp({ gateway, agents: AGENTS, config, models, runtime });

  const server = await new Promise((resolve, reject) => {
    const s = app.listen(port, config.host, () => resolve(s)).on("error", reject);
  });
  const actualPort = server.address().port;
  return { server, port: actualPort, url: `http://localhost:${actualPort}`, provider, registry, models };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = loadConfig();
  try {
    const { url, models } = await startServer(config);
    console.log(`NEEDLE Gateway 已啟動：${url}`);
    for (const [name, m] of Object.entries(models)) {
      console.log(`  ${name}   ${m.label}${m.model ? `（${m.model}）` : ""}${m.fallback ? `  ⚠ ${m.fallback}` : ""}`);
    }
    console.log(`  合約      ${config.registryAddress}`);
    console.log(`  上游 RPC  ${config.rpcUrl}`);
    console.log(`  錢包 RPC  ${url}/rpc（MetaMask 請用這個）`);
    console.log(`  密文目錄  ${config.dataDir}`);
  } catch (error) {
    console.error(`✘ ${error.message}`);
    process.exitCode = 1;
  }
}
