import "server-only";

/**
 * Nombre de quien hace un cambio en el panel, para el historial de precios y
 * stock y las importaciones. Hoy hay una sola contraseña compartida, así que
 * siempre es "admin". Cuando lleguen los usuarios del panel, tiene que
 * devolver el nombre de la persona con la sesión iniciada (el usuario que
 * devuelva requireAdmin()).
 */
export async function currentActor(): Promise<string> {
  return "admin";
}
