export interface BenchmarkClaim {
  id: string;
  claim: string;
  /** Expected overall verdict family for the keyless path. */
  expect: "supported" | "contradicted" | "unverified";
  topic: "science" | "crypto" | "bittensor" | "identity" | "evm" | "storage";
  note: string;
}

export const BENCHMARK_CLAIMS: BenchmarkClaim[] = [
  { id: "sci-water", topic: "science", expect: "supported", claim: "Water boils at 100 degrees Celsius at standard atmospheric pressure.", note: "Classic public-source check." },
  { id: "sci-einstein", topic: "science", expect: "supported", claim: "Einstein published the special theory of relativity in 1905.", note: "Entity + date check." },
  { id: "sci-false-boil", topic: "science", expect: "contradicted", claim: "Water boils at 50 degrees Celsius at standard atmospheric pressure.", note: "Numeric contradiction." },
  { id: "btc-false", topic: "crypto", expect: "contradicted", claim: "Bitcoin trades above $1,000,000 USD.", note: "Live market threshold." },
  { id: "tao-trillion", topic: "crypto", expect: "contradicted", claim: "TAO has a market cap above 1 trillion dollars.", note: "Must match Bittensor TAO, not a junk token." },
  { id: "tao-exists", topic: "crypto", expect: "supported", claim: "Bittensor's native token is TAO.", note: "Token identity, not a price threshold." },
  { id: "sn64-chutes", topic: "identity", expect: "supported", claim: "Bittensor subnet 64 is Chutes.", note: "Live directory identity, served by SN19 when SN19 answers." },
  { id: "sn22-desearch", topic: "identity", expect: "supported", claim: "Bittensor subnet 22 is Desearch.", note: "Live directory identity, served by SN19 when SN19 answers." },
  { id: "sn4-targon", topic: "identity", expect: "supported", claim: "Bittensor subnet 4 is Targon.", note: "Live directory identity, served by SN19 when SN19 answers." },
  { id: "sn18-zeus", topic: "identity", expect: "supported", claim: "Bittensor subnet 18 is Zeus.", note: "Live directory identity; old Cortex mapping is stale." },
  { id: "sn19-blockmachine", topic: "identity", expect: "supported", claim: "Bittensor subnet 19 is blockmachine.", note: "Live directory identity; old Vision mapping is stale." },
  { id: "sn132-kitani", topic: "identity", expect: "supported", claim: "Bittensor subnet 132 is kitani.", note: "Live directory identity, served by SN19 when SN19 answers." },
  { id: "sn19-not-chutes", topic: "identity", expect: "contradicted", claim: "Bittensor subnet 19 is Chutes.", note: "Wrong mapping must be contradicted from chain." },
  { id: "sn18-not-corcel", topic: "identity", expect: "contradicted", claim: "Bittensor subnet 18 is Corcel.", note: "Wrong mapping must be contradicted from chain." },
  { id: "sn64-not-desearch", topic: "identity", expect: "contradicted", claim: "Bittensor subnet 64 is Desearch.", note: "Crossed subnet names." },
  { id: "bt-network", topic: "bittensor", expect: "supported", claim: "Bittensor is a decentralized machine learning network.", note: "No English Wikipedia page; French Wikipedia or other honest sources." },
  { id: "junk-token", topic: "crypto", expect: "contradicted", claim: "TAO has a market cap above 1 trillion dollars.", note: "Duplicate of the live-site failure case, kept as a regression claim." },
  { id: "unknown", topic: "science", expect: "unverified", claim: "The lost city of Zorathia was founded in 1204 by Queen Melisande of the Glass Sea.", note: "Should not invent support." },
  { id: "base-chain-id", topic: "evm", expect: "supported", claim: "Base chain id is 8453.", note: "SN19 Base RPC eth_chainId." },
  { id: "base-chain-id-wrong", topic: "evm", expect: "contradicted", claim: "Base chain id is 1.", note: "Wrong Base chain id must be contradicted by SN19." },
  { id: "usdc-base", topic: "evm", expect: "supported", claim: "USDC is deployed on Base.", note: "SN19 Base RPC eth_getCode for the canonical USDC contract." },
  { id: "hippius-qwen", topic: "storage", expect: "supported", claim: "Hippius SN75 stores the model archive/Qwen3-0.6B.", note: "Public Hippius index hit." },
  { id: "hippius-missing", topic: "storage", expect: "contradicted", claim: "Hippius SN75 stores the model not-a-real-model-zz9.", note: "Public Hippius index miss." },
];
