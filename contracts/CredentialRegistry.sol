// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IssuanceModule} from "./IssuanceModule.sol";
import {VerificationModule} from "./VerificationModule.sol";

/// @title CredentialRegistry
/// @notice Academic Credentials Registry: accredited universities issue credentials,
///         anyone can verify them, and issuers can revoke them.
/// @dev Main deployed contract. Combines the issuance and verification modules
///      through multiple inheritance:
///        CredentialRegistry
///          ├── IssuanceModule
///          └── VerificationModule
///                └── CredentialStorage
///                      └── CredentialAccess
///                            └── AccessControl (OpenZeppelin)
///      The deployer receives DEFAULT_ADMIN_ROLE.
contract CredentialRegistry is IssuanceModule, VerificationModule {
    string public constant VERSION = "1.0.0";
}

