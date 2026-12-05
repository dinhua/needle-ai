// 在鏈上跑一次完整的 Demo 主線，產生給評審看的交易證據：
//   提交 V1 → 授權 Agent B 讀取 → 查詢權限 → 撤權 → 再查詢 → 竄改偵測（鏈下比對）
// 用法：
//   npm run demo                         （ME Network 測試網，使用 deployments/mechainTestnet.json）
//   npx hardhat run scripts/demo-flow.js （本機 Hardhat 網路，自動部署一份新合約，不花任何幣）
const crypto = require("crypto");
const { ethers, network } = require("hardhat");
const {
  SCOPE,
  assertChain,
  commitmentOf,
  explorerLinkOf,
  identityIdOf,
  readDeployment,
  requireSigner,
  writeDeployment,
} = require("./lib/me");

async function main() {
  const user = await requireSigner();
  await assertChain();

  const registry = await getRegistry(user);
  const agentB = process.env.AGENT_B_ADDRESS
    ? ethers.getAddress(process.env.AGENT_B_ADDRESS)
    : ethers.Wallet.createRandom().address;
  const label = process.env.IDENTITY_LABEL || `needle:demo:${Date.now()}`;
  const identityId = identityIdOf(user.address, label);

  console.log(`網路      ${network.name}`);
  console.log(`合約      ${await registry.getAddress()}`);
  console.log(`控制者    ${user.address}`);
  console.log(`Agent B   ${agentB}${process.env.AGENT_B_ADDRESS ? "" : "（未設定 AGENT_B_ADDRESS，使用隨機地址）"}`);
  console.log(`身分標籤  ${label}`);
  console.log(`身分 ID   ${identityId}\n`);

  const evidence = [];
  const send = async (step, txPromise) => {
    const tx = await txPromise;
    const receipt = await tx.wait();
    const { cosmosTxHash, explorerUrl } = await explorerLinkOf(receipt.hash);
    evidence.push({ step, txHash: receipt.hash, cosmosTxHash, explorerUrl, block: receipt.blockNumber });
    console.log(`✔ ${step}\n    交易 ${receipt.hash}（區塊 ${receipt.blockNumber}）`);
    if (explorerUrl) console.log(`    瀏覽器 ${explorerUrl}`);
    return receipt;
  };

  // 1. 模擬 Gateway 已把記憶加密存在鏈下；這裡只拿密文算承諾並上鏈
  const [current] = await registry.getVersion(identityId);
  const ciphertext = crypto.randomBytes(96);
  const commitment = commitmentOf(ciphertext);
  await send(`提交記憶版本 V${current + 1n}，承諾 ${commitment}`, registry.commitVersion(identityId, current, commitment));

  const [version, onChain] = await registry.getVersion(identityId);
  console.log(`    鏈上目前版本 V${version}，承諾 ${onChain}`);

  // 2. 授權前，Agent B 沒有讀取權限
  console.log(`\n授權前 Agent B 可讀取？ ${await registry.hasAccess(identityId, agentB, SCOPE.READ)}`);

  // 3. 授權 Agent B 讀取
  await send("授權 Agent B 讀取（不過期）", registry.grantAccess(identityId, agentB, SCOPE.READ, 0));
  console.log(`授權後 Agent B 可讀取？ ${await registry.hasAccess(identityId, agentB, SCOPE.READ)}`);

  // 4. 撤權
  await send("撤銷 Agent B 讀取權限", registry.revokeAccess(identityId, agentB, SCOPE.READ));
  console.log(`撤權後 Agent B 可讀取？ ${await registry.hasAccess(identityId, agentB, SCOPE.READ)}`);

  // 5. 竄改偵測（鏈下）：改掉密文的一個 byte，重算的承諾就和鏈上不符
  const tampered = Buffer.from(ciphertext);
  tampered[0] ^= 0xff;
  const intact = commitmentOf(ciphertext) === onChain;
  const tamperedOk = commitmentOf(tampered) === onChain;
  console.log(`\n完整性驗證：原始密文 ${intact ? "✔ 相符" : "✘ 不符"}；竄改後密文 ${tamperedOk ? "✔ 相符" : "✘ 不符，拒絕使用"}`);
  if (!intact || tamperedOk) throw new Error("完整性驗證結果不如預期");

  console.log("\n交易證據：");
  console.table(evidence.map(({ step, txHash, block }) => ({ step, txHash, block })));

  if (network.name !== "hardhat") {
    const file = writeDeployment(
      {
        network: network.name,
        contract: await registry.getAddress(),
        controller: user.address,
        agentB,
        identityLabel: label,
        identityId,
        version: Number(version),
        commitment: onChain,
        integrityCheck: { original: intact, tampered: tamperedOk },
        transactions: evidence,
        ranAt: new Date().toISOString(),
      },
      "-demo"
    );
    console.log(`證據已存到 ${file}`);
  }
}

async function getRegistry(signer) {
  if (network.name === "hardhat") return ethers.deployContract("MemoryRegistry", signer);
  const address = process.env.REGISTRY_ADDRESS || readDeployment()?.address;
  if (!address) throw new Error("找不到合約地址：請先執行 npm run deploy，或設定 REGISTRY_ADDRESS");
  return ethers.getContractAt("MemoryRegistry", address, signer);
}

main().catch((error) => {
  console.error("✘", error.shortMessage || error.message || error);
  process.exitCode = 1;
});
