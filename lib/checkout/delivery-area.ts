// Zona de envíos: el local solo entrega dentro de un área (Corrientes Capital)
// y, si cargó una lista en Sanity, solo en esos barrios. Lo usan el navegador
// (para avisar antes) y el servidor (que es el que decide, con su propia lista).

/** Valor inicial en Sanity y respaldo si el campo todavía está vacío. */
export const DEFAULT_DELIVERY_AREA = "Corrientes Capital";

export const NEIGHBORHOOD_MAX_LENGTH = 60;

export interface DeliveryArea {
  /** Ej.: "Corrientes Capital". */
  name: string;
  /** Barrios con envío. Vacío: no se pide barrio. */
  neighborhoods: string[];
}

/** Clave para comparar sin distinguir mayúsculas, tildes ni espacios de más. */
function neighborhoodKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("es-AR");
}

/** Limpia la lista que viene de Sanity: solo textos, sin vacíos ni repetidos. */
export function cleanNeighborhoods(items: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    const name = item.replace(/\s+/g, " ").trim();
    const key = neighborhoodKey(name);
    if (!name || name.length > NEIGHBORHOOD_MAX_LENGTH || seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }
  return result;
}

/** El barrio tal como figura en la lista del local, o null si no está. */
export function findNeighborhood(neighborhoods: readonly string[], value: string | null | undefined): string | null {
  if (!value) return null;
  const key = neighborhoodKey(value);
  return neighborhoods.find((n) => neighborhoodKey(n) === key) ?? null;
}
