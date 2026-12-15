require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const {
  SEPOLIA_RPC_URL,
  PRIVATE_KEY,          // admin / deployer wallet
  ISSUER_PRIVATE_KEY,   // second wallet, used as the accredited issuer
  ETHERSCAN_API_KEY,
} = process.env;

// Accept keys with or without the 0x prefix
const normalize = (k) => (k.startsWith("0x") ? k : `0x${k}`);
const accounts = [PRIVATE_KEY, ISSUER_PRIVATE_KEY].filter(Boolean).map(normalize);

module.exports = {
  solidity: {
    version: "0.8.20",
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    hardhat: {},
    sepolia: {
      url: SEPOLIA_RPC_URL || "",
      accounts,
    },
  },
  etherscan: { apiKey: ETHERSCAN_API_KEY || "" },
  gasReporter: { enabled: process.env.REPORT_GAS === "true" },
};