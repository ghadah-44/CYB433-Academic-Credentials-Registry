# Task 6 | Academic Credentials Registry

## Pre-deployment review

Both Slither runs completed successfully across 12 contracts and interfaces with 102 detectors. Each returned **0 High, 0 Medium, 2 Low and 4 Informational** results. No High or Medium remediation was required. The final scan repeats the initial analysis on unchanged Solidity sources after adding the issuance cutoff and unauthorized issuance tests. The six warnings remain open with the rationale below. This result does not certify the registry for production.

| Finding | Severity | Location | Fix applied or reason for retaining | Initial → final |
|---|---|---|---|---|
| T1 · Issuance time | Low | IssuanceModule.sol L28 | Kept the future-only check. Zero means no expiry. The transaction block determines the cutoff, so clients should allow for inclusion delay. Added a test rejecting equality. | Present → retained |
| T2 · Verification time | Low | VerificationModule.sol L34–35 | Kept strict comparison. Validity ends at the expiry second. Block time is adequate for academic terms, with some uncertainty near the boundary. Tested one second before and exactly at expiry. | Present → retained |
| P1 · Mixed pragmas | Informational | Five local sources and OpenZeppelin interfaces IAccessControl L4 and IERC165 L4 | The ranges overlap at 0.8.20. Hardhat selects one compiler for this build. Kept upstream files intact and recorded the lockfile checksum. | Present → retained |
| V1 · ^0.8.20 | Informational | Local contracts L2 and OpenZeppelin AccessControl, Context, ERC165 L4 | Retained for the course build. The three listed compiler issues concern Yul verbatim, custom optimizer ordering and selector expressions with side effects. Local sources use none of those constructs and the config specifies no custom Yul sequence. Reassess compiler bugs before production. | Present → retained |
| V2 · >=0.8.4 | Informational | OpenZeppelin IAccessControl.sol L4 | The lower bound is not the selected compiler. The interface declares the API and has no executable function bodies. Kept the locked dependency. | Present → retained |
| V3 · >=0.4.16 | Informational | OpenZeppelin IERC165.sol L4 | The interface permits older compilers for compatibility. This build uses 0.8.20 throughout. No dependency edit. | Present → retained |

Compiler reference — [Solidity known bugs](https://docs.soliditylang.org/en/latest/bugs.html). The assessment covers the warnings emitted by this Slither version.

## Who can issue and withdraw a degree?

The deployer holds the default admin role. Only admins can add or remove issuers. The contract routes issuer membership through the dedicated functions. Issuance requires issuer membership and explicitly rejects accounts that also hold the admin role. A credential hash can be issued only once, even after revocation.

An admin or the original issuer can revoke a record. VerificationModule.sol L55–59 checks this inside the function. The course rubric mentions modifiers, so flag this inline check to the contract owner during integration.

**Policy decision for the team.** Removing an issuer blocks future issuance and preserves previously issued degrees. The original address still has withdrawal authority over its own records. This matches the source comment. If removal must disable a compromised key, require current membership as well as original authorship for non-admin revocation and update the policy test. No such change is included.

**Privacy and verification.** Keep names, student IDs, certificate files and random per-record salts off chain. Use a fresh secret salt for each commitment and share it privately with the verifier. Hashes and events are public. Never include personal information in the free-text revocation reason. A holder match alone does not prove current validity or identity. Check the expected university address, the recomputed document and holder commitments, and the valid flag. Expired credentials can still have Active status.

## Test evidence and reproduction

Ten new cases in test/05-security.test.js cover unauthorized issuance with no state change, issuer membership controls, admin permissions, dual roles, removal, retained withdrawal authority, cross-issuer isolation, final revocation and both time boundaries. All 23 project tests passed on local Hardhat, including the 13 supplied cases. No deployment or real account was used.

Environment — Node 24.24.0, Hardhat 2.30.0, OpenZeppelin 5.6.1, Solidity 0.8.20 with 200 optimizer runs, Slither 0.11.6. Run from the project root with Python 3.12 in a virtual environment. Use a fresh output directory for each repeat.

```bash
npm ci
python -m pip install slither-analyzer==0.11.6
npx hardhat compile
mkdir -p review
slither . --json review/initial.json > review/initial.txt 2>&1
cat review/initial.txt
npx hardhat test test/05-security.test.js
npx hardhat test
# Review findings and address any High or Medium results before repeating.
slither . --json review/final.json > review/final.txt 2>&1
cat review/final.txt
```

Slither may exit nonzero for reported findings. Check the JSON success field and detector list. Both saved JSON files show success. The npm proxy configuration warning in the logs did not prevent compilation. The TXT files preserve the output, the PNGs show the saved logs, and inputs.sha256 identifies the reviewed sources and configuration. Repeat both scans and tests if teammates change the build or contracts.

## Deployment readiness

The five contracts, configuration and lockfile matched the recorded checksums. The supplied scripts/deploy.js and .env.example are blank and Hardhat only lists the local network. Before publishing, confirm the target testnet and intended deployer, who receives the default admin role. Keep secrets out of version control. Recheck the final build and verify issuer assignments after deployment.

## Academic disclosure

ChatGPT assisted with reviewing the supplied code, drafting the security tests and report, running Hardhat and Slither, and interpreting the output. The course allows AI for learning and debugging and requires disclosure. Review and explain each case, confirm permitted use of generated work with the instructor, and include an accurate disclosure in the group report.
