require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const {
  SEPOLIA_RPC_URL,
  PRIVATE_KEY,          // admin / deployer wallet
  ISSUER_PRIVATE_KEY,   // second wallet, used as the accredited issuer
  ETHERSCAN_API_KEY,
} = process.env;

// Gas reporter: off by default. Turn on with REPORT_GAS=true.
// Optionally save the table to a file with GAS_FILE=gas/gas-before.txt
const { REPORT_GAS, GAS_FILE } = process.env;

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
  gasReporter: {
    enabled: REPORT_GAS === "true",
    noColors: true,                                   // plain text in the saved .txt file
    ...(GAS_FILE ? { outputFile: GAS_FILE } : {}),    // write to a file only if GAS_FILE is set
  },
};