/** Claims VeriMesh can check with a live Base or Ethereum read. */

export type EvmChain = "base" | "ethereum";

export interface EvmCheck {
  chain: EvmChain;
  kind: "chain-id" | "contract" | "token";
  claimedChainId?: number;
  address?: string;
  token?: string;
}

const KNOWN_TOKENS: { token: string; chain: EvmChain; address: string }[] = [
  { token: "usdc", chain: "base", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
  { token: "usdc", chain: "ethereum", address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48" },
];

export function detectEvmChain(claim: string): EvmChain | null {
  if (/\bbase\b/i.test(claim.replace(/\bdatabase\b/gi, " "))) return "base";
  if (/\bethereum\b|\beth\b/i.test(claim)) return "ethereum";
  return null;
}

export function evmCheckFor(claim: string): EvmCheck | null {
  const chain = detectEvmChain(claim);
  if (!chain) return null;
  const chainId = claim.match(/\bchain\s*id\s*(?:is|=|:)?\s*(\d+)\b/i);
  if (chainId) return { chain, kind: "chain-id", claimedChainId: Number(chainId[1]) };
  const address = claim.match(/\b(0x[a-fA-F0-9]{40})\b/);
  if (address) return { chain, kind: "contract", address: address[1] };
  const token = KNOWN_TOKENS.find((row) => row.chain === chain && new RegExp("\\b" + row.token + "\\b", "i").test(claim));
  if (token && /\b(deployed|contract|token|usdc)\b/i.test(claim)) {
    return { chain, kind: "token", address: token.address, token: token.token.toUpperCase() };
  }
  return null;
}

export const EXPECTED_CHAIN_ID: Record<EvmChain, number> = {
  ethereum: 1,
  base: 8453,
};
