import "server-only";
import { getAdmin } from "./auth";

/**
 * Nombre de quien hace un cambio en el panel, para el historial de precios y
 * stock y las importaciones: el usuario con la sesión iniciada. Las acciones
 * llaman antes a requireAdmin(); si no hubiera sesión, devuelve "desconocido".
 */
export async function currentActor(): Promise<string> {
  const admin = await getAdmin();
  return admin ? admin.username : "desconocido";
}
