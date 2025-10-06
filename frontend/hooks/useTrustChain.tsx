"use client";

import { ethers } from "ethers";
import { RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FhevmInstance } from "../fhevm/fhevmTypes";
import { FhevmDecryptionSignature } from "../fhevm/FhevmDecryptionSignature";
import { GenericStringInMemoryStorage } from "../fhevm/GenericStringStorage";
import { TrustChainABI } from "../abi/TrustChainABI";
import { TrustChainAddresses } from "../abi/TrustChainAddresses";

export type ClearValueType = { handle: string; clear: string | bigint | boolean };

function getTrustChainByChainId(chainId: number | undefined) {
  if (!chainId) { return { abi: TrustChainABI.abi } as const; }
  const entry = (TrustChainAddresses as any)[chainId.toString()];
  if (!entry || !("address" in entry) || entry.address === ethers.ZeroAddress) {
    return { abi: TrustChainABI.abi, chainId } as const;
  }
  return { address: entry.address as `0x${string}`, chainId: entry.chainId ?? chainId, chainName: entry.chainName, abi: TrustChainABI.abi } as const;
}

export const useTrustChain = (parameters: {
  instance: FhevmInstance | undefined;
  eip1193Provider: ethers.Eip1193Provider | undefined;
  chainId: number | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  sameChain: RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: RefObject<(ethersSigner: ethers.JsonRpcSigner | undefined) => boolean>;
}) => {
  const { instance, chainId, ethersSigner, ethersReadonlyProvider, sameChain, sameSigner } = parameters;
  const [sumHandle, setSumHandle] = useState<string | undefined>(undefined);
  const [countHandle, setCountHandle] = useState<string | undefined>(undefined);
  const [clearSum, setClearSum] = useState<ClearValueType | undefined>(undefined);
  const [clearCount, setClearCount] = useState<ClearValueType | undefined>(undefined);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isDecrypting, setIsDecrypting] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [message, setMessage] = useState<string>("");
  const [raters, setRaters] = useState<string[]>([]);
  const [isListingRaters, setIsListingRaters] = useState<boolean>(false);

  const storage = useMemo(() => new GenericStringInMemoryStorage(), []);
  const tcRef = useRef<any | undefined>(undefined);
  const isRefreshingRef = useRef<boolean>(isRefreshing);
  const isDecryptingRef = useRef<boolean>(isDecrypting);
  const isSubmittingRef = useRef<boolean>(isSubmitting);

  function formatError(err: any, action?: string): string {
    try {
      const code = (err && typeof err === "object" && "code" in err) ? (err as any).code : undefined;
      const bodyMsg = (() => { try { return err?.body ? JSON.parse(err.body)?.error?.message : undefined; } catch { return undefined; } })();
      const msg = err?.shortMessage || err?.reason || err?.error?.message || err?.data?.message || err?.info?.error?.message || bodyMsg || err?.message || String(err);
      const lower = String(msg || "").toLowerCase();
      let hint = "";
      if (lower.includes("unknown product")) { hint = " Please register the product first, or verify productId/network/contract address."; }
      else if (lower.includes("already rated")) { hint = " You have already rated this product. Please use Update instead."; }
      else if (lower.includes("no rating yet")) { hint = " No rating found. Please submit a rating first."; }
      else if (lower.includes("no rating to revoke")) { hint = " No rating to revoke. Please verify account/network/productId."; }
      else if (lower.includes("not eligible")) { hint = " Current account is not eligible to rate this product."; }
      else if (lower.includes("execution reverted")) { hint = " Transaction reverted. Please check account/network/productId/permissions."; }
      const prefix = action ? `[${action}] ` : "";
      const tail = code !== undefined ? ` | code=${code}` : "";
      return `${prefix}${msg}${tail}${hint}`;
    } catch {
      return action ? `[${action}] Unknown error` : "Unknown error";
    }
  }

  const trustChain = useMemo(() => {
    const c = getTrustChainByChainId(chainId);
    tcRef.current = c; if (chainId !== undefined && !c.address) { setMessage(`TrustChain contract not found for chainId=${chainId}. Please deploy the contract or switch to a supported network.`); } else { setMessage(""); }
    return c;
  }, [chainId]);

  const isDeployed = useMemo(() => trustChain && (Boolean((trustChain as any).address) && (trustChain as any).address !== ethers.ZeroAddress), [trustChain]);

  const canGet = useMemo(() => (trustChain as any).address && ethersReadonlyProvider && !isRefreshing, [trustChain, ethersReadonlyProvider, isRefreshing]);
  const canListRaters = useMemo(() => (trustChain as any).address && ethersReadonlyProvider && !isListingRaters, [trustChain, ethersReadonlyProvider, isListingRaters]);

  const refreshHandles = useCallback((productId: string) => {
    if (isRefreshingRef.current) { return; }
    if (!tcRef.current || !tcRef.current?.chainId || !tcRef.current?.address || !ethersReadonlyProvider) { setSumHandle(undefined); setCountHandle(undefined); setClearSum(undefined); setClearCount(undefined); return; }
    isRefreshingRef.current = true; setIsRefreshing(true);
    // Reset decrypted values so UI returns to initial state until next decryption
    setClearSum(undefined);
    setClearCount(undefined);
    const thisChainId = tcRef.current.chainId; const thisAddress = tcRef.current.address;
    const contract = new ethers.Contract(thisAddress, tcRef.current.abi, ethersReadonlyProvider);
    Promise.all([contract.getProductSum(productId), contract.getProductCount(productId)])
      .then(([sum, count]: [string, string]) => {
        if (sameChain.current(thisChainId) && thisAddress === tcRef.current?.address) { setSumHandle(sum); setCountHandle(count); }
      })
      .catch((e: any) => { setMessage(formatError(e, "getProductSum/getProductCount")); })
      .finally(() => { isRefreshingRef.current = false; setIsRefreshing(false); });
  }, [ethersReadonlyProvider, sameChain]);

  useEffect(() => { /* noop; refresh on demand with productId */ }, [refreshHandles]);

  const canDecrypt = useMemo(() => (trustChain as any).address && instance && ethersSigner && !isRefreshing && !isDecrypting && ((sumHandle && sumHandle !== ethers.ZeroHash) || (countHandle && countHandle !== ethers.ZeroHash)), [trustChain, instance, ethersSigner, isRefreshing, isDecrypting, sumHandle, countHandle]);

  const decryptHandles = useCallback((productId: string) => {
    if (isRefreshingRef.current || isDecryptingRef.current) { return; }
    if (!(trustChain as any).address || !instance || !ethersSigner) { return; }
    const thisChainId = chainId; const thisAddress = (trustChain as any).address; const thisSumHandle = sumHandle; const thisCountHandle = countHandle; const thisSigner = ethersSigner;
    isDecryptingRef.current = true; setIsDecrypting(true); setMessage("Starting decryption...");
    const run = async () => {
      const isStale = () => thisAddress !== tcRef.current?.address || !sameChain.current(thisChainId) || !sameSigner.current(thisSigner);
      try {
        const sig = await FhevmDecryptionSignature.loadOrSign(instance!, [thisAddress as `0x${string}`], ethersSigner!, storage);
        if (!sig) { setMessage("Failed to generate FHEVM decryption signature"); return; }
        if (isStale()) { setMessage("Decryption cancelled due to state change"); return; }
        setMessage("Calling FHEVM userDecrypt...");
        const req: any[] = [];
        if (thisSumHandle && thisSumHandle !== ethers.ZeroHash) { req.push({ handle: thisSumHandle, contractAddress: thisAddress }); }
        if (thisCountHandle && thisCountHandle !== ethers.ZeroHash) { req.push({ handle: thisCountHandle, contractAddress: thisAddress }); }
        const res = await (instance as any).userDecrypt(req, sig.privateKey, sig.publicKey, sig.signature, sig.contractAddresses, sig.userAddress, sig.startTimestamp, sig.durationDays);
        setMessage("Decryption completed successfully!");
        if (isStale()) { setMessage("Decryption result ignored due to state change"); return; }
        if (thisSumHandle && res[thisSumHandle]) { setClearSum({ handle: thisSumHandle, clear: res[thisSumHandle] }); }
        if (thisCountHandle && res[thisCountHandle]) { setClearCount({ handle: thisCountHandle, clear: res[thisCountHandle] }); }
      } catch (e: any) { setMessage(formatError(e, "FHEVM decryption")); } finally { isDecryptingRef.current = false; setIsDecrypting(false); }
    };
    run();
  }, [chainId, countHandle, ethersSigner, instance, sameChain, sameSigner, storage, sumHandle, trustChain]);

  const canSubmit = useMemo(() => (trustChain as any).address && instance && ethersSigner && !isRefreshing && !isSubmitting, [trustChain, instance, ethersSigner, isRefreshing, isSubmitting]);

  const canRegister = useMemo(() => (trustChain as any).address && ethersSigner && !isRefreshing && !isSubmitting, [trustChain, ethersSigner, isRefreshing, isSubmitting]);

  const submitRating = useCallback(async (productId: string, value: number, mode: "rate" | "update" = "rate") => {
    if (isRefreshingRef.current || isSubmittingRef.current) { return; }
    if (!(trustChain as any).address || !instance || !ethersSigner || value < 0) { return; }
    const thisChainId = chainId; const thisAddress = (trustChain as any).address; const thisSigner = ethersSigner;
    isSubmittingRef.current = true; setIsSubmitting(true); setMessage(`Starting ${mode} with value ${value}...`);
    try {
      await new Promise((r) => setTimeout(r, 100));
      const isStale = () => thisAddress !== tcRef.current?.address || !sameChain.current(thisChainId) || !sameSigner.current(thisSigner);
      const contract = new ethers.Contract(thisAddress, (trustChain as any).abi, thisSigner);
      const input = (instance as any).createEncryptedInput(thisAddress, thisSigner.address);
      input.add32(value);
      const enc = await input.encrypt();
      if (isStale()) { setMessage(`${mode} cancelled due to state change`); return; }
      setMessage(`Submitting ${mode} transaction...`);
      const tx: ethers.TransactionResponse = mode === "rate"
        ? await contract.rate(productId, enc.handles[0], enc.inputProof)
        : await contract.updateRating(productId, enc.handles[0], enc.inputProof);
      setMessage(`Waiting for transaction confirmation: ${tx.hash}...`);
      await tx.wait();
      setMessage(`${mode.charAt(0).toUpperCase() + mode.slice(1)} completed successfully!`);
    } catch (e: any) { setMessage(formatError(e, mode)); } finally { isSubmittingRef.current = false; setIsSubmitting(false); }
  }, [chainId, ethersSigner, instance, sameChain, sameSigner, trustChain]);

  const revokeRating = useCallback(async (productId: string) => {
    if (isRefreshingRef.current || isSubmittingRef.current) { return; }
    if (!(trustChain as any).address || !ethersSigner) { return; }
    const contract = new ethers.Contract((trustChain as any).address, (trustChain as any).abi, ethersSigner);
    setIsSubmitting(true);
    try { const tx = await contract.revokeRating(productId); await tx.wait(); setMessage("Rating revoked successfully!"); } catch (e: any) { setMessage(formatError(e, "revoke")); } finally { setIsSubmitting(false); }
  }, [ethersSigner, trustChain]);

  const registerProduct = useCallback(async (productId: string, metaHash?: string) => {
    if (isRefreshingRef.current || isSubmittingRef.current) { return; }
    if (!(trustChain as any).address || !ethersSigner) { return; }
    const contract = new ethers.Contract((trustChain as any).address, (trustChain as any).abi, ethersSigner);
    isSubmittingRef.current = true; setIsSubmitting(true); setMessage("Starting product registration...");
    try {
      const mh = metaHash && metaHash.length > 0 ? metaHash : ethers.ZeroHash;
      const tx: ethers.TransactionResponse = await contract.registerProduct(productId, mh);
      setMessage(`Waiting for transaction confirmation: ${tx.hash}...`);
      await tx.wait();
      setMessage("Product registered successfully!");
    } catch (e: any) { setMessage(formatError(e, "register")); } finally { isSubmittingRef.current = false; setIsSubmitting(false); }
  }, [ethersSigner, trustChain]);

  const refreshRaters = useCallback(async (productId: string) => {
    if (isListingRaters) { return; }
    if (!tcRef.current || !tcRef.current?.address || !ethersReadonlyProvider) { setRaters([]); return; }
    setIsListingRaters(true);
    const thisAddress = tcRef.current.address;
    try {
      const contract = new ethers.Contract(thisAddress, tcRef.current.abi, ethersReadonlyProvider);
      const ratedLogs = await contract.queryFilter((contract as any).filters.Rated(productId, null));
      const updatedLogs = await contract.queryFilter((contract as any).filters.RatingUpdated(productId, null));
      const revokedLogs = await contract.queryFilter((contract as any).filters.RatingRevoked(productId, null));

      type Norm = { blockNumber: number; logIndex: number; user: string; kind: "rate" | "update" | "revoke" };
      const normalize = (logs: any[], kind: Norm["kind"]): Norm[] => logs.map((l: any) => ({
        blockNumber: Number(l.blockNumber ?? 0),
        logIndex: Number((l.index ?? l.logIndex) ?? 0),
        user: String((l.args?.user ?? l.args?.[1]) ?? "").toLowerCase(),
        kind,
      }));
      const all: Norm[] = [
        ...normalize(ratedLogs, "rate"),
        ...normalize(updatedLogs, "update"),
        ...normalize(revokedLogs, "revoke"),
      ].sort((a, b) => a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber - b.blockNumber);

      const present = new Map<string, boolean>();
      for (const ev of all) {
        if (!ev.user) { continue; }
        if (ev.kind === "revoke") { present.set(ev.user, false); }
        else { present.set(ev.user, true); }
      }
      const result = Array.from(present.entries()).filter(([, v]) => v).map(([k]) => k);
      setRaters(result);
    } catch (e: any) {
      setMessage(formatError(e, "List Raters"));
    } finally {
      setIsListingRaters(false);
    }
  }, [ethersReadonlyProvider, isListingRaters]);

  return { contractAddress: (trustChain as any).address as `0x${string}` | undefined, canGet, canListRaters, canDecrypt, canSubmit, canRegister, refreshHandles, refreshRaters, decryptHandles, submitRating, revokeRating, registerProduct, isRefreshing, isDecrypting, isSubmitting, sumHandle, countHandle, clearSum: clearSum?.clear, clearCount: clearCount?.clear, raters, message, isDeployed } as const;
};


