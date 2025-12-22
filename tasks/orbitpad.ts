import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("task:contracts", "Prints OrbitPad and OrbitCoin addresses").setAction(async function (_args: TaskArguments, hre) {
  const padDeployment = await hre.deployments.get("OrbitPad");
  const tokenDeployment = await hre.deployments.get("OrbitCoin");

  console.log(`OrbitPad:  ${padDeployment.address}`);
  console.log(`OrbitCoin: ${tokenDeployment.address}`);
});

task("task:configure", "Updates fundraiser settings")
  .addParam("name", "Fundraiser name")
  .addParam("target", "Target amount in ETH")
  .addParam("deadline", "Deadline timestamp (seconds, 0 for none)")
  .setAction(async function (args: TaskArguments, hre) {
    const { ethers, deployments } = hre;
    const padDeployment = await deployments.get("OrbitPad");
    const [signer] = await ethers.getSigners();

    const targetWei = ethers.parseEther(args.target);

    const orbitPad = await ethers.getContractAt("OrbitPad", padDeployment.address);
    const tx = await orbitPad.connect(signer).updateFundraiser(args.name, targetWei, BigInt(args.deadline));
    console.log(`Updating fundraiser... tx: ${tx.hash}`);
    await tx.wait();
    console.log("Fundraiser updated");
  });

task("task:contribute", "Makes an encrypted contribution (value argument is in ETH)")
  .addParam("value", "Contribution amount in ETH")
  .setAction(async function (args: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const padDeployment = await deployments.get("OrbitPad");
    const [signer] = await ethers.getSigners();

    const valueWei = ethers.parseEther(args.value);
    const orbitPad = await ethers.getContractAt("OrbitPad", padDeployment.address);

    const encryptedInput = await fhevm
      .createEncryptedInput(padDeployment.address, signer.address)
      .add128(valueWei)
      .encrypt();

    const tx = await orbitPad
      .connect(signer)
      .contribute(encryptedInput.handles[0], encryptedInput.inputProof, { value: valueWei });

    console.log(`Contributing ${args.value} ETH... tx: ${tx.hash}`);
    await tx.wait();
    console.log("Contribution confirmed");
  });

task("task:decrypt-total", "Decrypts total amount raised")
  .addOptionalParam("address", "Optionally override OrbitPad address")
  .setAction(async function (args: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const padDeployment = args.address ? { address: args.address } : await deployments.get("OrbitPad");
    const [signer] = await ethers.getSigners();

    const orbitPad = await ethers.getContractAt("OrbitPad", padDeployment.address);
    const encryptedTotal = await orbitPad.totalEncryptedRaised();

    const clearTotal = await fhevm.userDecryptEuint(
      FhevmType.euint128,
      encryptedTotal,
      padDeployment.address,
      signer,
    );

    console.log(`Encrypted total: ${encryptedTotal}`);
    console.log(`Clear total (wei): ${clearTotal.toString()}`);
  });
