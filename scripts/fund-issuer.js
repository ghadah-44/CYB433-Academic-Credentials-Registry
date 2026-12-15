const hre = require("hardhat");

async function main() {
  const { ethers } = hre;
  const [admin, issuer] = await ethers.getSigners();
  const tx = await admin.sendTransaction({
    to: issuer.address,
    value: ethers.parseEther("0.01"),
  });
  console.log("tx:", tx.hash);
  await tx.wait();
  console.log("Issuer funded");
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
