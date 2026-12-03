import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";

const getEncryptionKey = () => {
  const secret =
    process.env.BIOMETRIC_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    "attendai-dev-biometric-key-change-in-prod";
  return crypto.createHash("sha256").update(secret).digest();
};

/**
 * Encrypt a numeric face embedding vector with AES-256-GCM.
 */
export const encryptEmbedding = (embedding) => {
  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw new Error("Embedding must be a non-empty array");
  }
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const plaintext = JSON.stringify(embedding.map((n) => Number(n)));
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
  };
};

/**
 * Decrypt an AES-256-GCM protected embedding back into a numeric array.
 */
export const decryptEmbedding = (payload) => {
  if (!payload?.iv || !payload?.authTag || !payload?.ciphertext) {
    throw new Error("Invalid encrypted embedding payload");
  }
  const key = getEncryptionKey();
  const iv = Buffer.from(payload.iv, "base64");
  const authTag = Buffer.from(payload.authTag, "base64");
  const ciphertext = Buffer.from(payload.ciphertext, "base64");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");

  const parsed = JSON.parse(decrypted);
  if (!Array.isArray(parsed)) {
    throw new Error("Decrypted embedding is malformed");
  }
  return parsed.map((n) => Number(n));
};
