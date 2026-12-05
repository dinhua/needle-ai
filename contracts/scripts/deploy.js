// 部署 MemoryRegistry 到 ME Network，並把合約地址、交易 Hash 存到 deployments/<network>.json。
const { ethers, network } = require("hardhat");
const {
  assertChain,
  explorerLinkOf,
  formatMec,
  printFaucetHelp,
  readDeployment,
  requireSigner,
  toMeAddress,
  writeDeployment,
} = require("./lib/me");

async function main() {
  const signer = await requireSigner();
  const chainId = await assertChain();
  const balance = await ethers.provider.getBalance(signer.address);

  console.log(`網路 ${network.name}（chain ID ${chainId}）`);
  console.log(`部署者 ${signer.address}（${toMeAddress(signer.address)}），餘額 ${formatMec(balance)}`);
  if (balance === 0n) {
    printFaucetHelp(signer.address);
    process.exitCode = 1;
    return;
  }

  const previous = readDeployment();
  if (previous) console.log(`注意：會覆蓋先前的部署紀錄（舊合約 ${previous.address} 仍在鏈上）`);

  const registry = await ethers.deployContract("MemoryRegistry", signer);
  const tx = registry.deploymentTransaction();
  console.log(`交易已送出 ${tx.hash}，等待上鏈…`);
  const receipt = await tx.wait();
  const address = await registry.getAddress();

  const code = await ethers.provider.getCode(address);
  if (code === "0x") throw new Error(`合約地址 ${address} 上沒有程式碼，部署可能失敗`);

  const { cosmosTxHash, explorerUrl } = await explorerLinkOf(receipt.hash);

  const record = {
    network: network.name,
    chainId: Number(chainId),
    contract: "MemoryRegistry",
    address,
    meAddress: toMeAddress(address),
    deployer: signer.address,
    deployerMeAddress: toMeAddress(signer.address),
    txHash: receipt.hash,
    cosmosTxHash,
    explorerUrl,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed.toString(),
    deployedAt: new Date().toISOString(),
    compiler: { solc: "0.8.24", evmVersion: "paris", optimizerRuns: 200 },
  };
  const file = writeDeployment(record);

  console.log("\n✔ 部署成功");
  console.log(`  合約地址  ${address}`);
  console.log(`  ME 地址   ${record.meAddress}`);
  console.log(`  交易 Hash ${receipt.hash}`);
  console.log(`  區塊      ${receipt.blockNumber}，gas ${receipt.gasUsed}`);
  console.log(`  紀錄檔    ${file}`);
  if (explorerUrl) console.log(`  區塊瀏覽器 ${explorerUrl}`);
  else if (network.name === "mechainTestnet") console.log("  （暫時查不到 Cosmos 交易 Hash，稍後可用 EVM Hash 重查）");
}

main().catch((error) => {
  console.error("✘", error.shortMessage || error.message || error);
  process.exitCode = 1;
});
