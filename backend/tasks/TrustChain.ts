import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("tc:address", "Prints the TrustChain address").setAction(async function (_taskArguments: TaskArguments, hre) {
  const { deployments } = hre;
  const trustchain = await deployments.get("TrustChain");
  console.log("TrustChain address is " + trustchain.address);
});

task("tc:decrypt", "Decrypt product sum and count for a productId")
  .addParam("productid", "Product id as 0x-prefixed bytes32 hex")
  .addOptionalParam("address", "Optionally specify the TrustChain contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const TrustChainDeployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("TrustChain");
    console.log(`TrustChain: ${TrustChainDeployment.address}`);

    const signers = await ethers.getSigners();
    const contract = await ethers.getContractAt("TrustChain", TrustChainDeployment.address);

    const productId = taskArguments.productid as string; // 0x...

    const encSum = await contract.getProductSum(productId);
    const encCount = await contract.getProductCount(productId);

    const clearSum = encSum === ethers.ZeroHash
      ? 0
      : await fhevm.userDecryptEuint(FhevmType.euint32, encSum, TrustChainDeployment.address, signers[0]);
    const clearCount = encCount === ethers.ZeroHash
      ? 0
      : await fhevm.userDecryptEuint(FhevmType.euint32, encCount, TrustChainDeployment.address, signers[0]);

    console.log(`sum=${clearSum}, count=${clearCount}`);
  });

task("tc:rate", "Submit initial rating")
  .addParam("productid", "Product id as 0x-prefixed bytes32 hex")
  .addParam("value", "Rating integer value (e.g., 0..100)")
  .addOptionalParam("address", "Optionally specify the TrustChain contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    const value = parseInt(taskArguments.value as string);
    if (!Number.isInteger(value)) {
      throw new Error(`Argument --value is not an integer`);
    }

    await fhevm.initializeCLIApi();

    const TrustChainDeployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("TrustChain");
    console.log(`TrustChain: ${TrustChainDeployment.address}`);

    const signers = await ethers.getSigners();
    const contract = await ethers.getContractAt("TrustChain", TrustChainDeployment.address);

    const input = await fhevm
      .createEncryptedInput(TrustChainDeployment.address, signers[0].address)
      .add32(value)
      .encrypt();

    const tx = await contract.connect(signers[0]).rate(taskArguments.productid, input.handles[0], input.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("tc:update", "Update existing rating")
  .addParam("productid", "Product id as 0x-prefixed bytes32 hex")
  .addParam("value", "New rating integer value")
  .addOptionalParam("address", "Optionally specify the TrustChain contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    const value = parseInt(taskArguments.value as string);
    if (!Number.isInteger(value)) {
      throw new Error(`Argument --value is not an integer`);
    }

    await fhevm.initializeCLIApi();

    const TrustChainDeployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("TrustChain");
    console.log(`TrustChain: ${TrustChainDeployment.address}`);

    const signers = await ethers.getSigners();
    const contract = await ethers.getContractAt("TrustChain", TrustChainDeployment.address);

    const input = await fhevm
      .createEncryptedInput(TrustChainDeployment.address, signers[0].address)
      .add32(value)
      .encrypt();

    const tx = await contract.connect(signers[0]).updateRating(taskArguments.productid, input.handles[0], input.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("tc:revoke", "Revoke user rating")
  .addParam("productid", "Product id as 0x-prefixed bytes32 hex")
  .addOptionalParam("address", "Optionally specify the TrustChain contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;
    const TrustChainDeployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("TrustChain");
    console.log(`TrustChain: ${TrustChainDeployment.address}`);

    const signers = await ethers.getSigners();
    const contract = await ethers.getContractAt("TrustChain", TrustChainDeployment.address);

    const tx = await contract.connect(signers[0]).revokeRating(taskArguments.productid);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });


