import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";

import { OrbitCoin, OrbitCoin__factory, OrbitPad, OrbitPad__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture(signers: Signers) {
  const orbitCoinFactory = (await ethers.getContractFactory("OrbitCoin")) as OrbitCoin__factory;
  const orbitCoin = (await orbitCoinFactory.connect(signers.deployer).deploy()) as OrbitCoin;

  const targetWei = ethers.parseEther("10");
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60);

  const orbitPadFactory = (await ethers.getContractFactory("OrbitPad")) as OrbitPad__factory;
  const orbitPad = (await orbitPadFactory
    .connect(signers.deployer)
    .deploy(await orbitCoin.getAddress(), "Orbit Main", targetWei, deadline)) as OrbitPad;

  await orbitCoin.connect(signers.deployer).setMinter(await orbitPad.getAddress());

  return {
    orbitCoin,
    orbitPad,
    orbitPadAddress: await orbitPad.getAddress(),
    targetWei,
    deadline,
  };
}

describe("OrbitPad", function () {
  let signers: Signers;
  let orbitCoin: OrbitCoin;
  let orbitPad: OrbitPad;
  let orbitPadAddress: string;
  let targetWei: bigint;
  let deadline: bigint;

  before(async function () {
    const [deployer, alice, bob] = await ethers.getSigners();
    signers = { deployer, alice, bob };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    ({ orbitCoin, orbitPad, orbitPadAddress, targetWei, deadline } = await deployFixture(signers));
  });

  it("stores fundraiser configuration", async function () {
    const [fundraiser, closed, raisedWei] = await orbitPad.getFundraiserDetails();

    expect(fundraiser.name).to.eq("Orbit Main");
    expect(fundraiser.targetWei).to.eq(targetWei);
    expect(fundraiser.deadline).to.eq(deadline);
    expect(closed).to.eq(false);
    expect(raisedWei).to.eq(0n);
  });

  it("tracks encrypted contributions and totals", async function () {
    const contributionWei = ethers.parseEther("1");

    const encrypted = await fhevm
      .createEncryptedInput(orbitPadAddress, signers.alice.address)
      .add128(contributionWei)
      .encrypt();

    const tx = await orbitPad
      .connect(signers.alice)
      .contribute(encrypted.handles[0], encrypted.inputProof, { value: contributionWei });
    await tx.wait();

    const encryptedContribution = await orbitPad.getContribution(signers.alice.address);
    const clearContribution = await fhevm.userDecryptEuint(
      FhevmType.euint128,
      encryptedContribution,
      orbitPadAddress,
      signers.alice,
    );
    expect(clearContribution).to.eq(contributionWei);

    const encryptedTotal = await orbitPad.totalEncryptedRaised();
    const clearTotal = await fhevm.userDecryptEuint(
      FhevmType.euint128,
      encryptedTotal,
      orbitPadAddress,
      signers.alice,
    );
    expect(clearTotal).to.eq(contributionWei);
  });

  it("mints OrbitCoin rewards at the expected rate", async function () {
    const contributionWei = ethers.parseEther("0.5");

    const encrypted = await fhevm
      .createEncryptedInput(orbitPadAddress, signers.alice.address)
      .add128(contributionWei)
      .encrypt();

    const tx = await orbitPad
      .connect(signers.alice)
      .contribute(encrypted.handles[0], encrypted.inputProof, { value: contributionWei });
    await tx.wait();

    const encryptedBalance = await orbitCoin.confidentialBalanceOf(signers.alice.address);
    const clearBalance = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      encryptedBalance,
      await orbitCoin.getAddress(),
      signers.alice,
    );

    const tokensPerEth = await orbitPad.TOKENS_PER_ETH();
    const tokenDecimals = await orbitPad.TOKEN_DECIMALS();
    const expected = (contributionWei * tokensPerEth * tokenDecimals) / ethers.parseEther("1");

    expect(clearBalance).to.eq(expected);
  });

  it("lets the fundraiser close and withdraw", async function () {
    const contributionWei = ethers.parseEther("2");

    const encrypted = await fhevm
      .createEncryptedInput(orbitPadAddress, signers.bob.address)
      .add128(contributionWei)
      .encrypt();

    await orbitPad
      .connect(signers.bob)
      .contribute(encrypted.handles[0], encrypted.inputProof, { value: contributionWei });

    const contractBalanceBefore = await ethers.provider.getBalance(orbitPadAddress);
    const fundraiserBalanceBefore = await ethers.provider.getBalance(signers.deployer.address);

    const closeTx = await orbitPad.connect(signers.deployer).closeFundraiser();
    const closeReceipt = await closeTx.wait();
    const gasUsed = closeReceipt?.gasUsed ?? 0n;
    const gasPrice = closeReceipt?.effectiveGasPrice ?? 0n;
    const gasCost = gasUsed * gasPrice;
    const feePaid = closeReceipt?.fee ?? gasCost;

    const fundraiserBalanceAfter = await ethers.provider.getBalance(signers.deployer.address);
    const contractBalance = await ethers.provider.getBalance(orbitPadAddress);

    expect(contractBalanceBefore).to.eq(contributionWei);
    expect(contractBalance).to.eq(0n);
    expect(fundraiserBalanceAfter + feePaid - fundraiserBalanceBefore).to.eq(contractBalanceBefore);
  });
});
