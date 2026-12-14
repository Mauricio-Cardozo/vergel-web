import { randomInt } from "node:crypto";

// Código del pedido de arrepentimiento: "ARR-" y 5 caracteres fáciles de dictar
// por teléfono (sin 0/O ni 1/I/L). 31^5 ≈ 28 millones de combinaciones; la base
// igual exige que sea único y, si se repite, se genera otro.
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_LENGTH = 5;
export const CODE_PATTERN = new RegExp(`^ARR-[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

export function generateRevocationCode(random: (max: number) => number = randomInt): string {
  let code = "ARR-";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[random(CODE_ALPHABET.length)];
  return code;
}
