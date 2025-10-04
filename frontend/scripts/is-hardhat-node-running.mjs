import { execSync } from "child_process";

try {
  execSync("curl -s http://localhost:8545", { stdio: "ignore" });
  process.exit(0);
} catch (e) {
  console.error("Hardhat node not running at http://localhost:8545");
  process.exit(1);
}


