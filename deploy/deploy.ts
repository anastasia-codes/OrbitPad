import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, execute } = hre.deployments;

  const orbitCoin = await deploy("OrbitCoin", {
    from: deployer,
    log: true,
  });

  const orbitPad = await deploy("OrbitPad", {
    from: deployer,
    args: [orbitCoin.address, "OrbitPad", 0, 0],
    log: true,
  });

  await execute("OrbitCoin", { from: deployer, log: true }, "setMinter", orbitPad.address);

  console.log(`OrbitCoin contract: ${orbitCoin.address}`);
  console.log(`OrbitPad contract: ${orbitPad.address}`);
};
export default func;
func.id = "deploy_orbitpad"; // id required to prevent reexecution
func.tags = ["OrbitPad"];
