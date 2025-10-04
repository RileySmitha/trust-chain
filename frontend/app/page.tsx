"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import { useFhevm } from "../fhevm/useFhevm";
import { useTrustChain } from "../hooks/useTrustChain";

export default function Page() {
  const [productIdHex, setProductIdHex] = useState<string>("0x" + "12".repeat(32));
  const [rating, setRating] = useState<number>(80);
  const [provider, setProvider] = useState<ethers.Eip1193Provider | undefined>(undefined);
  const [chainId, setChainId] = useState<number | undefined>(undefined);
  const [signer, setSigner] = useState<ethers.JsonRpcSigner | undefined>(undefined);
  const [readonly, setReadonly] = useState<ethers.ContractRunner | undefined>(undefined);
  const [metaHashHex, setMetaHashHex] = useState<string>("0x" + "00".repeat(32));

  useEffect(() => {
    const anyWindow = window as any;
    if (anyWindow.ethereum) {
      setProvider(anyWindow.ethereum);
      anyWindow.ethereum.request({ method: "eth_chainId" }).then((cid: string) => setChainId(parseInt(cid, 16)));
      const ethersProvider = new ethers.BrowserProvider(anyWindow.ethereum);
      ethersProvider.getSigner().then((s) => setSigner(s));
      setReadonly(ethersProvider);
    }
  }, []);

  const sameChainRef = useRef((cid: number | undefined) => cid === chainId);
  const sameSignerRef = useRef((s: ethers.JsonRpcSigner | undefined) => s?.address === signer?.address);
  useEffect(() => { sameChainRef.current = (cid: number | undefined) => cid === chainId; }, [chainId]);
  useEffect(() => { sameSignerRef.current = (s: ethers.JsonRpcSigner | undefined) => s?.address === signer?.address; }, [signer]);
  const { instance, status } = useFhevm({ provider: provider, chainId, enabled: true, initialMockChains: { 31337: "http://localhost:8545" } });
  const tc = useTrustChain({ instance, eip1193Provider: provider, chainId, ethersSigner: signer, ethersReadonlyProvider: readonly, sameChain: sameChainRef, sameSigner: sameSignerRef });

  const canRefresh = useMemo(() => !!productIdHex && tc.canGet, [productIdHex, tc.canGet]);
  const canDecrypt = useMemo(() => !!productIdHex && tc.canDecrypt, [productIdHex, tc.canDecrypt]);
  const canSubmit = useMemo(() => !!productIdHex && tc.canSubmit, [productIdHex, tc.canSubmit]);
  const canRegister = useMemo(() => !!productIdHex && tc.canRegister, [productIdHex, tc.canRegister]);
  const canListRaters = useMemo(() => !!productIdHex && (tc as any).canListRaters, [productIdHex, (tc as any).canListRaters]);
  const average = useMemo(() => {
    const s: any = tc.clearSum as any;
    const c: any = tc.clearCount as any;
    if (s === undefined || c === undefined) { return undefined; }
    const sumNum = typeof s === "bigint" ? Number(s) : Number(s);
    const countNum = typeof c === "bigint" ? Number(c) : Number(c);
    if (!Number.isFinite(sumNum) || !Number.isFinite(countNum) || countNum === 0) { return undefined; }
    return sumNum / countNum;
  }, [tc.clearSum, tc.clearCount]);

  const getStatusColor = (status: string) => {
    if (status === "ready") return "#10b981";
    if (status === "loading") return "#f59e0b";
    return "#6b7280";
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
      padding: "40px 20px",
    }}>
      <div style={{
        maxWidth: "1200px",
        margin: "0 auto",
      }}>
        {/* Header */}
        <div style={{
          textAlign: "center",
          marginBottom: "40px",
        }}>
          <h1 style={{
            fontSize: "48px",
            fontWeight: "800",
            color: "#ffffff",
            margin: "0 0 12px 0",
            textShadow: "0 2px 4px rgba(0,0,0,0.1)",
          }}>
            🔐 TrustChain
          </h1>
          <p style={{
            fontSize: "18px",
            color: "rgba(255,255,255,0.9)",
            margin: "0",
            fontWeight: "500",
          }}>
            Encrypted Rating System powered by FHEVM
          </p>
        </div>

        {/* Status Bar */}
        <div style={{
          background: "rgba(255,255,255,0.95)",
          borderRadius: "16px",
          padding: "20px 30px",
          marginBottom: "24px",
          boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{
              fontSize: "14px",
              fontWeight: "600",
              color: "#6b7280",
              textTransform: "uppercase",
              letterSpacing: "0.5px",
            }}>
              Status:
            </span>
            <span style={{
              display: "inline-block",
              padding: "6px 16px",
              borderRadius: "20px",
              fontSize: "14px",
              fontWeight: "600",
              color: "#ffffff",
              background: getStatusColor(status),
              boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            }}>
              {status}
            </span>
          </div>
          <div style={{ flex: 1, minWidth: "200px" }}>
            <span style={{
              fontSize: "14px",
              fontWeight: "600",
              color: "#6b7280",
              marginRight: "8px",
            }}>
              Contract:
            </span>
            <span style={{
              fontSize: "14px",
              fontFamily: "monospace",
              color: "#374151",
              wordBreak: "break-all",
            }}>
              {tc.contractAddress ?? "Not deployed"}
            </span>
          </div>
        </div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(500px, 1fr))",
          gap: "24px",
          marginBottom: "24px",
        }}>
          {/* Register Product Card */}
          <div style={{
            background: "rgba(255,255,255,0.95)",
            borderRadius: "16px",
            padding: "32px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
          }}>
            <h2 style={{
              fontSize: "24px",
              fontWeight: "700",
              color: "#1f2937",
              margin: "0 0 24px 0",
              borderBottom: "2px solid #e5e7eb",
              paddingBottom: "12px",
            }}>
              📦 Register Product
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              <div>
                <label style={{
                  display: "block",
                  fontSize: "14px",
                  fontWeight: "600",
                  color: "#374151",
                  marginBottom: "8px",
                }}>
                  Product ID (bytes32 hex)
                </label>
                <input
                  value={productIdHex}
                  onChange={(e) => setProductIdHex(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "12px 16px",
                    fontSize: "14px",
                    border: "2px solid #e5e7eb",
                    borderRadius: "8px",
                    fontFamily: "monospace",
                    transition: "all 0.2s",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                  onFocus={(e) => e.target.style.borderColor = "#667eea"}
                  onBlur={(e) => e.target.style.borderColor = "#e5e7eb"}
                />
              </div>
              <div>
                <label style={{
                  display: "block",
                  fontSize: "14px",
                  fontWeight: "600",
                  color: "#374151",
                  marginBottom: "8px",
                }}>
                  Meta Hash (bytes32 hex, optional)
                </label>
                <input
                  value={metaHashHex}
                  onChange={(e) => setMetaHashHex(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "12px 16px",
                    fontSize: "14px",
                    border: "2px solid #e5e7eb",
                    borderRadius: "8px",
                    fontFamily: "monospace",
                    transition: "all 0.2s",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                  onFocus={(e) => e.target.style.borderColor = "#667eea"}
                  onBlur={(e) => e.target.style.borderColor = "#e5e7eb"}
                />
              </div>
              <button
                disabled={!canRegister}
                onClick={() => tc.registerProduct(productIdHex, metaHashHex)}
                style={{
                  width: "100%",
                  padding: "14px 24px",
                  fontSize: "16px",
                  fontWeight: "600",
                  color: "#ffffff",
                  background: canRegister ? "linear-gradient(135deg, #667eea 0%, #764ba2 100%)" : "#d1d5db",
                  border: "none",
                  borderRadius: "8px",
                  cursor: canRegister ? "pointer" : "not-allowed",
                  transition: "all 0.3s",
                  boxShadow: canRegister ? "0 4px 12px rgba(102,126,234,0.4)" : "none",
                }}
                onMouseEnter={(e) => {
                  if (canRegister) {
                    e.currentTarget.style.transform = "translateY(-2px)";
                    e.currentTarget.style.boxShadow = "0 6px 20px rgba(102,126,234,0.5)";
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = canRegister ? "0 4px 12px rgba(102,126,234,0.4)" : "none";
                }}
              >
                Register Product
              </button>
            </div>
          </div>

          {/* Query & Decrypt Card */}
          <div style={{
            background: "rgba(255,255,255,0.95)",
            borderRadius: "16px",
            padding: "32px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
          }}>
            <h2 style={{
              fontSize: "24px",
              fontWeight: "700",
              color: "#1f2937",
              margin: "0 0 24px 0",
              borderBottom: "2px solid #e5e7eb",
              paddingBottom: "12px",
            }}>
              🔍 Query & Decrypt
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "flex", gap: "12px" }}>
                <button
                  disabled={!canRefresh}
                  onClick={() => tc.refreshHandles(productIdHex)}
                  style={{
                    flex: 1,
                    padding: "14px 24px",
                    fontSize: "15px",
                    fontWeight: "600",
                    color: canRefresh ? "#667eea" : "#9ca3af",
                    background: "#ffffff",
                    border: canRefresh ? "2px solid #667eea" : "2px solid #d1d5db",
                    borderRadius: "8px",
                    cursor: canRefresh ? "pointer" : "not-allowed",
                    transition: "all 0.3s",
                  }}
                  onMouseEnter={(e) => {
                    if (canRefresh) {
                      e.currentTarget.style.background = "#667eea";
                      e.currentTarget.style.color = "#ffffff";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (canRefresh) {
                      e.currentTarget.style.background = "#ffffff";
                      e.currentTarget.style.color = "#667eea";
                    }
                  }}
                >
                  🔄 Refresh
                </button>
                <button
                  disabled={!canDecrypt}
                  onClick={() => tc.decryptHandles(productIdHex)}
                  style={{
                    flex: 1,
                    padding: "14px 24px",
                    fontSize: "15px",
                    fontWeight: "600",
                    color: canDecrypt ? "#764ba2" : "#9ca3af",
                    background: "#ffffff",
                    border: canDecrypt ? "2px solid #764ba2" : "2px solid #d1d5db",
                    borderRadius: "8px",
                    cursor: canDecrypt ? "pointer" : "not-allowed",
                    transition: "all 0.3s",
                  }}
                  onMouseEnter={(e) => {
                    if (canDecrypt) {
                      e.currentTarget.style.background = "#764ba2";
                      e.currentTarget.style.color = "#ffffff";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (canDecrypt) {
                      e.currentTarget.style.background = "#ffffff";
                      e.currentTarget.style.color = "#764ba2";
                    }
                  }}
                >
                  🔓 Decrypt
                </button>
              </div>

              {/* Stats Display */}
              <div style={{
                marginTop: "12px",
                padding: "20px",
                background: "linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%)",
                borderRadius: "12px",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}>
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}>
                  <span style={{
                    fontSize: "14px",
                    fontWeight: "600",
                    color: "#6b7280",
                  }}>
                    Count Handle:
                  </span>
                  <span style={{
                    fontSize: "13px",
                    fontFamily: "monospace",
                    color: "#374151",
                    maxWidth: "60%",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}>
                    {tc.countHandle || "N/A"}
                  </span>
                </div>
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px",
                  background: "#ffffff",
                  borderRadius: "8px",
                  boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
                }}>
                  <span style={{
                    fontSize: "16px",
                    fontWeight: "700",
                    color: "#667eea",
                  }}>
                    Average Rating:
                  </span>
                  <span style={{
                    fontSize: "24px",
                    fontWeight: "800",
                    color: "#764ba2",
                  }}>
                    {average !== undefined ? (average as number).toFixed(2) : "N/A"}
                  </span>
                </div>
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}>
                  <span style={{
                    fontSize: "14px",
                    fontWeight: "600",
                    color: "#6b7280",
                  }}>
                    Total Ratings:
                  </span>
                  <span style={{
                    fontSize: "18px",
                    fontWeight: "700",
                    color: "#374151",
                  }}>
                    {tc.clearCount !== undefined ? String(tc.clearCount) : "N/A"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Submit Rating Card */}
        <div style={{
          background: "rgba(255,255,255,0.95)",
          borderRadius: "16px",
          padding: "32px",
          boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
          marginBottom: "24px",
        }}>
          <h2 style={{
            fontSize: "24px",
            fontWeight: "700",
            color: "#1f2937",
            margin: "0 0 24px 0",
            borderBottom: "2px solid #e5e7eb",
            paddingBottom: "12px",
          }}>
            ⭐ Submit Rating
          </h2>
          <div style={{ display: "flex", gap: "24px", alignItems: "flex-end", flexWrap: "wrap" }}>
            <div style={{ flex: "1", minWidth: "200px" }}>
              <label style={{
                display: "block",
                fontSize: "14px",
                fontWeight: "600",
                color: "#374151",
                marginBottom: "8px",
              }}>
                Rating (0-100)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={rating}
                onChange={(e) => setRating(parseInt(e.target.value || "0", 10))}
                style={{
                  width: "100%",
                  padding: "12px 16px",
                  fontSize: "18px",
                  fontWeight: "600",
                  border: "2px solid #e5e7eb",
                  borderRadius: "8px",
                  transition: "all 0.2s",
                  outline: "none",
                  boxSizing: "border-box",
                }}
                onFocus={(e) => e.target.style.borderColor = "#667eea"}
                onBlur={(e) => e.target.style.borderColor = "#e5e7eb"}
              />
            </div>
            <div style={{
              flex: "1",
              minWidth: "200px",
              display: "flex",
              gap: "12px",
            }}>
              <button
                disabled={!canSubmit}
                onClick={() => tc.submitRating(productIdHex, rating, "rate")}
                style={{
                  flex: 1,
                  padding: "14px 24px",
                  fontSize: "16px",
                  fontWeight: "600",
                  color: "#ffffff",
                  background: canSubmit ? "linear-gradient(135deg, #10b981 0%, #059669 100%)" : "#d1d5db",
                  border: "none",
                  borderRadius: "8px",
                  cursor: canSubmit ? "pointer" : "not-allowed",
                  transition: "all 0.3s",
                  boxShadow: canSubmit ? "0 4px 12px rgba(16,185,129,0.4)" : "none",
                }}
                onMouseEnter={(e) => {
                  if (canSubmit) {
                    e.currentTarget.style.transform = "translateY(-2px)";
                    e.currentTarget.style.boxShadow = "0 6px 20px rgba(16,185,129,0.5)";
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = canSubmit ? "0 4px 12px rgba(16,185,129,0.4)" : "none";
                }}
              >
                Submit Rating
              </button>
            </div>
          </div>
          {/* Rating Slider */}
          <div style={{ marginTop: "20px" }}>
            <input
              type="range"
              min="0"
              max="100"
              value={rating}
              onChange={(e) => setRating(parseInt(e.target.value, 10))}
              style={{
                width: "100%",
                height: "8px",
                borderRadius: "4px",
                outline: "none",
                appearance: "none",
                background: `linear-gradient(to right, #667eea 0%, #764ba2 ${rating}%, #e5e7eb ${rating}%, #e5e7eb 100%)`,
              }}
            />
          </div>
        </div>

        {/* Message Display */}
        {tc.message && (
          <div style={{
            background: tc.message.toLowerCase().includes("error") || tc.message.toLowerCase().includes("fail") 
              ? "rgba(239, 68, 68, 0.95)" 
              : tc.message.toLowerCase().includes("completed") || tc.message.toLowerCase().includes("success")
              ? "rgba(16, 185, 129, 0.95)"
              : "rgba(59, 130, 246, 0.95)",
            color: "#ffffff",
            padding: "16px 24px",
            borderRadius: "12px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            fontSize: "14px",
            fontWeight: "500",
            wordBreak: "break-word",
          }}>
            <strong style={{ marginRight: "8px" }}>ℹ️</strong>
            {tc.message}
          </div>
        )}

        {/* Footer */}
        <div style={{
          textAlign: "center",
          marginTop: "40px",
          color: "rgba(255,255,255,0.8)",
          fontSize: "14px",
        }}>
          <p style={{ margin: "0" }}>
            Powered by Zama FHEVM | Privacy-Preserving Smart Contracts
          </p>
        </div>
      </div>
    </div>
  );
}


