import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

const CONTRACT_NAME = "TrustChain";
const rel = "../backend";
const outdir = path.resolve("./abi");

if (!fs.existsSync(outdir)) {
  fs.mkdirSync(outdir);
}

const dir = path.resolve(rel);
const deploymentsDir = path.join(dir, "deployments");

function readDeployment(chainName, chainId, contractName, optional) {
  const chainDeploymentDir = path.join(deploymentsDir, chainName);
  if (!fs.existsSync(chainDeploymentDir)) {
    if (!optional) {
      console.error(`\n===================================================================\nUnable to locate '${chainDeploymentDir}' directory.\n\n1. Goto '${dir}' directory\n2. Run 'npx hardhat deploy --network ${chainName}'.\n===================================================================\n`);
      process.exit(1);
    }
    return undefined;
  }
  const jsonString = fs.readFileSync(path.join(chainDeploymentDir, `${contractName}.json`), "utf-8");
  const obj = JSON.parse(jsonString);
  obj.chainId = chainId;
  return obj;
}

const deployLocalhost = readDeployment("localhost", 31337, CONTRACT_NAME, true);
const deploySepolia = readDeployment("sepolia", 11155111, CONTRACT_NAME, true);

// If both missing: skip silently; otherwise continue with available ones
if (!deployLocalhost && !deploySepolia) {
  console.log(`\n[genabi] No deployments found (localhost and sepolia missing). Skip without error.\n`);
  process.exit(0);
}

if (deployLocalhost && deploySepolia) {
  if (JSON.stringify(deployLocalhost.abi) !== JSON.stringify(deploySepolia.abi)) {
    console.error(`\n===================================================================\nDeployments on localhost and Sepolia differ. Re-deploy to align ABIs.\n===================================================================\n`);
    process.exit(1);
  }
}

const selectedAbi = (deployLocalhost?.abi ?? deploySepolia?.abi);

const tsCode = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${CONTRACT_NAME}ABI = ${JSON.stringify({ abi: selectedAbi }, null, 2)} as const;
`;
const addressLines = [];
if (deploySepolia) {
  addressLines.push(`  "11155111": { address: "${deploySepolia.address}", chainId: 11155111, chainName: "sepolia" }`);
}
if (deployLocalhost) {
  addressLines.push(`  "31337": { address: "${deployLocalhost.address}", chainId: 31337, chainName: "hardhat" }`);
}

const tsAddresses = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${CONTRACT_NAME}Addresses = {
${addressLines.join(",\n")}
};
`;

fs.writeFileSync(path.join(outdir, `${CONTRACT_NAME}ABI.ts`), tsCode, "utf-8");
fs.writeFileSync(path.join(outdir, `${CONTRACT_NAME}Addresses.ts`), tsAddresses, "utf-8");

console.log(`Generated ${path.join(outdir, `${CONTRACT_NAME}ABI.ts`)}`);
console.log(`Generated ${path.join(outdir, `${CONTRACT_NAME}Addresses.ts`)}`);


