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
});