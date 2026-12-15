// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {CredentialStorage, CredentialTypes} from "./CredentialStorage.sol";

/// @title VerificationModule
/// @notice Student 4 (Verification & Revocation).
/// @dev Inherits CredentialStorage to access `_credentials`, `totalRevoked`,
///      `ICredentialRegistry` events/errors, and `CredentialAccess` roles.
abstract contract VerificationModule is CredentialStorage {
    /// @notice Verify whether a credential exists, is not revoked, and has not expired.
    /// @param credentialHash The unique hash identifier of the credential.
    /// @return valid True if the credential is Active and not expired.
    /// @return status The current lifecycle status of the credential.
    /// @return issuer The address of the university that issued it.
    /// @return issuedAt Timestamp when the credential was issued.
    function verifyCredential(bytes32 credentialHash)
        external
        view
        virtual
        override
        returns (
            bool valid,
            CredentialTypes.Status status,
            address issuer,
            uint64 issuedAt
        )
    {
        if (credentialHash == bytes32(0)) revert InvalidHash();

        CredentialTypes.Credential storage c = _credentials[credentialHash];
        if (c.status == CredentialTypes.Status.None) revert CredentialNotFound(credentialHash);

        bool notExpired = (c.expiresAt == 0) || (block.timestamp < c.expiresAt);
        bool isValid = (c.status == CredentialTypes.Status.Active) && notExpired;

        return (isValid, c.status, c.issuer, c.issuedAt);
    }

    /// @notice Revoke an existing credential.
    /// @dev Allowed for the original issuer of the credential or an Admin.
    /// @param credentialHash The unique hash identifier of the credential.
    /// @param reason Reason for revoking the credential.
    function revokeCredential(bytes32 credentialHash, string calldata reason)
        external
        virtual
        override
    {
        if (credentialHash == bytes32(0)) revert InvalidHash();

        CredentialTypes.Credential storage c = _credentials[credentialHash];
        // Gas: read the status from storage once and reuse the local copy (a stack variable
        // costs ~3 gas, a repeated SLOAD costs at least 100).
        CredentialTypes.Status currentStatus = c.status;
        if (currentStatus == CredentialTypes.Status.None) revert CredentialNotFound(credentialHash);
        if (currentStatus == CredentialTypes.Status.Revoked) revert CredentialAlreadyRevoked(credentialHash);

        // Gas: `||` short-circuits, so the (cold, ~2,100 gas) admin-role storage lookup only
        // happens when the caller is NOT the original issuer. Same rule as before.
        if (msg.sender != c.issuer && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert NotAuthorizedToRevoke(msg.sender, credentialHash);
        }

        c.status = CredentialTypes.Status.Revoked;
        c.revokedAt = uint64(block.timestamp);

        unchecked {
            ++totalRevoked;
        }

        emit CredentialRevoked(credentialHash, msg.sender, reason);
    }

    /// @notice Verify whether a provided holderHash matches the stored holderHash.
    function verifyHolder(bytes32 credentialHash, bytes32 holderHash)
        external
        view
        virtual
        override
        returns (bool)
    {
        if (credentialHash == bytes32(0) || holderHash == bytes32(0)) revert InvalidHash();

        CredentialTypes.Credential storage c = _credentials[credentialHash];
        if (c.status == CredentialTypes.Status.None) revert CredentialNotFound(credentialHash);

        return c.holderHash == holderHash;
    }

    /// @notice Return full stored struct details for a credential.
    function getCredential(bytes32 credentialHash)
        external
        view
        virtual
        override
        returns (CredentialTypes.Credential memory)
    {
        if (credentialHash == bytes32(0)) revert InvalidHash();

        CredentialTypes.Credential storage c = _credentials[credentialHash];
        if (c.status == CredentialTypes.Status.None) revert CredentialNotFound(credentialHash);

        return c;
    }
}
