const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

// ============================================================================
//  - Additional issuance tests (2 tests)
// ============================================================================
const ONE_YEAR = 365 * 24 * 60 * 60;

// Off-chain hashing, same scheme as IssuanceModule:
// credentialHash = keccak256(certificate bytes || salt)
// holderHash     = keccak256(abi.encode(studentId, holderSalt))
const certHash = (text, salt) =>
  ethers.solidityPackedKeccak256(["bytes", "bytes32"], [ethers.toUtf8Bytes(text), salt]);
const holderHashOf = (studentId, salt) =>
  ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["string", "bytes32"], [studentId, salt]));

async function deployFixture() {
  const [admin, issuerA, issuerB] = await ethers.getSigners();
  const Registry = await ethers.getContractFactory("CredentialRegistry");
  const registry = await Registry.deploy();
  await registry.connect(admin).addIssuer(issuerA.address);
  await registry.connect(admin).addIssuer(issuerB.address);

  const studentId = "4412345";
  const holderSalt = ethers.id("holder-salt-5");
  const hash = certHash("BSc Cybersecurity - certificate #2026-0050", ethers.id("cert-salt-5"));
  const holder = holderHashOf(studentId, holderSalt);
  return { registry, admin, issuerA, issuerB, studentId, holderSalt, hash, holder };
}

describe("Student 5 - Additional issuance tests", function () {
  it("1. stores the exact record and links the holder only through the salted hash", async function () {
    const { registry, issuerA, studentId, hash, holder } = await loadFixture(deployFixture);
    const expiry = (await time.latest()) + ONE_YEAR;

    const tx = await registry.connect(issuerA).issueCredential(hash, holder, expiry);
    const block = await ethers.provider.getBlock((await tx.wait()).blockNumber);

    const rec = await registry.getCredential(hash);
    expect(rec.issuer).to.equal(issuerA.address);
    expect(rec.issuedAt).to.equal(BigInt(block.timestamp));
    expect(rec.status).to.equal(1n); // Status.Active
    expect(rec.expiresAt).to.equal(BigInt(expiry));
    expect(rec.revokedAt).to.equal(0n);
    expect(rec.holderHash).to.equal(holder);

    // Only the true holder (ID + correct salt) matches
    expect(await registry.verifyHolder(hash, holder)).to.equal(true);
    const wrongSalt = holderHashOf(studentId, ethers.id("guessed-salt"));
    expect(await registry.verifyHolder(hash, wrongSalt)).to.equal(false);
    // Hashing the ID without the salt does not match (guessing IDs fails)
    const noSalt = ethers.keccak256(ethers.toUtf8Bytes(studentId));
    expect(await registry.verifyHolder(hash, noSalt)).to.equal(false);
  });

  it("2. blocks re-issuing a revoked hash and issuing by a removed issuer", async function () {
    const { registry, admin, issuerA, issuerB, hash, holder } = await loadFixture(deployFixture);
    await registry.connect(issuerA).issueCredential(hash, holder, 0);
    await registry.connect(issuerA).revokeCredential(hash, "Issued in error");

    // A revoked hash stays taken, for the same issuer and for any other issuer
    await expect(registry.connect(issuerA).issueCredential(hash, holder, 0))
      .to.be.revertedWithCustomError(registry, "CredentialAlreadyExists").withArgs(hash);
    await expect(registry.connect(issuerB).issueCredential(hash, holder, 0))
      .to.be.revertedWithCustomError(registry, "CredentialAlreadyExists").withArgs(hash);
    expect(await registry.totalIssued()).to.equal(1n);

    // Once the admin removes an issuer, that account can no longer issue
    await registry.connect(admin).removeIssuer(issuerA.address);
    const newHash = certHash("BSc certificate #2026-0051", ethers.id("cert-salt-6"));
    await expect(registry.connect(issuerA).issueCredential(newHash, holder, 0))
      .to.be.revertedWith("Only Issuer can perform this action");
  });
});