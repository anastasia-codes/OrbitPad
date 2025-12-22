import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Contract, ethers } from 'ethers';
import { formatEther } from 'viem';
import { useAccount, useReadContract } from 'wagmi';

import { ORBIT_COIN_ABI, ORBIT_COIN_ADDRESS, ORBIT_PAD_ABI, ORBIT_PAD_ADDRESS } from '../config/contracts';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { Header } from './Header';
import '../styles/OrbitPad.css';

type FundraiserDetails = [
  {
    name: string;
    targetWei: bigint;
    deadline: bigint;
  },
  boolean,
  bigint,
];

function formatDateLabel(deadline?: bigint) {
  if (!deadline || deadline === 0n) return 'No deadline set';
  const date = new Date(Number(deadline) * 1000);
  return date.toLocaleString();
}

export function OrbitPadApp() {
  const { address, isConnected } = useAccount();
  const signer = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const { data: fundraiserAddress } = useReadContract({
    address: ORBIT_PAD_ADDRESS,
    abi: ORBIT_PAD_ABI,
    functionName: 'fundraiser',
  });

  const { data: fundraiserDetails } = useReadContract({
    address: ORBIT_PAD_ADDRESS,
    abi: ORBIT_PAD_ABI,
    functionName: 'getFundraiserDetails',
  }) as { data?: FundraiserDetails };

  const { data: contributors } = useReadContract({
    address: ORBIT_PAD_ADDRESS,
    abi: ORBIT_PAD_ABI,
    functionName: 'listContributors',
  });

  const { data: encryptedTotal } = useReadContract({
    address: ORBIT_PAD_ADDRESS,
    abi: ORBIT_PAD_ABI,
    functionName: 'totalEncryptedRaised',
  });

  const { data: totalRaisedWei } = useReadContract({
    address: ORBIT_PAD_ADDRESS,
    abi: ORBIT_PAD_ABI,
    functionName: 'totalRaisedWei',
  });

  const { data: tokensPerEth } = useReadContract({
    address: ORBIT_PAD_ADDRESS,
    abi: ORBIT_PAD_ABI,
    functionName: 'TOKENS_PER_ETH',
  });

  const { data: tokenDecimals } = useReadContract({
    address: ORBIT_PAD_ADDRESS,
    abi: ORBIT_PAD_ABI,
    functionName: 'TOKEN_DECIMALS',
  });

  const { data: contributionHandle } = useReadContract({
    address: ORBIT_PAD_ADDRESS,
    abi: ORBIT_PAD_ABI,
    functionName: 'getContribution',
    args: address ? [address] : undefined,
    query: {
      enabled: !!address,
    },
  });

  const { data: tokenBalanceHandle } = useReadContract({
    address: ORBIT_COIN_ADDRESS,
    abi: ORBIT_COIN_ABI,
    functionName: 'confidentialBalanceOf',
    args: address ? [address] : undefined,
    query: {
      enabled: !!address,
    },
  });

  const [contributionInput, setContributionInput] = useState('0.25');
  const [newName, setNewName] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [seededForm, setSeededForm] = useState(false);

  const [txStatus, setTxStatus] = useState<string | null>(null);
  const [decryptStatus, setDecryptStatus] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [myContributionValue, setMyContributionValue] = useState<string | null>(null);
  const [myOrbitBalance, setMyOrbitBalance] = useState<string | null>(null);
  const [totalDecrypted, setTotalDecrypted] = useState<string | null>(null);

  const fundraiserName = fundraiserDetails?.[0]?.name ?? 'OrbitPad Raise';
  const targetWei = fundraiserDetails?.[0]?.targetWei ?? 0n;
  const deadline = fundraiserDetails?.[0]?.deadline ?? 0n;
  const isClosed = fundraiserDetails?.[1] ?? false;
  const raisedWei = totalRaisedWei ?? fundraiserDetails?.[2] ?? 0n;

  const isFundraiser =
    address &&
    fundraiserAddress &&
    address.toLowerCase() === (fundraiserAddress as string).toLowerCase();

  const progress = useMemo(() => {
    if (!targetWei || targetWei === 0n) return 0;
    return Number((raisedWei * 10000n) / targetWei) / 100;
  }, [raisedWei, targetWei]);

  useEffect(() => {
    if (fundraiserDetails && !seededForm) {
      setNewName(fundraiserDetails[0].name);
      setNewTarget(formatEther(fundraiserDetails[0].targetWei));
      if (fundraiserDetails[0].deadline && fundraiserDetails[0].deadline !== 0n) {
        const iso = new Date(Number(fundraiserDetails[0].deadline) * 1000)
          .toISOString()
          .slice(0, 16);
        setNewDeadline(iso);
      }
      setSeededForm(true);
    }
  }, [fundraiserDetails, seededForm]);

  const rewardPreview = useMemo(() => {
    if (!tokensPerEth || !tokenDecimals) return '100000 ORBIT';
    try {
      const valueWei = ethers.parseEther(contributionInput || '0');
      const raw =
        (valueWei * BigInt(tokensPerEth)) * BigInt(tokenDecimals) / ethers.parseEther('1');
      const formatted = ethers.formatUnits(raw, Number(tokenDecimals));
      return `${formatted} ORBIT`;
    } catch (e) {
      return '100000 ORBIT';
    }
  }, [contributionInput, tokenDecimals, tokensPerEth]);

  async function resolveSigner() {
    const resolved = await signer;
    if (!resolved) {
      throw new Error('Connect your wallet to continue');
    }
    return resolved;
  }

  async function decryptHandles(pairs: { handle: string; contractAddress: string }[]) {
    if (!instance) {
      throw new Error('Encryption service not ready');
    }
    if (!address) {
      throw new Error('Connect your wallet first');
    }

    const resolvedSigner = await resolveSigner();

    const keypair = instance.generateKeypair();
    const startTimeStamp = Math.floor(Date.now() / 1000).toString();
    const durationDays = '10';
    const contractAddresses = Array.from(
      new Set(pairs.map((pair) => pair.contractAddress)),
    );

    const eip712 = instance.createEIP712(
      keypair.publicKey,
      contractAddresses,
      startTimeStamp,
      durationDays,
    );

    const signature = await resolvedSigner.signTypedData(
      eip712.domain,
      {
        UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification,
      },
      eip712.message,
    );

    return instance.userDecrypt(
      pairs,
      keypair.privateKey,
      keypair.publicKey,
      signature.replace('0x', ''),
      contractAddresses,
      address,
      startTimeStamp,
      durationDays,
    );
  }

  async function contribute(event: FormEvent) {
    event.preventDefault();
    setTxStatus(null);
    setIsSending(true);

    try {
      if (!instance) {
        throw new Error('Encryption service not ready');
      }
      if (!address) {
        throw new Error('Connect your wallet to contribute');
      }

      const resolvedSigner = await resolveSigner();
      const weiValue = ethers.parseEther(contributionInput || '0');
      const buffer = instance.createEncryptedInput(ORBIT_PAD_ADDRESS, address);
      buffer.add128(weiValue);
      const encryptedInput = await buffer.encrypt();

      const contract = new Contract(ORBIT_PAD_ADDRESS, ORBIT_PAD_ABI, resolvedSigner);
      const tx = await contract.contribute(
        encryptedInput.handles[0],
        encryptedInput.inputProof,
        { value: weiValue },
      );
      setTxStatus('Contribution submitted, waiting for confirmation...');
      await tx.wait();
      setTxStatus('Contribution confirmed on-chain');
    } catch (error) {
      setTxStatus(error instanceof Error ? error.message : 'Contribution failed');
    } finally {
      setIsSending(false);
    }
  }

  async function updateFundraiser(event: FormEvent) {
    event.preventDefault();
    setIsUpdating(true);
    setTxStatus(null);

    try {
      const resolvedSigner = await resolveSigner();
      const nameToUse = newName.trim() || fundraiserName;
      const targetToUse = newTarget.trim()
        ? ethers.parseEther(newTarget)
        : targetWei;
      const deadlineSeconds = newDeadline.trim()
        ? BigInt(Math.floor(new Date(newDeadline).getTime() / 1000))
        : deadline;

      const contract = new Contract(ORBIT_PAD_ADDRESS, ORBIT_PAD_ABI, resolvedSigner);
      const tx = await contract.updateFundraiser(nameToUse, targetToUse, deadlineSeconds);
      setTxStatus('Updating fundraiser settings...');
      await tx.wait();
      setTxStatus('Fundraiser details saved');
    } catch (error) {
      setTxStatus(error instanceof Error ? error.message : 'Update failed');
    } finally {
      setIsUpdating(false);
    }
  }

  async function decryptMyContribution() {
    if (!contributionHandle) {
      setDecryptStatus('No contribution to decrypt yet');
      return;
    }
    setIsDecrypting(true);
    setDecryptStatus('Decrypting your encrypted contribution...');

    try {
      const result = await decryptHandles([
        { handle: contributionHandle as string, contractAddress: ORBIT_PAD_ADDRESS },
      ]);
      const clear = result[contributionHandle as string];
      if (clear !== undefined) {
        setMyContributionValue(formatEther(BigInt(clear)));
        setDecryptStatus('Contribution decrypted with Zama');
      }
    } catch (error) {
      setDecryptStatus(error instanceof Error ? error.message : 'Unable to decrypt contribution');
    } finally {
      setIsDecrypting(false);
    }
  }

  async function decryptOrbitBalance() {
    if (!tokenBalanceHandle) {
      setDecryptStatus('No OrbitCoin balance to decrypt yet');
      return;
    }
    setIsDecrypting(true);
    setDecryptStatus('Decrypting OrbitCoin balance...');

    try {
      const result = await decryptHandles([
        { handle: tokenBalanceHandle as string, contractAddress: ORBIT_COIN_ADDRESS },
      ]);
      const clear = result[tokenBalanceHandle as string];
      if (clear !== undefined && tokenDecimals) {
        const formatted = ethers.formatUnits(BigInt(clear), Number(tokenDecimals));
        setMyOrbitBalance(`${formatted} ORBIT`);
        setDecryptStatus('Balance decrypted with Zama');
      }
    } catch (error) {
      setDecryptStatus(error instanceof Error ? error.message : 'Unable to decrypt balance');
    } finally {
      setIsDecrypting(false);
    }
  }

  async function decryptTotalRaised() {
    if (!encryptedTotal) {
      setDecryptStatus('No contributions to decrypt yet');
      return;
    }
    if (!isFundraiser) {
      setDecryptStatus('Only the fundraiser can decrypt the aggregate total');
      return;
    }
    setIsDecrypting(true);
    setDecryptStatus('Decrypting total raised...');

    try {
      const result = await decryptHandles([
        { handle: encryptedTotal as string, contractAddress: ORBIT_PAD_ADDRESS },
      ]);
      const clear = result[encryptedTotal as string];
      if (clear !== undefined) {
        setTotalDecrypted(formatEther(BigInt(clear)));
        setDecryptStatus('Total decrypted for fundraiser');
      }
    } catch (error) {
      setDecryptStatus(error instanceof Error ? error.message : 'Unable to decrypt total');
    } finally {
      setIsDecrypting(false);
    }
  }

  return (
    <div className="app-shell">
      <Header />
      <main className="content">
        <section className="hero-panel">
          <div>
            <p className="eyebrow">OrbitPad Crowdfund</p>
            <h2 className="title">{fundraiserName}</h2>
            <p className="subtitle">
              Collect ETH with fully homomorphic encryption. Every 1 ETH mints 100,000 OrbitCoin
              tokens for supporters while keeping contribution amounts confidential.
            </p>

            <div className="stats-grid">
              <div className="stat-card">
                <p className="label">Raised</p>
                <h3>{Number(formatEther(raisedWei)).toLocaleString(undefined, { maximumFractionDigits: 4 })} ETH</h3>
                <p className="muted">Clear text counter for progress UI</p>
              </div>
              <div className="stat-card">
                <p className="label">Target</p>
                <h3>{Number(formatEther(targetWei)).toLocaleString(undefined, { maximumFractionDigits: 4 })} ETH</h3>
                <p className="muted">{formatDateLabel(deadline)}</p>
              </div>
              <div className="stat-card">
                <p className="label">Contributors</p>
                <h3>{contributors?.length ?? 0}</h3>
                <p className="muted">Encrypted tallies stored on-chain</p>
              </div>
            </div>

            <div className="progress-track">
              <div className="progress-bar" style={{ width: `${Math.min(progress, 100)}%` }} />
            </div>
            <div className="progress-caption">
              <span>{progress.toFixed(1)}% to goal</span>
              <span>{isClosed ? 'Fundraiser closed' : 'Open for contributions'}</span>
            </div>
          </div>
          <div className="pill-box">
            <p className="pill-label">Reward ratio</p>
            <p className="pill-value">1 ETH → 100,000 ORBIT</p>
            <p className="muted small">OrbitPad mints encrypted rewards automatically</p>
          </div>
        </section>

        <div className="panel-grid">
          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Contribute</p>
                <h3>Send encrypted ETH</h3>
              </div>
              <span className="pill">Reward preview: {rewardPreview}</span>
            </div>

            <form className="form-grid" onSubmit={contribute}>
              <label className="input-label">
                Amount (ETH)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={contributionInput}
                  onChange={(e) => setContributionInput(e.target.value)}
                  className="input"
                />
              </label>

              <button
                type="submit"
                className="primary-button"
                disabled={!isConnected || isSending || isClosed || zamaLoading}
              >
                {isSending ? 'Submitting...' : 'Encrypt & Contribute'}
              </button>
            </form>

            <p className="muted">
              Funds are recorded as euint128 values via Zama, and OrbitCoin rewards are minted with
              confidential balances.
            </p>

            {txStatus && <div className="callout info">{txStatus}</div>}
            {zamaError && <div className="callout warn">{zamaError}</div>}
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Decrypt</p>
                <h3>Your encrypted data</h3>
              </div>
              <span className="pill muted">
                {zamaLoading ? 'Loading Zama SDK...' : 'Ready for user decryption'}
              </span>
            </div>

            <div className="decrypt-grid">
              <div className="decrypt-card">
                <p className="label">My contribution</p>
                <h3>{myContributionValue ? `${myContributionValue} ETH` : 'Encrypted'}</h3>
                <button
                  className="ghost-button"
                  onClick={decryptMyContribution}
                  disabled={isDecrypting || !isConnected}
                >
                  {isDecrypting ? 'Decrypting...' : 'Decrypt contribution'}
                </button>
              </div>
              <div className="decrypt-card">
                <p className="label">My OrbitCoin</p>
                <h3>{myOrbitBalance ?? 'Encrypted'}</h3>
                <button
                  className="ghost-button"
                  onClick={decryptOrbitBalance}
                  disabled={isDecrypting || !isConnected}
                >
                  {isDecrypting ? 'Decrypting...' : 'Decrypt balance'}
                </button>
              </div>
              <div className="decrypt-card">
                <p className="label">Total raised (encrypted)</p>
                <h3>{totalDecrypted ? `${totalDecrypted} ETH` : 'Hidden'}</h3>
                <button
                  className="ghost-button"
                  onClick={decryptTotalRaised}
                  disabled={isDecrypting || !isConnected}
                >
                  {isDecrypting ? 'Decrypting...' : 'Fundraiser decrypt'}
                </button>
              </div>
            </div>

            {decryptStatus && <div className="callout info">{decryptStatus}</div>}
          </section>
        </div>

        <div className="panel-grid">
          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Supporters</p>
                <h3>Contributor roster</h3>
              </div>
              <span className="pill muted">Handles stay confidential</span>
            </div>
            <div className="chip-row">
              {(contributors as string[] | undefined)?.map((contributor) => (
                <span key={contributor} className="chip">
                  {contributor.slice(0, 6)}…{contributor.slice(-4)}
                </span>
              ))}
              {contributors && (contributors as string[]).length === 0 && (
                <span className="muted">No contributors yet</span>
              )}
            </div>
          </section>

          {isFundraiser && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <p className="eyebrow">Fundraiser controls</p>
                  <h3>Update details</h3>
                </div>
                <span className="pill muted">Owner only</span>
              </div>

              <form className="form-grid" onSubmit={updateFundraiser}>
                <label className="input-label">
                  Title
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="input"
                  />
                </label>
                <label className="input-label">
                  Target (ETH)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={newTarget}
                    onChange={(e) => setNewTarget(e.target.value)}
                    className="input"
                  />
                </label>
                <label className="input-label">
                  Deadline
                  <input
                    type="datetime-local"
                    value={newDeadline}
                    onChange={(e) => setNewDeadline(e.target.value)}
                    className="input"
                  />
                </label>

                <button className="primary-button" type="submit" disabled={isUpdating}>
                  {isUpdating ? 'Saving...' : 'Save fundraiser'}
                </button>
              </form>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
