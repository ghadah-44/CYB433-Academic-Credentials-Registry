// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {CredentialStorage, CredentialTypes} from "./CredentialStorage.sol";

/// @title IssuanceModule
/// @notice Student 3 (Issuance & Privacy).
/// @dev Plugs into Student 1's architecture: inherits CredentialStorage (state + agreed
///      interface), which inherits Student 2's CredentialAccess (roles + onlyIssuer).
///      Only callers passing `onlyIssuer`; the admin never issues.
///      Stores only hashes, writes `_credentials[credentialHash]`, emits CredentialIssued.
abstract contract IssuanceModule is CredentialStorage {
    /// @notice Separation of duties: the admin accredits issuers but never issues itself.
    error AdminCannotIssue();

    /// @notice Issue a credential. Only an accredited issuer (onlyIssuer, Student 2), never the admin.
    ///         Privacy: only hashes are stored, computed off-chain with secret salts:
    ///           credentialHash = keccak256(certificate file || secret salt)
    ///           holderHash     = keccak256(studentId, holderSalt)
    function issueCredential(bytes32 credentialHash, bytes32 holderHash, uint64 expiresAt)
        external
        virtual
        override
        onlyIssuer
    {
        if (hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) revert AdminCannotIssue();
        if (credentialHash == bytes32(0) || holderHash == bytes32(0)) revert InvalidHash();
        if (expiresAt != 0 && expiresAt <= block.timestamp) revert InvalidExpiry();

        CredentialTypes.Credential storage c = _credentials[credentialHash];
        if (c.status != CredentialTypes.Status.None) revert CredentialAlreadyExists(credentialHash);

        c.issuer = msg.sender;
        c.issuedAt = uint64(block.timestamp);
        c.status = CredentialTypes.Status.Active;
        // Gas: the record is brand new (status was None), so every field is already 0.
        // Writing 0 over 0 would waste a cold slot read + a no-op SSTORE (~2,200 gas),
        // so we only write expiresAt when the credential actually expires.
        if (expiresAt != 0) c.expiresAt = expiresAt;
        c.holderHash = holderHash;
        unchecked {
            ++totalIssued; // cannot realistically overflow a uint256
        }
        emit CredentialIssued(credentialHash, msg.sender, holderHash, expiresAt);
    }
}

