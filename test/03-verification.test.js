const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const ONE_YEAR = 365 * 24 * 60 * 60;

async function deployAndIssueFixture() {
  const [admin, issuerA, issuerB, outsider] = await ethers.getSigners();
  const Registry = await ethers.getContractFactory("CredentialRegistry");
  const registry = await Registry.deploy();

  await registry.connect(admin).addIssuer(issuerA.address);
  await registry.connect(admin).addIssuer(issuerB.address);

  const credentialHash = ethers.keccak256(ethers.toUtf8Bytes("CERT-2026-0001-SALT"));
  const holderHash = ethers.keccak256(ethers.toUtf8Bytes("STUDENT-4412345-SALT"));

  await registry.connect(issuerA).issueCredential(credentialHash, holderHash, 0);

  return { registry, admin, issuerA, issuerB, outsider, credentialHash, holderHash };
}

describe("Student 4 - Credential Verification & Revocation", function () {
  it("1. verifies an active credential and returns false after expiry", async function () {
    const { registry, issuerA, credentialHash, holderHash } = await loadFixture(deployAndIssueFixture);

    const [validBefore, statusBefore, issuerAddr] = await registry.verifyCredential(credentialHash);
    expect(validBefore).to.equal(true);
    expect(statusBefore).to.equal(1n); // Status.Active
    expect(issuerAddr).to.equal(issuerA.address);

    const expiringHash = ethers.keccak256(ethers.toUtf8Bytes("CERT-2026-EXPIRING"));
    const expiry = (await time.latest()) + ONE_YEAR;
    await registry.connect(issuerA).issueCredential(expiringHash, holderHash, expiry);

    await time.increase(ONE_YEAR + 1);
    const [validAfter] = await registry.verifyCredential(expiringHash);
    expect(validAfter).to.equal(false);
  });

  it("2. revokes an active credential, updates status/counter, and emits event", async function () {
    const { registry, issuerA, credentialHash } = await loadFixture(deployAndIssueFixture);

    await expect(registry.connect(issuerA).revokeCredential(credentialHash, "Issued in error"))
      .to.emit(registry, "CredentialRevoked")
      .withArgs(credentialHash, issuerA.address, "Issued in error");

    expect(await registry.totalRevoked()).to.equal(1n);

    const [validAfterRevoke, statusAfterRevoke] = await registry.verifyCredential(credentialHash);
    expect(validAfterRevoke).to.equal(false);
    expect(statusAfterRevoke).to.equal(2n); // Status.Revoked
  });

  it("3. rejects unauthorized revocation and duplicate revocation", async function () {
    const { registry, issuerA, issuerB, outsider, credentialHash } = await loadFixture(deployAndIssueFixture);

    // Non-issuer / outsider cannot revoke
    await expect(registry.connect(outsider).revokeCredential(credentialHash, "Unauthorized"))
      .to.be.revertedWithCustomError(registry, "NotAuthorizedToRevoke");

    // Another issuer (not the original issuer and not admin) cannot revoke
    await expect(registry.connect(issuerB).revokeCredential(credentialHash, "Wrong issuer"))
      .to.be.revertedWithCustomError(registry, "NotAuthorizedToRevoke");

    // Valid revocation first
    await registry.connect(issuerA).revokeCredential(credentialHash, "Revoked once");

    // Second revocation of the same credential must fail
    await expect(registry.connect(issuerA).revokeCredential(credentialHash, "Revoked twice"))
      .to.be.revertedWithCustomError(registry, "CredentialAlreadyRevoked");
  });

  it("4. checks non-existent credential error and holder hash verification", async function () {
    const { registry, credentialHash, holderHash } = await loadFixture(deployAndIssueFixture);
    const missingHash = ethers.keccak256(ethers.toUtf8Bytes("CERT-NON-EXISTENT"));

    await expect(registry.verifyCredential(missingHash))
      .to.be.revertedWithCustomError(registry, "CredentialNotFound")
      .withArgs(missingHash);

    expect(await registry.verifyHolder(credentialHash, holderHash)).to.equal(true);
    const wrongHolder = ethers.keccak256(ethers.toUtf8Bytes("WRONG-HOLDER"));
    expect(await registry.verifyHolder(credentialHash, wrongHolder)).to.equal(false);
  });

  it("5. allows admin to revoke an active credential and increments totalRevoked", async function () {
    const { registry, admin, credentialHash } = await loadFixture(deployAndIssueFixture);

    await expect(registry.connect(admin).revokeCredential(credentialHash, "Revoked by admin"))
      .to.emit(registry, "CredentialRevoked")
      .withArgs(credentialHash, admin.address, "Revoked by admin");

    expect(await registry.totalRevoked()).to.equal(1n);
    const [validAfter] = await registry.verifyCredential(credentialHash);
    expect(validAfter).to.equal(false);
  });
});
