const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

function getAddress() {
  if (process.env.CONTRACT_ADDRESS) return process.env.CONTRACT_ADDRESS;
  const file = path.join(__dirname, "..", "deployments", `${hre.network.name}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8")).address;
  throw new Error("Set CONTRACT_ADDRESS in .env or run deploy.js first.");
}

async function send(label, txPromise) {
  const tx = await txPromise;
  console.log(`${label} -> tx: ${tx.hash}`);
  await tx.wait();
  console.log(`${label} confirmed`);
}

async function main() {
  const { ethers } = hre;
  const signers = await ethers.getSigners();
  if (signers.length < 2) {
    throw new Error("Need two wallets: set PRIVATE_KEY and ISSUER_PRIVATE_KEY in .env");
  }
  const [admin, issuer] = signers;
  const registry = await ethers.getContractAt("CredentialRegistry", getAddress(), admin);

  console.log("Contract:", await registry.getAddress());

  if (!(await registry.isIssuer(issuer.address))) {
    await send("addIssuer", registry.connect(admin).addIssuer(issuer.address));
  } else {
    console.log("Issuer already accredited, skipping addIssuer");
  }

  const credentialHash = ethers.keccak256(ethers.toUtf8Bytes(`demo-certificate-${Date.now()}`));
  const holderHash = ethers.keccak256(ethers.toUtf8Bytes(`student-demo-salt-${Date.now()}`));
  await send("issueCredential", registry.connect(issuer).issueCredential(credentialHash, holderHash, 0));

  const [valid, status] = await registry.verifyCredential(credentialHash);
  console.log("verifyCredential -> valid:", valid, "status:", status.toString());

  await send("revokeCredential", registry.connect(issuer).revokeCredential(credentialHash, "Demo revocation"));

  const [validAfter, statusAfter] = await registry.verifyCredential(credentialHash);
  console.log("After revoke -> valid:", validAfter, "status:", statusAfter.toString());
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});