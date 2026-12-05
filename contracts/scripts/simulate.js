// 不需要私鑰、不花任何測試幣：用 eth_call 在真實的 ME Network 上「模擬」部署，
// 確認位元組碼能在這條鏈的 EVM 上執行（例如沒有 PUSH0 問題），並估算 gas。
const { ethers, artifacts, network } = require("hardhat");
const { assertChain, formatMec } = require("./lib/me");

async function main() {
  const chainId = await assertChain();
  const { bytecode, deployedBytecode } = await artifacts.readArtifact("MemoryRegistry");
  const provider = ethers.provider;

  console.log(`網路 ${network.name}（chain ID ${chainId}），最新區塊 ${await provider.getBlockNumber()}`);

  const runtime = await provider.call({ data: bytecode });
  if (runtime.toLowerCase() !== deployedBytecode.toLowerCase()) {
    throw new Error("模擬部署回傳的程式碼與編譯結果不同");
  }
  console.log(`✔ 模擬部署成功：鏈上 EVM 回傳 ${ethers.dataLength(runtime)} bytes 的合約程式碼，與編譯結果一致`);

  const gas = await provider.estimateGas({ data: bytecode });
  const { gasPrice, maxFeePerGas } = await provider.getFeeData();
  const price = maxFeePerGas ?? gasPrice;
  console.log(`✔ 預估部署 gas：${gas}`);
  console.log(`  目前 gas 價格：${gasPrice} wei；以 maxFeePerGas ${price} 計，最多約 ${formatMec(gas * price)}`);
}

main().catch((error) => {
  console.error("✘", error.shortMessage || error.message || error);
  process.exitCode = 1;
});
