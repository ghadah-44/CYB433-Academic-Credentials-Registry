const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const { ethers, network } = hre;
  const [deployer] = await ethers.getSigners();
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log("Network:  ", network.name);
  console.log("Deployer: ", deployer.address);
  console.log("Balance:  ", ethers.formatEther(balance), "ETH");

  if (balance === 0n) {
    throw new Error("Deployer has no ETH. Fund it from a Sepolia faucet first.");
  }

  const Registry = await ethers.getContractFactory("CredentialRegistry");
  const registry = await Registry.deploy();
  const deployTx = registry.deploymentTransaction();
  console.log("Deployment tx hash:", deployTx.hash);

  await registry.waitForDeployment();
  const address = await registry.getAddress();
  console.log("CredentialRegistry deployed to:", address);

  // Save the address so interact.js can find it
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, `${network.name}.json`),
    JSON.stringify(
      { network: network.name, address, deployer: deployer.address, txHash: deployTx.hash },
      null,
      2
    )
  );

  console.log("\nVerify on Etherscan with:");
  console.log(`npx hardhat verify --network ${network.name} ${address}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
