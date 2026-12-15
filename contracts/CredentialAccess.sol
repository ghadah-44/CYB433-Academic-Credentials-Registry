// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";

contract CredentialAccess is AccessControl {

bytes32 public constant ISSUER_ROLE =
    keccak256("ISSUER_ROLE");

event IssuerAdded(address indexed issuer);
event IssuerRemoved(address indexed issuer);

modifier onlyAdmin() {
    require(
        hasRole(DEFAULT_ADMIN_ROLE, msg.sender),
        "Only Admin can perform this action"
    );
    _;
}

modifier onlyIssuer() {
    require(
        hasRole(ISSUER_ROLE, msg.sender),
        "Only Issuer can perform this action"
    );
    _;
}

constructor() {
    _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
}

function addIssuer(address issuer) external onlyAdmin {
    require(issuer != address(0), "Invalid issuer address");

    // Gas: OpenZeppelin's _grantRole already checks hasRole() internally and returns false
    // if the account had the role. Using that result avoids reading the same storage slot twice.
    // Same behaviour as before: reverts with "Already an issuer" if the role was already held.
    require(_grantRole(ISSUER_ROLE, issuer), "Already an issuer");

    emit IssuerAdded(issuer);
}

function removeIssuer(address issuer) external onlyAdmin {
    // Gas: same idea, _revokeRole returns false when the account did not hold the role.
    require(_revokeRole(ISSUER_ROLE, issuer), "Not an issuer");

    emit IssuerRemoved(issuer);
}

function isIssuer(address account)
    external
    view
    returns (bool)
{
    return hasRole(ISSUER_ROLE, account);
}

// Prevent direct granting of Issuer role
function grantRole(bytes32 role, address account)
    public
    override
{
    require(
        role != ISSUER_ROLE,
        "Use addIssuer instead"
    );

    super.grantRole(role, account);
}

// Prevent direct revocation of Issuer role
function revokeRole(bytes32 role, address account)
    public
    override
{
    require(
        role != ISSUER_ROLE,
        "Use removeIssuer instead"
    );

    super.revokeRole(role, account);
}

// Prevent Issuers from bypassing the removal function
function renounceRole(bytes32 role, address callerConfirmation)
    public
    override
{
    require(
        role != ISSUER_ROLE,
        "Contact Admin to remove Issuer role"
    );

    super.renounceRole(role, callerConfirmation);
}
}