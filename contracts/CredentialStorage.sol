// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {CredentialAccess} from "./CredentialAccess.sol";

/// @title CredentialTypes
/// @notice Shared data types used across the registry.
library CredentialTypes {
    /// @notice Credential lifecycle. `None` means the credential was never issued.
    enum Status {
        None,
        Active,
        Revoked
    }

    /// @notice A single on-chain credential record.
    /// @dev Only hashes are stored on-chain; no names, grades or student IDs.
    ///      Fields are ordered to pack into 3 storage slots.
    struct Credential {
        address issuer;     // university address that issued it
        uint64 issuedAt;    // issuance timestamp
        Status status;      // Active or Revoked
        uint64 expiresAt;   // 0 = never expires
        uint64 revokedAt;   // 0 = not revoked
        bytes32 holderHash; // keccak256(studentId, salt), computed off-chain
    }
}

/// @title ICredentialRegistry
/// @notice Public interface of the registry: functions, events and errors.
/// @dev Role management (addIssuer, removeIssuer, isIssuer) is in CredentialAccess.
interface ICredentialRegistry {
    // Events
    event CredentialIssued(
        bytes32 indexed credentialHash,
        address indexed issuer,
        bytes32 indexed holderHash,
        uint64 expiresAt
    );
    event CredentialRevoked(bytes32 indexed credentialHash, address indexed revokedBy, string reason);

    // Custom errors (cheaper than revert strings)
    error NotImplemented();
    error InvalidHash();
    error InvalidExpiry();
    error CredentialAlreadyExists(bytes32 credentialHash);
    error CredentialNotFound(bytes32 credentialHash);
    error CredentialAlreadyRevoked(bytes32 credentialHash);
    error NotAuthorizedToRevoke(address caller, bytes32 credentialHash);

    // Issuance
    function issueCredential(bytes32 credentialHash, bytes32 holderHash, uint64 expiresAt) external;

    // Verification and revocation
    function revokeCredential(bytes32 credentialHash, string calldata reason) external;
    function verifyCredential(bytes32 credentialHash)
        external
        view
        returns (bool valid, CredentialTypes.Status status, address issuer, uint64 issuedAt);
    function verifyHolder(bytes32 credentialHash, bytes32 holderHash) external view returns (bool);
    function getCredential(bytes32 credentialHash) external view returns (CredentialTypes.Credential memory);
}

/// @title CredentialStorage
/// @notice Holds all registry state in one place so modules share a single layout.
/// @dev Inherits CredentialAccess for the onlyAdmin and onlyIssuer modifiers.
abstract contract CredentialStorage is CredentialAccess, ICredentialRegistry {
    /// @dev credentialHash => credential record
    mapping(bytes32 => CredentialTypes.Credential) internal _credentials;

    uint256 public totalIssued;
    uint256 public totalRevoked;
}

