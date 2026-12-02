/**
 * Agent Wallet Module
 * Generates and manages Solana keypair for memo signing
 * Uses Node.js built-in crypto (ed25519)
 * NEVER commit the secret key - only public key is safe to share
 */

import { generateKeyPairSync, sign, verify, createPrivateKey, createPublicKey } from "crypto";

const SOLANA_PUBLIC_KEY_LENGTH = 32;
const SOLANA_SECRET_KEY_LENGTH = 64; // 32 seed + 32 public

/**
 * Generate a new Solana-compatible keypair
 * Returns 64-byte secret key (seed + public) and 32-byte public key
 * @returns {AgentWallet}
 */
export function generateSolanaKeypair() {
  // Generate ed25519 keypair
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");

  // Export as DER
  const privDer = privateKey.export({ format: "der", type: "pkcs8" });
  const pubDer = publicKey.export({ format: "der", type: "spki" });

  const privBytes = new Uint8Array(privDer);
  const pubBytes = new Uint8Array(pubDer);

  // Extract 32-byte seed from PKCS8 (offset 16, length 32)
  const seed = privBytes.slice(16, 48);
  // Extract 32-byte public key from SPKI (last 32 bytes)
  const pubRaw = pubBytes.slice(-32);

  if (seed.length !== 32 || pubRaw.length !== 32) {
    throw new Error("Failed to extract key bytes");
  }

  // Solana secret key = seed (32) + public key (32) = 64 bytes
  const secretKey = new Uint8Array(SOLANA_SECRET_KEY_LENGTH);
  secretKey.set(seed, 0);
  secretKey.set(pubRaw, 32);

  // Verify the public key matches
  const derivedPub = secretKey.slice(32);
  for (let i = 0; i < 32; i++) {
    if (derivedPub[i] !== pubRaw[i]) {
      throw new Error("Public key mismatch in generated keypair");
    }
  }

  return {
    publicKey: Buffer.from(pubRaw).toString("base64"),
    secretKeyBase64: Buffer.from(secretKey).toString("base64"),
  };
}

/**
 * Load keypair from base64-encoded 64-byte secret key
 * @param {string} secretKeyBase64
 * @returns {AgentWallet}
 */
export function loadKeypair(secretKeyBase64) {
  const secretKey = Buffer.from(secretKeyBase64, "base64");
  if (secretKey.length !== SOLANA_SECRET_KEY_LENGTH) {
    throw new Error(`Invalid secret key length: ${secretKey.length}, expected ${SOLANA_SECRET_KEY_LENGTH}`);
  }
  const publicKey = secretKey.slice(32);
  return {
    publicKey: publicKey.toString("base64"),
    secretKeyBase64: secretKey.toString("base64"),
  };
}

/**
 * Get public key from secret key
 * @param {string} secretKeyBase64
 * @returns {string}
 */
export function getPublicKey(secretKeyBase64) {
  const secretKey = Buffer.from(secretKeyBase64, "base64");
  if (secretKey.length !== SOLANA_SECRET_KEY_LENGTH) {
    throw new Error(`Invalid secret key length: ${secretKey.length}`);
  }
  return secretKey.slice(32).toString("base64");
}

/**
 * Create a private key object from the 32-byte seed for signing
 * @param {Buffer} seed
 * @returns {KeyObject}
 */
function createSigningKey(seed) {
  // PKCS8 structure for ed25519 private key:
  // SEQUENCE {
  //   INTEGER 0 (version)
  //   SEQUENCE { OID 1.3.101.112 (ed25519) }
  //   OCTET STRING (32-byte seed)
  // }
  const pkcs8Header = Buffer.from([
    0x30, 0x2e,        // SEQUENCE, length 46
    0x02, 0x01, 0x00,  // INTEGER 0
    0x30, 0x05,        // SEQUENCE, length 5
    0x06, 0x03, 0x2b, 0x65, 0x70,  // OID 1.3.101.112 (ed25519)
    0x04, 0x22,        // OCTET STRING, length 34
    0x04, 0x20         // OCTET STRING, length 32 (the seed)
  ]);
  
  const pkcs8 = Buffer.concat([pkcs8Header, seed]);
  return createPrivateKey({ key: pkcs8, format: "der", type: "pkcs8" });
}

/**
 * Create a public key object from the 32-byte public key for verification
 * @param {Buffer} pubKey
 * @returns {KeyObject}
 */
function createVerificationKey(pubKey) {
  // SPKI structure for ed25519 public key:
  // SEQUENCE {
  //   SEQUENCE { OID 1.3.101.112 }
  //   BIT STRING (32-byte public key)
  // }
  const spkiHeader = Buffer.from([
    0x30, 0x2a,        // SEQUENCE, length 42
    0x30, 0x05,        // SEQUENCE, length 5
    0x06, 0x03, 0x2b, 0x65, 0x70,  // OID 1.3.101.112
    0x03, 0x21, 0x00   // BIT STRING, length 33 (1 byte padding + 32 bytes)
  ]);
  
  const spki = Buffer.concat([spkiHeader, pubKey]);
  return createPublicKey({ key: spki, format: "der", type: "spki" });
}

/**
 * Sign a message with the agent's keypair
 * Returns base64-encoded signature (64 bytes for ed25519)
 * @param {string} message
 * @param {string} secretKeyBase64
 * @returns {string}
 */
export function signMessage(message, secretKeyBase64) {
  const secretKey = Buffer.from(secretKeyBase64, "base64");
  if (secretKey.length !== SOLANA_SECRET_KEY_LENGTH) {
    throw new Error(`Invalid secret key length: ${secretKey.length}, expected ${SOLANA_SECRET_KEY_LENGTH}`);
  }
  
  // Extract the 32-byte seed (first 32 bytes)
  const seed = secretKey.slice(0, 32);
  
  // Create signing key from seed
  const signingKey = createSigningKey(seed);
  
  // Sign the message
  const msgBuffer = Buffer.from(message, "utf8");
  const signature = sign(null, msgBuffer, signingKey);
  
  return Buffer.from(signature).toString("base64");
}

/**
 * Verify a signature
 * @param {string} message
 * @param {string} signatureBase64
 * @param {string} publicKeyBase64
 * @returns {boolean}
 */
export function verifySignature(message, signatureBase64, publicKeyBase64) {
  try {
    const msgBuffer = Buffer.from(message, "utf8");
    const signature = Buffer.from(signatureBase64, "base64");
    const publicKey = Buffer.from(publicKeyBase64, "base64");
    
    if (publicKey.length !== 32) {
      return false;
    }
    
    const verificationKey = createVerificationKey(publicKey);
    return verify(null, msgBuffer, verificationKey, signature);
  } catch {
    return false;
  }
}

/**
 * Sign a memo draft (sign a deterministic representation of the memo)
 * @param {Object} memo
 * @param {string} secretKeyBase64
 * @returns {string}
 */
export function signMemo(memo, secretKeyBase64) {
  // Create a deterministic string representation for signing
  const memoForSigning = {
    id: memo.id,
    pool_address: memo.pool_address,
    token_address: memo.token_address,
    token_symbol: memo.token_symbol,
    timestamp: memo.timestamp,
    // Hash of the summary for integrity
    summary_hash: hashString(memo.llm_summary || ""),
  };
  const message = JSON.stringify(memoForSigning);
  return signMessage(message, secretKeyBase64);
}

/**
 * Simple hash for summary integrity (not cryptographic, just for detection)
 * @param {string} str
 * @returns {string}
 */
function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return ("0000000" + (hash >>> 0).toString(16)).slice(-8);
}
