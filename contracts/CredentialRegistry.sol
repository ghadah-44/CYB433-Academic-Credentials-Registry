// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {CredentialAccess} from "./CredentialAccess.sol";

// =====================================================================
// Academic Credentials Registry - architecture (Student 1).
// Everything is in this one file, in this order:
//   1. CredentialTypes      shared struct and enum
//   2. ICredentialRegistry  agreed function names, events and errors
//   3. CredentialStorage    all state variables, built on CredentialAccess (Student 2)
//   4. IssuanceModule       EMPTY SLOT for Student 3
//   5. VerificationModule   EMPTY SLOT for Student 4
//   6. CredentialRegistry   the contract that gets deployed
// =====================================================================

/// @title CredentialTypes
/// @notice Shared data types for the Academic Credentials Registry.
/// @dev OWNER: Student 1 (Architecture). Change only after agreeing with the team,
///      because every module and test depends on these shapes.
library CredentialTypes {
    /// @notice Lifecycle of a credential. `None` means "never issued".
    enum Status {
        None,
        Active,
        Revoked
    }

    /// @notice One on-chain credential record.
    /// @dev Privacy: no names, grades or student IDs are stored on-chain, only hashes.
    ///      Packed into 3 storage slots (Student 7 may optimise further):
    ///        slot 0: issuer (20 bytes) + issuedAt (8) + status (1)
    ///        slot 1: expiresAt (8) + revokedAt (8)
    ///        slot 2: holderHash (32)
    struct Credential {
        address issuer;     // university wallet that issued it
        uint64 issuedAt;    // block timestamp at issuance
        Status status;      // Active / Revoked
        uint64 expiresAt;   // 0 = never expires
        uint64 revokedAt;   // 0 = not revoked
        bytes32 holderHash; // keccak256(studentId, secretSalt), computed off-chain
    }
}


/// @title ICredentialRegistry
/// @notice The agreed API between team members. Each module implements its block;
///         tests, scripts and any frontend use only these functions and events.
/// @dev OWNER: Student 1 (Architecture). Access-control functions (addIssuer,
///      removeIssuer, isIssuer) live in CredentialAccess.sol (Student 2).
interface ICredentialRegistry {
    // ---------------- Events ----------------
    /// Student 3
    event CredentialIssued(
        bytes32 indexed credentialHash,
        address indexed issuer,
        bytes32 indexed holderHash,
        uint64 expiresAt
    );
    /// Student 4
    event CredentialRevoked(bytes32 indexed credentialHash, address indexed revokedBy, string reason);

    // ---------------- Errors (cheaper than revert strings) ----------------
    error NotImplemented(); // used only by the empty module slots, remove when they are filled
    error InvalidHash();
    error InvalidExpiry();
    error CredentialAlreadyExists(bytes32 credentialHash);
    error CredentialNotFound(bytes32 credentialHash);
    error CredentialAlreadyRevoked(bytes32 credentialHash);
    error NotAuthorizedToRevoke(address caller, bytes32 credentialHash);

    // ---------------- Issuance & privacy (Student 3) ----------------
    function issueCredential(bytes32 credentialHash, bytes32 holderHash, uint64 expiresAt) external;

    // ---------------- Verification & revocation (Student 4) ----------------
    function revokeCredential(bytes32 credentialHash, string calldata reason) external;
    function verifyCredential(bytes32 credentialHash)
        external
        view
        returns (bool valid, CredentialTypes.Status status, address issuer, uint64 issuedAt);
    function verifyHolder(bytes32 credentialHash, bytes32 holderHash) external view returns (bool);
    function getCredential(bytes32 credentialHash) external view returns (CredentialTypes.Credential memory);
}


/// @title CredentialStorage
/// @notice The ONE place where registry state lives. Modules read and write these
///         variables but never declare their own, so merging modules cannot clash
///         and the layout is easy to audit (Student 6).
/// @dev OWNER: Student 1 (Architecture). Builds on Student 2's CredentialAccess,
///      so every module gets the onlyAdmin / onlyIssuer modifiers.
abstract contract CredentialStorage is CredentialAccess, ICredentialRegistry {
    /// @dev credentialHash => credential record
    mapping(bytes32 => CredentialTypes.Credential) internal _credentials;

    uint256 public totalIssued;
    uint256 public totalRevoked;
}


/// @title IssuanceModule
/// @notice EMPTY SLOT for Student 3 (Issuance & Privacy).
/// @dev Architecture (Student 1) only fixes the function signature, the event
///      (CredentialIssued) and errors in ICredentialRegistry, and the storage in
///      CredentialStorage. Student 3 writes the logic below.
///      Agreed design :
///        - only callers passing the `onlyIssuer` modifier (Student 2)
///        - store only hashes: credentialHash = keccak256(certificate file),
///          holderHash = keccak256(studentId, secretSalt)
///        - write the record into `_credentials[credentialHash]`
///        - emit CredentialIssued
abstract contract IssuanceModule is CredentialStorage {
    function issueCredential(bytes32 credentialHash, bytes32 holderHash, uint64 expiresAt)
        external
        virtual
        override
        onlyIssuer
    {
        // TODO (Student 3): implement issuance
        credentialHash; holderHash; expiresAt; // silences unused-variable warnings until implemented
        revert NotImplemented();
    }
}


/// @title VerificationModule
/// @notice EMPTY SLOT for Student 4 (Verification & Revocation).
/// @dev Architecture (Student 1) only fixes the signatures, the event
///      (CredentialRevoked) and errors in ICredentialRegistry, and the storage in
///      CredentialStorage. Student 4 writes the logic below.
///      Agreed design :
///        - verify functions are free `view` calls anyone can make
///        - revoke: only the credential's issuer or the admin; final; emit CredentialRevoked
abstract contract VerificationModule is CredentialStorage {
    function revokeCredential(bytes32 credentialHash, string calldata reason) external virtual override {
        // TODO (Student 4): implement revocation
        credentialHash; reason;
        revert NotImplemented();
    }

    function verifyCredential(bytes32 credentialHash)
        external
        view
        virtual
        override
        returns (bool valid, CredentialTypes.Status status, address issuer, uint64 issuedAt)
    {
        // TODO (Student 4): implement verification
        credentialHash; valid; status; issuer; issuedAt;
        revert NotImplemented();
    }

    function verifyHolder(bytes32 credentialHash, bytes32 holderHash) external view virtual override returns (bool) {
        // TODO (Student 4)
        credentialHash; holderHash;
        revert NotImplemented();
    }

    function getCredential(bytes32 credentialHash)
        external
        view
        virtual
        override
        returns (CredentialTypes.Credential memory)
    {
        // TODO (Student 4)
        credentialHash;
        revert NotImplemented();
    }
}


/// @title CredentialRegistry
/// @notice Academic Credentials Registry: accredited universities issue tamper-proof
///         credential records, anyone can verify them, and issuers can revoke them.
/// @dev OWNER: Student 1 (Architecture & integration). This is the ONLY contract
///      that gets deployed. It only combines the modules; logic lives in them.
///
///      Inheritance:
///        CredentialRegistry                       (Student 1, deployed)
///          ├── IssuanceModule                     (Student 3)
///          └── VerificationModule                 (Student 4)
///                └── CredentialStorage            (Student 1, state + ICredentialRegistry)
///                      └── CredentialAccess       (Student 2, roles + modifiers)
///                            └── AccessControl    (OpenZeppelin)
///      The deployer becomes DEFAULT_ADMIN_ROLE (set in CredentialAccess).
contract CredentialRegistry is IssuanceModule, VerificationModule {
    string public constant VERSION = "1.0.0";
}
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {CredentialAccess} from "./CredentialAccess.sol";

// =====================================================================
// Academic Credentials Registry - architecture (Student 1).
// Everything is in this one file, in this order:
//   1. CredentialTypes      shared struct and enum
//   2. ICredentialRegistry  agreed function names, events and errors
//   3. CredentialStorage    all state variables, built on CredentialAccess (Student 2)
//   4. IssuanceModule       EMPTY SLOT for Student 3
//   5. VerificationModule   EMPTY SLOT for Student 4
//   6. CredentialRegistry   the contract that gets deployed
// =====================================================================

/// @title CredentialTypes
/// @notice Shared data types for the Academic Credentials Registry.
/// @dev OWNER: Student 1 (Architecture). Change only after agreeing with the team,
///      because every module and test depends on these shapes.
library CredentialTypes {
    /// @notice Lifecycle of a credential. `None` means "never issued".
    enum Status {
        None,
        Active,
        Revoked
    }

    /// @notice One on-chain credential record.
    /// @dev Privacy: no names, grades or student IDs are stored on-chain, only hashes.
    ///      Packed into 3 storage slots (Student 7 may optimise further):
    ///        slot 0: issuer (20 bytes) + issuedAt (8) + status (1)
    ///        slot 1: expiresAt (8) + revokedAt (8)
    ///        slot 2: holderHash (32)
    struct Credential {
        address issuer;     // university wallet that issued it
        uint64 issuedAt;    // block timestamp at issuance
        Status status;      // Active / Revoked
        uint64 expiresAt;   // 0 = never expires
        uint64 revokedAt;   // 0 = not revoked
        bytes32 holderHash; // keccak256(studentId, secretSalt), computed off-chain
    }
}


/// @title ICredentialRegistry
/// @notice The agreed API between team members. Each module implements its block;
///         tests, scripts and any frontend use only these functions and events.
/// @dev OWNER: Student 1 (Architecture). Access-control functions (addIssuer,
///      removeIssuer, isIssuer) live in CredentialAccess.sol (Student 2).
interface ICredentialRegistry {
    // ---------------- Events ----------------
    /// Student 3
    event CredentialIssued(
        bytes32 indexed credentialHash,
        address indexed issuer,
        bytes32 indexed holderHash,
        uint64 expiresAt
    );
    /// Student 4
    event CredentialRevoked(bytes32 indexed credentialHash, address indexed revokedBy, string reason);

    // ---------------- Errors (cheaper than revert strings) ----------------
    error NotImplemented(); // used only by the empty module slots, remove when they are filled
    error InvalidHash();
    error InvalidExpiry();
    error CredentialAlreadyExists(bytes32 credentialHash);
    error CredentialNotFound(bytes32 credentialHash);
    error CredentialAlreadyRevoked(bytes32 credentialHash);
    error NotAuthorizedToRevoke(address caller, bytes32 credentialHash);

    // ---------------- Issuance & privacy (Student 3) ----------------
    function issueCredential(bytes32 credentialHash, bytes32 holderHash, uint64 expiresAt) external;

    // ---------------- Verification & revocation (Student 4) ----------------
    function revokeCredential(bytes32 credentialHash, string calldata reason) external;
    function verifyCredential(bytes32 credentialHash)
        external
        view
        returns (bool valid, CredentialTypes.Status status, address issuer, uint64 issuedAt);
    function verifyHolder(bytes32 credentialHash, bytes32 holderHash) external view returns (bool);
    function getCredential(bytes32 credentialHash) external view returns (CredentialTypes.Credential memory);
}


/// @title CredentialStorage
/// @notice The ONE place where registry state lives. Modules read and write these
///         variables but never declare their own, so merging modules cannot clash
///         and the layout is easy to audit (Student 6).
/// @dev OWNER: Student 1 (Architecture). Builds on Student 2's CredentialAccess,
///      so every module gets the onlyAdmin / onlyIssuer modifiers.
abstract contract CredentialStorage is CredentialAccess, ICredentialRegistry {
    /// @dev credentialHash => credential record
    mapping(bytes32 => CredentialTypes.Credential) internal _credentials;

    uint256 public totalIssued;
    uint256 public totalRevoked;
}


/// @title IssuanceModule
/// @notice EMPTY SLOT for Student 3 (Issuance & Privacy).
/// @dev Architecture (Student 1) only fixes the function signature, the event
///      (CredentialIssued) and errors in ICredentialRegistry, and the storage in
///      CredentialStorage. Student 3 writes the logic below.
///      Agreed design :
///        - only callers passing the `onlyIssuer` modifier (Student 2)
///        - store only hashes: credentialHash = keccak256(certificate file),
///          holderHash = keccak256(studentId, secretSalt)
///        - write the record into `_credentials[credentialHash]`
///        - emit CredentialIssued
abstract contract IssuanceModule is CredentialStorage {
    function issueCredential(bytes32 credentialHash, bytes32 holderHash, uint64 expiresAt)
        external
        virtual
        override
        onlyIssuer
    {
        // TODO (Student 3): implement issuance
        credentialHash; holderHash; expiresAt; // silences unused-variable warnings until implemented
        revert NotImplemented();
    }
}


/// @title VerificationModule
/// @notice EMPTY SLOT for Student 4 (Verification & Revocation).
/// @dev Architecture (Student 1) only fixes the signatures, the event
///      (CredentialRevoked) and errors in ICredentialRegistry, and the storage in
///      CredentialStorage. Student 4 writes the logic below.
///      Agreed design :
///        - verify functions are free `view` calls anyone can make
///        - revoke: only the credential's issuer or the admin; final; emit CredentialRevoked
abstract contract VerificationModule is CredentialStorage {
    function revokeCredential(bytes32 credentialHash, string calldata reason) external virtual override {
        // TODO (Student 4): implement revocation
        credentialHash; reason;
        revert NotImplemented();
    }

    function verifyCredential(bytes32 credentialHash)
        external
        view
        virtual
        override
        returns (bool valid, CredentialTypes.Status status, address issuer, uint64 issuedAt)
    {
        // TODO (Student 4): implement verification
        credentialHash; valid; status; issuer; issuedAt;
        revert NotImplemented();
    }

    function verifyHolder(bytes32 credentialHash, bytes32 holderHash) external view virtual override returns (bool) {
        // TODO (Student 4)
        credentialHash; holderHash;
        revert NotImplemented();
    }

    function getCredential(bytes32 credentialHash)
        external
        view
        virtual
        override
        returns (CredentialTypes.Credential memory)
    {
        // TODO (Student 4)
        credentialHash;
        revert NotImplemented();
    }
}


/// @title CredentialRegistry
/// @notice Academic Credentials Registry: accredited universities issue tamper-proof
///         credential records, anyone can verify them, and issuers can revoke them.
/// @dev OWNER: Student 1 (Architecture & integration). This is the ONLY contract
///      that gets deployed. It only combines the modules; logic lives in them.
///
///      Inheritance:
///        CredentialRegistry                       (Student 1, deployed)
///          ├── IssuanceModule                     (Student 3)
///          └── VerificationModule                 (Student 4)
///                └── CredentialStorage            (Student 1, state + ICredentialRegistry)
///                      └── CredentialAccess       (Student 2, roles + modifiers)
///                            └── AccessControl    (OpenZeppelin)
///      The deployer becomes DEFAULT_ADMIN_ROLE (set in CredentialAccess).
contract CredentialRegistry is IssuanceModule, VerificationModule {
    string public constant VERSION = "1.0.0";
}
