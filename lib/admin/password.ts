import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Contraseñas del panel con scrypt de node:crypto (sin dependencias).
// Se guardan en un formato que se describe solo: scrypt$N$r$p$sal$hash,
// con la sal y el hash en base64. Si algún día se suben los parámetros,
// los hashes viejos se siguen pudiendo verificar.

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 200;

interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

// N=2^15, r=8, p=3: una de las combinaciones que recomienda OWASP para scrypt.
// Usa unos 32 MiB por cálculo, razonable para una función serverless.
const PARAMS: ScryptParams = { N: 2 ** 15, r: 8, p: 3 };
const SALT_BYTES = 16;
const KEY_BYTES = 32;
// Node corta en 32 MiB por defecto y este cálculo pide apenas un poco más.
const MAX_MEMORY = 64 * 1024 * 1024;

function derive(password: string, salt: Buffer, params: ScryptParams, keyBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // NFKC: la misma contraseña escrita en otro teclado (ñ compuesta o no) da el mismo hash.
    scrypt(password.normalize("NFKC"), salt, keyBytes, { ...params, maxmem: MAX_MEMORY }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await derive(password, salt, PARAMS, KEY_BYTES);
  return ["scrypt", PARAMS.N, PARAMS.r, PARAMS.p, salt.toString("base64"), hash.toString("base64")].join("$");
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const SMALL_INTEGER = /^[1-9]\d{0,6}$/;

function parseHash(stored: string): { params: ScryptParams; salt: Buffer; hash: Buffer } | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [, n, r, p, salt, hash] = parts;
  if (![n, r, p].every((v) => SMALL_INTEGER.test(v)) || !BASE64.test(salt) || !BASE64.test(hash)) return null;
  const params = { N: Number(n), r: Number(r), p: Number(p) };
  // Topes para que un hash roto o adulterado no dispare un cálculo enorme.
  const powerOfTwo = (params.N & (params.N - 1)) === 0;
  if (!powerOfTwo || params.N < 2 ** 10 || params.N > 2 ** 17 || params.r > 16 || params.p > 16) return null;
  const saltBytes = Buffer.from(salt, "base64");
  const hashBytes = Buffer.from(hash, "base64");
  if (saltBytes.length < SALT_BYTES || hashBytes.length < 16 || hashBytes.length > 64) return null;
  return { params, salt: saltBytes, hash: hashBytes };
}

/** true solo si la contraseña corresponde al hash. Un hash mal formado nunca coincide. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parseHash(stored);
  if (!parsed) return false;
  try {
    const actual = await derive(password, parsed.salt, parsed.params, parsed.hash.length);
    return timingSafeEqual(actual, parsed.hash);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Para un usuario que no existe: hace el mismo cálculo que una verificación real,
 * así el tiempo de respuesta no delata qué usuarios existen. Siempre da false.
 */
export async function verifyDummyPassword(password: string): Promise<false> {
  if (!dummyHash) {
    dummyHash = hashPassword(randomBytes(32).toString("base64url"));
    dummyHash.catch(() => {
      dummyHash = undefined;
    });
  }
  await verifyPassword(password, await dummyHash);
  return false;
}

/** Compara dos secretos en tiempo constante (se comparan sus sha256, del mismo largo). */
export function secretsMatch(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
