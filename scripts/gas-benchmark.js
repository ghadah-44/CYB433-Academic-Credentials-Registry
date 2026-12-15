// Deterministic gas benchmark for the Academic Credentials Registry (Student 7).
//
// Why this exists: hardhat-gas-reporter only measures transactions, and its Min/Max/Avg
// depend on which scenarios the test-suite happens to run. This script runs every main
// function ONCE in a fixed scenario on a fresh local Hardhat network, so the numbers are
// exactly reproducible and can be compared before/after optimization.
//
// Run:  npx hardhat run scripts/gas-benchmark.js
const { ethers } = require("hardhat");

const ONE_YEAR = 365 * 24 * 60 * 60;

async function gasOf(txPromise) {
  const tx = await txPromise;
  const receipt = await tx.wait();
  return receipt.gasUsed;
}

async function main() {
  const [admin, issuer, other] = await ethers.getSigners();

  // ---- Deployment ----
  const Registry = await ethers.getContractFactory("CredentialRegistry");
  const registry = await Registry.deploy();
  const deployReceipt = await registry.deploymentTransaction().wait();
  await registry.waitForDeployment();

  const rows = [];
  rows.push(["deployment (CredentialRegistry)", deployReceipt.gasUsed]);

  // ---- Fixed inputs ----
  const hashA = ethers.keccak256(ethers.toUtf8Bytes("BENCH-CERT-A"));
  const hashB = ethers.keccak256(ethers.toUtf8Bytes("BENCH-CERT-B"));
  const hashC = ethers.keccak256(ethers.toUtf8Bytes("BENCH-CERT-C"));
  const holder = ethers.keccak256(ethers.toUtf8Bytes("BENCH-HOLDER"));
  const latest = (await ethers.provider.getBlock("latest")).timestamp;
  const expiry = latest + ONE_YEAR;

  // ---- Transactions (state-changing) ----
  rows.push(["addIssuer", await gasOf(registry.connect(admin).addIssuer(issuer.address))]);
  await registry.connect(admin).addIssuer(other.address); // second issuer, not measured

  // Warm-up (not measured): the very first issue / revoke pays ~20,000 extra gas because the
  // counters totalIssued / totalRevoked go from 0 to non-zero. Doing one of each first makes
  // every measured call start from the same, fair state.
  const hashW = ethers.keccak256(ethers.toUtf8Bytes("BENCH-CERT-WARMUP"));
  await registry.connect(issuer).issueCredential(hashW, holder, 0);
  await registry.connect(issuer).revokeCredential(hashW, "warm-up");

  rows.push(["issueCredential (no expiry)", await gasOf(registry.connect(issuer).issueCredential(hashA, holder, 0))]);
  rows.push(["issueCredential (with expiry)", await gasOf(registry.connect(issuer).issueCredential(hashB, holder, expiry))]);
  await registry.connect(issuer).issueCredential(hashC, holder, 0); // for the admin-revoke case
  rows.push(["revokeCredential (by issuer)", await gasOf(registry.connect(issuer).revokeCredential(hashA, "Issued in error"))]);
  rows.push(["revokeCredential (by admin)", await gasOf(registry.connect(admin).revokeCredential(hashC, "Issued in error"))]);
  rows.push(["removeIssuer", await gasOf(registry.connect(admin).removeIssuer(other.address))]);

  // ---- Views: gas of the function body (estimateGas on a call, includes the 21000 base) ----
  const base = 21000n;
  const view = async (name, fn) => rows.push([`${name} (view, minus 21000 base)`, (await fn()) - base]);
  await view("verifyCredential", () => registry.verifyCredential.estimateGas(hashB));
  await view("verifyHolder", () => registry.verifyHolder.estimateGas(hashB, holder));
  await view("getCredential", () => registry.getCredential.estimateGas(hashB));

  // ---- Print table ----
  const w = Math.max(...rows.map((r) => r[0].length));
  console.log("Function".padEnd(w) + "  Gas used");
  console.log("-".repeat(w) + "  --------");
  for (const [name, gas] of rows) console.log(name.padEnd(w) + "  " + gas.toString().padStart(8));
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
