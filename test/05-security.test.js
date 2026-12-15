const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

describe("Task 6 - Registry security", function () {
  const id = ethers.id("synthetic certificate A");
  const other = ethers.id("synthetic certificate B");
  const holder = ethers.id("synthetic holder");
  const role = ethers.id("ISSUER_ROLE");

  async function setup() {
    const [admin, university, peer, visitor] = await ethers.getSigners();
    const registry = await ethers.deployContract("CredentialRegistry");
    await registry.waitForDeployment();
    await registry.addIssuer(university.address);
    await registry.addIssuer(peer.address);
    const issuer = registry.connect(university);
    await issuer.issueCredential(id, holder, 0);
    return { registry, admin, university, issuer, peer, visitor };
  }

  it("keeps issuer membership under the dedicated admin functions", async function () {
    const { registry, university, issuer, visitor } = await loadFixture(setup);
    await expect(registry.grantRole(role, visitor.address)).to.be.revertedWith("Use addIssuer instead");
    await expect(registry.revokeRole(role, university.address)).to.be.revertedWith("Use removeIssuer instead");
    await expect(issuer.renounceRole(role, university.address))
      .to.be.revertedWith("Contact Admin to remove Issuer role");
    expect(await registry.isIssuer(visitor.address)).to.equal(false);
    expect(await registry.isIssuer(university.address)).to.equal(true);
  });

  it("denies admin privileges to an ordinary issuer", async function () {
    const { issuer, university } = await loadFixture(setup);
    const adminRole = await issuer.DEFAULT_ADMIN_ROLE();
    await expect(issuer.grantRole(adminRole, university.address))
      .to.be.revertedWithCustomError(issuer, "AccessControlUnauthorizedAccount")
      .withArgs(university.address, adminRole);
    expect(await issuer.hasRole(adminRole, university.address)).to.equal(false);
  });

  it("prevents a dual-role administrator from issuing", async function () {
    const { registry, admin } = await loadFixture(setup);
    await registry.addIssuer(admin.address);
    await expect(registry.issueCredential(other, holder, 0))
      .to.be.revertedWithCustomError(registry, "AdminCannotIssue");
    expect(await registry.totalIssued()).to.equal(1n);
  });

  it("removal stops new issuance and preserves existing validity", async function () {
    const { registry, university, issuer } = await loadFixture(setup);
    await registry.removeIssuer(university.address);
    await expect(issuer.issueCredential(other, holder, 0))
      .to.be.revertedWith("Only Issuer can perform this action");
    expect((await registry.verifyCredential(id)).valid).to.equal(true);
    expect(await registry.totalIssued()).to.equal(1n);
  });

  it("records current policy: original issuer retains revocation after removal", async function () {
    const { registry, university, issuer } = await loadFixture(setup);
    await registry.removeIssuer(university.address);
    await expect(issuer.revokeCredential(id, "Correction"))
      .to.emit(registry, "CredentialRevoked").withArgs(id, university.address, "Correction");
    expect((await registry.verifyCredential(id)).valid).to.equal(false);
  });

  it("protects the original record from a different issuer", async function () {
    const { registry, peer, university } = await loadFixture(setup);
    const second = registry.connect(peer);
    await expect(second.issueCredential(id, other, 0))
      .to.be.revertedWithCustomError(registry, "CredentialAlreadyExists").withArgs(id);
    await expect(second.revokeCredential(id, "Correction"))
      .to.be.revertedWithCustomError(registry, "NotAuthorizedToRevoke").withArgs(peer.address, id);
    const record = await registry.getCredential(id);
    expect(record.issuer).to.equal(university.address);
    expect(record.holderHash).to.equal(holder);
    expect(await registry.totalRevoked()).to.equal(0n);
  });

  it("keeps revocation final and counts it once", async function () {
    const { registry, issuer } = await loadFixture(setup);
    await registry.revokeCredential(id, "Correction");
    await expect(issuer.revokeCredential(id, "Correction"))
      .to.be.revertedWithCustomError(registry, "CredentialAlreadyRevoked").withArgs(id);
    await expect(issuer.issueCredential(id, holder, 0))
      .to.be.revertedWithCustomError(registry, "CredentialAlreadyExists").withArgs(id);
    expect(await registry.totalIssued()).to.equal(1n);
    expect(await registry.totalRevoked()).to.equal(1n);
    expect((await registry.verifyCredential(id)).valid).to.equal(false);
  });

  it("distinguishes holder matching from validity at the exact expiry second", async function () {
    const { issuer } = await loadFixture(setup);
    const end = (await time.latest()) + 60;
    await issuer.issueCredential(other, holder, end);
    await time.increaseTo(end - 1);
    expect((await issuer.verifyCredential(other)).valid).to.equal(true);
    await time.increaseTo(end);
    expect((await issuer.verifyCredential(other)).valid).to.equal(false);
    expect(await issuer.verifyHolder(other, holder)).to.equal(true);
    expect(await issuer.verifyHolder(other, id)).to.equal(false);
  });

  it("rejects issuance when expiry equals the transaction timestamp", async function () {
    const { issuer } = await loadFixture(setup);
    const end = (await time.latest()) + 60;
    await time.setNextBlockTimestamp(end);
    await expect(issuer.issueCredential(other, holder, end))
      .to.be.revertedWithCustomError(issuer, "InvalidExpiry");
    expect(await issuer.totalIssued()).to.equal(1n);
  });

  it("rejects issuance by an unregistered account and leaves no record", async function () {
    const { registry, visitor } = await loadFixture(setup);
    expect(await registry.isIssuer(visitor.address)).to.equal(false);
    const before = await registry.totalIssued();
    await expect(registry.connect(visitor).issueCredential(other, holder, 0))
      .to.be.revertedWith("Only Issuer can perform this action");
    expect(await registry.totalIssued()).to.equal(before);
    await expect(registry.getCredential(other))
      .to.be.revertedWithCustomError(registry, "CredentialNotFound").withArgs(other);
  });
});
