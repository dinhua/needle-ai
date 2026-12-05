require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const { PRIVATE_KEY, ME_EVM_RPC } = process.env;

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      // ME Network EVM 測試網實測不支援 PUSH0（Shanghai），必須用 paris。
      // 拿掉這行，部署時會出現 "invalid opcode: PUSH0"。
      evmVersion: "paris",
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    mechainTestnet: {
      // 官方 JS SDK README 所載的測試網 EVM RPC（HTTP）。Cosmos 端的 chain ID 是 mechain_400-1。
      url: ME_EVM_RPC || "http://118.175.0.249:8545",
      chainId: 400,
      accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [],
    },
  },
};
