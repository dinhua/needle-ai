// 顯示部署錢包的 0x / me1 地址與餘額。領水龍頭前先跑這支，拿 me1 地址。
const { ethers, network } = require("hardhat");
const { assertChain, formatMec, printFaucetHelp, requireSigner, toMeAddress } = require("./lib/me");

async function main() {
  const signer = await requireSigner();
  const chainId = await assertChain();
  const balance = await ethers.provider.getBalance(signer.address);

  console.log(`網路      ${network.name}（chain ID ${chainId}）`);
  console.log(`EVM 地址  ${signer.address}`);
  console.log(`ME 地址   ${toMeAddress(signer.address)}`);
  console.log(`餘額      ${formatMec(balance)}`);
  if (balance === 0n) printFaucetHelp(signer.address);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
