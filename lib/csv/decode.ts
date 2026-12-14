// Pasa los bytes de un archivo subido a texto. Excel guarda "CSV UTF-8" o, en
// Windows en español, "CSV (delimitado por comas)" en Windows-1252: se aceptan
// los dos para que las tildes y la ñ no lleguen rotas.

export type TextEncodingName = "utf-8" | "utf-16" | "windows-1252";

export type BinaryKind = "excel" | "binary";

/** Detecta archivos que no son texto: un .xlsx o .xls renombrado, una imagen, un PDF. */
export function detectBinary(bytes: Uint8Array): BinaryKind | null {
  const startsWith = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  // .xlsx y .ods son ZIP; .xls es un documento OLE2.
  if (startsWith(0x50, 0x4b, 0x03, 0x04) || startsWith(0xd0, 0xcf, 0x11, 0xe0)) return "excel";
  if (startsWith(0xff, 0xfe) || startsWith(0xfe, 0xff)) return null; // UTF-16 con BOM
  const sample = bytes.subarray(0, 8192);
  return sample.includes(0) ? "binary" : null;
}

export function decodeText(bytes: Uint8Array): { text: string; encoding: TextEncodingName } {
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) {
    const label = bytes[0] === 0xff ? "utf-16le" : "utf-16be";
    return { text: new TextDecoder(label).decode(bytes), encoding: "utf-16" };
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "utf-8" };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" };
  }
}
