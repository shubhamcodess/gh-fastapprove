const encoder = new TextEncoder();
const decoder = new TextDecoder();
const ITERATIONS = 310_000;

const bytesToBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const base64ToBytes = (value) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

async function deriveKey(passphrase, salt) {
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" }, keyMaterial, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function createVault(secret, passphrase) {
  if (!secret?.trim() || !passphrase) throw new Error("A token and vault passphrase are required.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(secret.trim()));
  return { version: 1, algorithm: "AES-GCM", kdf: "PBKDF2-SHA-256", iterations: ITERATIONS, salt: bytesToBase64(salt), iv: bytesToBase64(iv), ciphertext: bytesToBase64(ciphertext), createdAt: new Date().toISOString() };
}

export async function openVault(vault, passphrase) {
  if (!vault?.ciphertext || !vault?.salt || !vault?.iv) throw new Error("No encrypted token vault exists.");
  try {
    const key = await deriveKey(passphrase, base64ToBytes(vault.salt));
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(vault.iv) }, key, base64ToBytes(vault.ciphertext));
    return decoder.decode(plaintext);
  } catch {
    throw new Error("Incorrect vault passphrase.");
  }
}
