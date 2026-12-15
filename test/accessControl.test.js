const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("CredentialAccess - Access Control", function () {
let access;
let admin;
let issuer;
let user;

beforeEach(async function () {
[admin, issuer, user] = await ethers.getSigners();

const Access = await ethers.getContractFactory("CredentialAccess");
access = await Access.deploy();
await access.waitForDeployment();
});

// Test 1: Admin can add an Issuer
it("Should allow Admin to add an Issuer", async function () {
await access.addIssuer(issuer.address);

expect(await access.isIssuer(issuer.address)).to.equal(true);
});

// Test 2: Non-admin cannot add an Issuer
it("Should prevent non-admin users from adding an Issuer", async function () {
await expect(
access.connect(user).addIssuer(issuer.address)
).to.be.revertedWith("Only Admin can perform this action");
});

// Test 3: Admin can remove an Issuer
it("Should allow Admin to remove an Issuer", async function () {
await access.addIssuer(issuer.address);
await access.removeIssuer(issuer.address);

expect(await access.isIssuer(issuer.address)).to.equal(false);
});
it("Should prevent non-admin users from granting roles", async function () {
  const issuerRole = await access.ISSUER_ROLE();

  await expect(
    access.connect(user).grantRole(issuerRole, issuer.address)
  ).to.be.reverted;
});
it("Should prevent non-admin users from revoking roles", async function () {
  await access.addIssuer(issuer.address);

  const issuerRole = await access.ISSUER_ROLE();

  await expect(
    access.connect(user).revokeRole(issuerRole, issuer.address)
  ).to.be.reverted;
});
it("Should prevent Admin from directly granting Issuer role", async function () {
const issuerRole = await access.ISSUER_ROLE();

await expect(
    access.grantRole(issuerRole, issuer.address)
).to.be.revertedWith("Use addIssuer instead");
});

it("Should prevent Issuer from renouncing its role", async function () {
const issuerRole = await access.ISSUER_ROLE();

await access.addIssuer(issuer.address);

await expect(
    access.connect(issuer).renounceRole(
        issuerRole,
        issuer.address
    )
).to.be.revertedWith("Contact Admin to remove Issuer role");
});
it("Should prevent adding the zero address as an Issuer", async function () {
    await expect(
        access.addIssuer(ethers.ZeroAddress)
    ).to.be.revertedWith("Invalid issuer address");
});
// Test 9: Prevent adding a duplicate Issuer
it("Should prevent adding an already registered Issuer", async function () {
    await access.addIssuer(issuer.address);

    await expect(
        access.addIssuer(issuer.address)
    ).to.be.revertedWith("Already an issuer");
});

// Test 10: Prevent removing a non-Issuer
it("Should prevent removing an address that is not an Issuer", async function () {
    await expect(
        access.removeIssuer(user.address)
    ).to.be.revertedWith("Not an issuer");
});

// Test 11: isIssuer returns false for a normal user
it("Should return false for a non-Issuer", async function () {
    expect(await access.isIssuer(user.address)).to.equal(false);
});

// Test 12: Non-admin cannot remove an Issuer
it("Should prevent non-admin users from removing an Issuer", async function () {
    await access.addIssuer(issuer.address);

    await expect(
        access.connect(user).removeIssuer(issuer.address)
    ).to.be.revertedWith("Only Admin can perform this action");
});

// Test 13: Admin can grant another Admin role
it("Should allow Admin to grant DEFAULT_ADMIN_ROLE to another account", async function () {
    const adminRole = await access.DEFAULT_ADMIN_ROLE();

    await access.grantRole(adminRole, user.address);

    expect(await access.hasRole(adminRole, user.address)).to.equal(true);
});
});