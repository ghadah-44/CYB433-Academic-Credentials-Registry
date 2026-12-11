const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

// ============================================================================
// Student 3 - Credential issuance and privacy (3 tests)
// ============================================================================
// Off-chain helpers: personal data never reaches the chain
// credentialHash = keccak256(certificate file bytes || secret salt)
// holderHash     = keccak256(abi.encode(studentId, holderSalt))
const certHash = (fileContents, salt) =>
  ethers.solidityPackedKeccak256(["bytes", "bytes32"], [ethers.toUtf8Bytes(fileContents), salt]);
const holderHashOf = (studentId, salt) =>
  ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["string", "bytes32"], [studentId, salt]));

const ONE_YEAR = 365 * 24 * 60 * 60;

// Fresh registry: the deployer is admin (Student 2's constructor) + two accredited issuers
async function deployFixture() {
  const [admin, issuerA, issuerB, verifier, outsider] = await ethers.getSigners();
  const Registry = await ethers.getContractFactory("CredentialRegistry");
  const registry = await Registry.deploy();
  await registry.connect(admin).addIssuer(issuerA.address);
  await registry.connect(admin).addIssuer(issuerB.address);

  const salt = ethers.id("graduate-secret-salt");
  const hash1 = certHash("BSc Cybersecurity - certificate #2026-0001", salt);
  const holder1 = holderHashOf("4412345", ethers.id("holder-salt"));
  return { registry, admin, issuerA, issuerB, verifier, outsider, salt, hash1, holder1 };
}

// Registry with one credential already issued by issuerA, never expires
async function issuedFixture() {
  const f = await deployFixture();
  await f.registry.connect(f.issuerA).issueCredential(f.hash1, f.holder1, 0);
  return f;
}

describe("Issuing credentials (issuer role)", function () {
  it("issuer records a credential: event, counter, and the record exists", async function () {
    const { registry, issuerA, hash1, holder1 } = await loadFixture(deployFixture);
    const expiry = (await time.latest()) + ONE_YEAR;
    await expect(registry.connect(issuerA).issueCredential(hash1, holder1, expiry))
      .to.emit(registry, "CredentialIssued").withArgs(hash1, issuerA.address, holder1, expiry);
    expect(await registry.totalIssued()).to.equal(1n);
    // the record is stored: the same hash cannot be issued again
    await expect(registry.connect(issuerA).issueCredential(hash1, holder1, 0))
      .to.be.revertedWithCustomError(registry, "CredentialAlreadyExists").withArgs(hash1);
  });

  it("rejects a duplicate hash, the public and the admin (separation of duties)", async function () {
    const { registry, admin, issuerB, outsider, hash1, holder1 } = await loadFixture(issuedFixture);
    await expect(registry.connect(issuerB).issueCredential(hash1, holder1, 0))
      .to.be.revertedWithCustomError(registry, "CredentialAlreadyExists").withArgs(hash1);
    const hash2 = certHash("BSc certificate #2026-0002", ethers.id("salt-2"));
    await expect(registry.connect(outsider).issueCredential(hash2, holder1, 0))
      .to.be.revertedWith("Only Issuer can perform this action");
    await registry.connect(admin).addIssuer(admin.address); // even if the admin gives itself the role
    await expect(registry.connect(admin).issueCredential(hash2, holder1, 0))
      .to.be.revertedWithCustomError(registry, "AdminCannotIssue");
  });

  it("rejects empty hashes and an expiry in the past", async function () {
    const { registry, issuerA, hash1, holder1 } = await loadFixture(deployFixture);
    await expect(registry.connect(issuerA).issueCredential(ethers.ZeroHash, holder1, 0))
      .to.be.revertedWithCustomError(registry, "InvalidHash");
    await expect(registry.connect(issuerA).issueCredential(hash1, ethers.ZeroHash, 0))
      .to.be.revertedWithCustomError(registry, "InvalidHash");
    const now = await time.latest();
    await expect(registry.connect(issuerA).issueCredential(hash1, holder1, now))
      .to.be.revertedWithCustomError(registry, "InvalidExpiry");
  });
}); 
