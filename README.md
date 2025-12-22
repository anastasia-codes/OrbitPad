# OrbitPad

OrbitPad is a privacy-first crowdfunding dApp that lets people contribute ETH while keeping the
accounting of their contribution amount encrypted on-chain. It uses Zama FHEVM to store
contributions as encrypted values, aggregates totals confidentially, and rewards supporters with
OrbitCoin, a confidential ERC-7984 token. The fundraiser can update campaign details and close the
campaign to withdraw the raised ETH.

## Project summary

OrbitPad is built for teams that want transparent fundraising progress without exposing every
supporter's exact contribution. It combines standard ETH transfers with fully homomorphic
encryption (FHE) so that contribution amounts are stored and aggregated as encrypted values. The UI
provides an encrypted-first experience with user-controlled decryption for personal data and
fundraiser-only decryption for totals.

## Problem solved

Traditional crowdfunding exposes every donation amount in the public contract state. This can
discourage participation, leak sensitive business intent, or bias social signaling. OrbitPad keeps
the accounting layer private while preserving verifiable ETH transfers and on-chain reward
distribution.

## Key features

- Encrypted contributions stored as `euint128` using Zama FHEVM
- Automatic rewards: 1 ETH mints 100,000 ORBIT (6 decimals)
- Encrypted aggregate totals with fundraiser-only decryption
- Clear-text `totalRaisedWei` for UI progress without revealing individual amounts
- Fundraiser-controlled updates to name, target, and deadline
- One-click campaign close with full ETH payout to the fundraiser
- Contributor roster tracking without revealing amounts

## Advantages

- Privacy-preserving accounting without sacrificing on-chain settlement
- Verifiable reward minting with confidential balances
- Clear fundraiser controls and deterministic reward math
- UI supports decryption workflows directly via the Zama relayer SDK
- Modular architecture: separate fundraiser and reward token contracts

## Tech stack

- Solidity 0.8.27 with Zama FHEVM
- Hardhat, hardhat-deploy, and TypeScript
- OpenZeppelin Confidential Contracts (ERC-7984) and ReentrancyGuard
- Ethers v6 for write operations
- Viem + wagmi for read operations
- React + Vite frontend with RainbowKit wallet UX
- Zama relayer SDK for user decryption

## Architecture overview

### Smart contracts

- `contracts/OrbitPad.sol`
  - Holds fundraiser configuration and ETH balance
  - Accepts encrypted contributions and validates against `msg.value`
  - Stores encrypted per-user and total contributions (`euint128`)
  - Mints OrbitCoin rewards based on ETH contributed
  - Emits events for contributions, updates, and close
- `contracts/OrbitCoin.sol`
  - Confidential ERC-7984 token with 6 decimals
  - Minting restricted to the OrbitPad contract

### Frontend

- `src/src/components/OrbitPadApp.tsx`
  - Wallet connection with RainbowKit
  - Encrypted contribution submission using Zama relayer SDK
  - Decryption of personal contribution and OrbitCoin balance
  - Fundraiser-only total decryption
  - Admin controls for fundraiser updates
- `src/src/config/contracts.ts`
  - Static contract addresses and ABIs (no frontend environment variables)

## How it works

1. The fundraiser deploys OrbitCoin and OrbitPad.
2. OrbitPad is set as the OrbitCoin minter.
3. Supporters contribute ETH by submitting an encrypted amount (FHE input proof + handle).
4. OrbitPad verifies the encrypted amount matches `msg.value` and stores it encrypted.
5. OrbitPad updates the encrypted aggregate total and the clear `totalRaisedWei` counter.
6. OrbitCoin rewards are minted to the contributor with confidential balances.
7. Supporters can decrypt their own contribution and token balance in the UI.
8. The fundraiser can decrypt the total raised and close the campaign at any time.

## Rewards math

- `TOKENS_PER_ETH = 100,000`
- `TOKEN_DECIMALS = 1e6`
- Minted amount formula:
  - `tokens = (weiAmount * TOKENS_PER_ETH * TOKEN_DECIMALS) / 1 ether`

## Setup

### Prerequisites

- Node.js 20+
- npm 7+
- A Sepolia wallet with ETH for deployment and testing

### Install dependencies

```bash
npm install
```

### Environment variables (root only)

Create a `.env` file in the project root:

```bash
INFURA_API_KEY=your_infura_project_id
PRIVATE_KEY=your_wallet_private_key
ETHERSCAN_API_KEY=optional_for_verification
```

Notes:
- Deployment uses `PRIVATE_KEY`. Do not use a mnemonic.
- The frontend does not use environment variables.

### Compile and test

```bash
npm run compile
npm run test
```

### Deploy to Sepolia

```bash
npm run deploy:sepolia
```

After deployment, copy the contract addresses and ABIs from:

- `deployments/sepolia/OrbitPad.json`
- `deployments/sepolia/OrbitCoin.json`

Then update:

- `src/src/config/contracts.ts`

### Run the frontend

```bash
cd src
npm install
npm run dev
```

Connect your wallet to Sepolia and interact with the fundraiser UI.

## Hardhat tasks

```bash
npx hardhat task:contracts --network sepolia
npx hardhat task:configure --network sepolia --name "OrbitPad" --target 5 --deadline 0
npx hardhat task:contribute --network sepolia --value 0.5
npx hardhat task:decrypt-total --network sepolia
```

## Project structure

```
contracts/        Smart contracts
deploy/           Deployment scripts
deployments/      Deployed artifacts and ABIs
tasks/            Hardhat tasks
test/             Contract tests
src/              React frontend (Vite)
docs/             Zama reference docs
```

## Security notes and limitations

- Encrypted accounting is on-chain, but ETH transfers are still standard transactions.
- The encrypted total can only be decrypted by the fundraiser via user decryption.
- This project has not been audited.
- Use testnet funds only.

## Future roadmap

- Tiered reward schedules and configurable reward ratios
- Streaming payouts or milestone-based releases
- Multi-sig or DAO-controlled fundraiser ownership
- Optional contributor allowlist and role-based access
- Additional analytics for encrypted cohort reporting
- Improved UX for encryption key management and decryption history

## License

BSD-3-Clause-Clear. See `LICENSE`.
