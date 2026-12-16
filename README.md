# Academic Credentials Registry (CYB433 Group Project, Use Case 1)

An Ethereum smart contract where accredited universities issue academic credentials, anyone can verify them, and issuers can revoke them. Only hashes are stored on-chain (no names, grades or student IDs).

## Group members

| # | Name | Student ID | Role |
|---|------|-----------|------|
| 1 | Alaa Basim Alqarafi | 4452414 | System Architecture |
| 2 | Afnan Saleh Alharbi | 4450819 | Access Control |
| 3 | Ghadah Bandar Alsuhaymi | 4455329 | Issuance and Privacy |
| 4 | Abrar Aljuhani | 4452162 | Verification and Revocation |
| 6 | Fatimah Ahmed Mohammed | 4559434 | Security Audit |
| 7 | Layan Abdulaziz Akram | 4454510 | Gas Optimization |
| 8 | Afnan Yousef Almohaimeed | 4455131 | Deployment |

Note: member 5's tasks (additional tests and coverage) were divided among the other members.

## Deployed contract (Sepolia testnet)

- Contract address: `0xfd219EB0cEdf9CB857cBC7226aaDe05a8259051F`
- Etherscan (verified): https://sepolia.etherscan.io/address/0xfd219EB0cEdf9CB857cBC7226aaDe05a8259051F#code

## Contract overview

- `CredentialRegistry` is the main contract. It inherits `IssuanceModule` and `VerificationModule`, which share `CredentialStorage` and `CredentialAccess` (OpenZeppelin `AccessControl`).
- The deployer gets `DEFAULT_ADMIN_ROLE` and accredits issuers with `addIssuer` / `removeIssuer`.
- Accredited issuers call `issueCredential`. The admin cannot issue credentials (separation of duties).
- Anyone can call `verifyCredential`, `verifyHolder` and `getCredential`.
- The original issuer or the admin can call `revokeCredential`.

## How to run

```bash
npm install
npm test            # runs the Hardhat test suite
npm run coverage    # coverage report
```

## Deploy to Sepolia

1. Copy `.env.example` to `.env` and fill in the values (never commit `.env`):

```
SEPOLIA_RPC_URL=
PRIVATE_KEY=            # admin / deployer wallet
ISSUER_PRIVATE_KEY=     # second wallet used as the issuer
ETHERSCAN_API_KEY=
```

2. Deploy, verify and run the live transactions:

```bash
npx hardhat run scripts/deploy.js --network sepolia
npx hardhat verify --network sepolia <CONTRACT_ADDRESS>
npx hardhat run scripts/interact.js --network sepolia
```

`interact.js` sends three write transactions: `addIssuer`, `issueCredential` and `revokeCredential`.

## Repository layout

```
contracts/    Solidity contracts
test/         Mocha/Chai tests
scripts/      deploy.js, interact.js
audit/        Slither reports (initial and final)
gas/          Gas reports (before and after optimization)
```

Only testnet ETH is used. Never share private keys.
