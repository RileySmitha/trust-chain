import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, log } = hre.deployments;

  const deployed = await deploy("TrustChain", {
    from: deployer,
    log: true,
  });

  log(`TrustChain contract deployed at ${deployed.address}`);
};
export default func;
func.id = "deploy_trustchain"; // id required to prevent reexecution
func.tags = ["TrustChain"];


