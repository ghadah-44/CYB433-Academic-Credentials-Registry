// Student 7 - Gas Measurement & Optimization
//
// Purpose of this file: prove that every gas optimization is BEHAVIOUR-PRESERVING.
// Each test pins down the exact behaviour (return values, revert reasons, events, stored
// data) of a function whose code I changed, so that if an optimization had altered the
// logic, one of these tests would fail. It also exercises code paths that the other
// test files do not reach (verifyHolder, getCredential, revocation by the admin, ...).
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const ONE_YEAR = 365 * 24 * 60 * 60;
const h = (s) => ethers.keccak256(ethers.toUtf8Bytes(s));

async function fixture() {
  const [admin, issuerA, issuerB, outsider] = await ethers.getSigners();
  const registry = await (await ethers.getContractFactory("CredentialRegistry")).deploy();
  await registry.connect(admin).addIssuer(issuerA.address);
  await registry.connect(admin).addIssuer(issuerB.address);
  return { registry, admin, issuerA, issuerB, outsider, cred: h("CERT-1"), holder: h("HOLDER-1") };
}

describe("Student 7 - optimizations keep the original behaviour", function () {
  // ---------------------------------------------------------------- addIssuer / removeIssuer
  // Optimization: require(_grantRole(...)) / require(_revokeRole(...)) instead of a separate hasRole check
  describe("addIssuer / removeIssuer (CredentialAccess)", function () {
    it("addIssuer grants the role and emits IssuerAdded", async function () {
      const { registry, admin, outsider } = await loadFixture(fixture);
      await expect(registry.connect(admin).addIssuer(outsider.address))
        .to.emit(registry, "IssuerAdded").withArgs(outsider.address);
      expect(await registry.isIssuer(outsider.address)).to.equal(true);
    });

    it("addIssuer still rejects the zero address and a duplicate issuer", async function () {
      const { registry, admin, issuerA } = await loadFixture(fixture);
      await expect(registry.connect(admin).addIssuer(ethers.ZeroAddress))
        .to.be.revertedWith("Invalid issuer address");
      await expect(registry.connect(admin).addIssuer(issuerA.address))
        .to.be.revertedWith("Already an issuer");
    });

    it("removeIssuer revokes the role, emits IssuerRemoved, and rejects non-issuers", async function () {
      const { registry, admin, issuerA, outsider } = await loadFixture(fixture);
      await expect(registry.connect(admin).removeIssuer(issuerA.address))
        .to.emit(registry, "IssuerRemoved").withArgs(issuerA.address);
      expect(await registry.isIssuer(issuerA.address)).to.equal(false);
      await expect(registry.connect(admin).removeIssuer(outsider.address))
        .to.be.revertedWith("Not an issuer");
      // removing twice must fail the second time
      await expect(registry.connect(admin).removeIssuer(issuerA.address))
        .to.be.revertedWith("Not an issuer");
    });

    it("a removed issuer can be added again, and a removed issuer can no longer issue", async function () {
      const { registry, admin, issuerA, cred, holder } = await loadFixture(fixture);
      await registry.connect(admin).removeIssuer(issuerA.address);
      await expect(registry.connect(issuerA).issueCredential(cred, holder, 0))
        .to.be.revertedWith("Only Issuer can perform this action");
      await registry.connect(admin).addIssuer(issuerA.address);
      await registry.connect(issuerA).issueCredential(cred, holder, 0);
      expect(await registry.totalIssued()).to.equal(1n);
    });

    it("only the admin can add / remove issuers", async function () {
      const { registry, issuerA, outsider } = await loadFixture(fixture);
      await expect(registry.connect(outsider).addIssuer(outsider.address))
        .to.be.revertedWith("Only Admin can perform this action");
      await expect(registry.connect(issuerA).removeIssuer(issuerA.address))
        .to.be.revertedWith("Only Admin can perform this action");
    });
  });

  // ---------------------------------------------------------------- role overrides
  describe("role management overrides (CredentialAccess)", function () {
    it("blocks revokeRole for ISSUER_ROLE but still allows it for other roles", async function () {
      const { registry, admin, issuerA, outsider } = await loadFixture(fixture);
      const ISSUER = await registry.ISSUER_ROLE();
      const ADMIN = await registry.DEFAULT_ADMIN_ROLE();
      await expect(registry.connect(admin).revokeRole(ISSUER, issuerA.address))
        .to.be.revertedWith("Use removeIssuer instead");
      // normal OpenZeppelin behaviour is kept for the admin role
      await registry.connect(admin).grantRole(ADMIN, outsider.address);
      expect(await registry.hasRole(ADMIN, outsider.address)).to.equal(true);
      await registry.connect(admin).revokeRole(ADMIN, outsider.address);
      expect(await registry.hasRole(ADMIN, outsider.address)).to.equal(false);
    });

    it("renounceRole is blocked for issuers but works for other roles", async function () {
      const { registry, admin, issuerA, outsider } = await loadFixture(fixture);
      const ISSUER = await registry.ISSUER_ROLE();
      const ADMIN = await registry.DEFAULT_ADMIN_ROLE();
      await expect(registry.connect(issuerA).renounceRole(ISSUER, issuerA.address))
        .to.be.revertedWith("Contact Admin to remove Issuer role");
      await registry.connect(admin).grantRole(ADMIN, outsider.address);
      await registry.connect(outsider).renounceRole(ADMIN, outsider.address);
      expect(await registry.hasRole(ADMIN, outsider.address)).to.equal(false);
    });
  });

  // ---------------------------------------------------------------- issueCredential
  // Optimization: `if (expiresAt != 0) c.expiresAt = expiresAt;` (skip writing zero over zero)
  describe("issueCredential: expiresAt handling", function () {
    it("no expiry -> expiresAt stays 0 (never expires)", async function () {
      const { registry, issuerA, cred, holder } = await loadFixture(fixture);
      await registry.connect(issuerA).issueCredential(cred, holder, 0);
      const c = await registry.getCredential(cred);
      expect(c.expiresAt).to.equal(0n);
      expect(c.issuer).to.equal(issuerA.address);
      expect(c.holderHash).to.equal(holder);
      expect(c.status).to.equal(1n); // Active
      expect(c.revokedAt).to.equal(0n);
    });

    it("with expiry -> expiresAt is stored exactly", async function () {
      const { registry, issuerA, cred, holder } = await loadFixture(fixture);
      const expiry = (await time.latest()) + ONE_YEAR;
      await registry.connect(issuerA).issueCredential(cred, holder, expiry);
      expect((await registry.getCredential(cred)).expiresAt).to.equal(BigInt(expiry));
    });
  });

  // ---------------------------------------------------------------- revokeCredential
  // Optimizations: status cached in a local variable; `||` short-circuit for issuer/admin check
  describe("revokeCredential", function () {
    it("the original issuer can revoke; revokedAt and status are written", async function () {
      const { registry, issuerA, cred, holder } = await loadFixture(fixture);
      await registry.connect(issuerA).issueCredential(cred, holder, 0);
      await registry.connect(issuerA).revokeCredential(cred, "reason");
      const c = await registry.getCredential(cred);
      expect(c.status).to.equal(2n); // Revoked
      expect(c.revokedAt).to.be.greaterThan(0n);
      expect(await registry.totalRevoked()).to.equal(1n);
    });

    it("the admin (who is not the issuer) can also revoke", async function () {
      const { registry, admin, issuerA, cred, holder } = await loadFixture(fixture);
      await registry.connect(issuerA).issueCredential(cred, holder, 0);
      await expect(registry.connect(admin).revokeCredential(cred, "admin action"))
        .to.emit(registry, "CredentialRevoked").withArgs(cred, admin.address, "admin action");
      const [valid, status] = await registry.verifyCredential(cred);
      expect(valid).to.equal(false);
      expect(status).to.equal(2n);
    });

    it("a different issuer and an outsider still cannot revoke", async function () {
      const { registry, issuerA, issuerB, outsider, cred, holder } = await loadFixture(fixture);
      await registry.connect(issuerA).issueCredential(cred, holder, 0);
      await expect(registry.connect(issuerB).revokeCredential(cred, "x"))
        .to.be.revertedWithCustomError(registry, "NotAuthorizedToRevoke").withArgs(issuerB.address, cred);
      await expect(registry.connect(outsider).revokeCredential(cred, "x"))
        .to.be.revertedWithCustomError(registry, "NotAuthorizedToRevoke").withArgs(outsider.address, cred);
    });

    it("rejects the zero hash, an unknown credential and a double revocation", async function () {
      const { registry, admin, issuerA, cred, holder } = await loadFixture(fixture);
      await expect(registry.connect(issuerA).revokeCredential(ethers.ZeroHash, "x"))
        .to.be.revertedWithCustomError(registry, "InvalidHash");
      await expect(registry.connect(issuerA).revokeCredential(cred, "x"))
        .to.be.revertedWithCustomError(registry, "CredentialNotFound").withArgs(cred);
      await registry.connect(issuerA).issueCredential(cred, holder, 0);
      await registry.connect(admin).revokeCredential(cred, "once");
      await expect(registry.connect(admin).revokeCredential(cred, "twice"))
        .to.be.revertedWithCustomError(registry, "CredentialAlreadyRevoked").withArgs(cred);
    });
  });

  // ---------------------------------------------------------------- view functions
  describe("verifyCredential / verifyHolder / getCredential", function () {
    it("verifyCredential: unknown and zero hashes revert", async function () {
      const { registry, cred } = await loadFixture(fixture);
      await expect(registry.verifyCredential(ethers.ZeroHash))
        .to.be.revertedWithCustomError(registry, "InvalidHash");
      await expect(registry.verifyCredential(cred))
        .to.be.revertedWithCustomError(registry, "CredentialNotFound").withArgs(cred);
    });

    it("verifyHolder: true for the right holder, false for a wrong one, reverts on bad input", async function () {
      const { registry, issuerA, cred, holder } = await loadFixture(fixture);
      await registry.connect(issuerA).issueCredential(cred, holder, 0);
      expect(await registry.verifyHolder(cred, holder)).to.equal(true);
      expect(await registry.verifyHolder(cred, h("SOMEONE-ELSE"))).to.equal(false);
      await expect(registry.verifyHolder(ethers.ZeroHash, holder))
        .to.be.revertedWithCustomError(registry, "InvalidHash");
      await expect(registry.verifyHolder(cred, ethers.ZeroHash))
        .to.be.revertedWithCustomError(registry, "InvalidHash");
      await expect(registry.verifyHolder(h("UNKNOWN"), holder))
        .to.be.revertedWithCustomError(registry, "CredentialNotFound");
    });

    it("getCredential: returns the full record, reverts on zero / unknown hash", async function () {
      const { registry, issuerA, cred, holder } = await loadFixture(fixture);
      await registry.connect(issuerA).issueCredential(cred, holder, 0);
      const c = await registry.getCredential(cred);
      expect(c.issuer).to.equal(issuerA.address);
      expect(c.holderHash).to.equal(holder);
      await expect(registry.getCredential(ethers.ZeroHash))
        .to.be.revertedWithCustomError(registry, "InvalidHash");
      await expect(registry.getCredential(h("UNKNOWN")))
        .to.be.revertedWithCustomError(registry, "CredentialNotFound");
    });
  });

  it("VERSION constant is unchanged", async function () {
    const { registry } = await loadFixture(fixture);
    expect(await registry.VERSION()).to.equal("1.0.0");
  });
});
