// Estado que devuelven las acciones del panel a sus formularios (useActionState).

export interface FormState {
  error: string | null;
  message: string | null;
  /** Lo que se escribió (nunca contraseñas), para no perderlo al mostrar un error. */
  values?: Record<string, string>;
}

export const INITIAL_FORM_STATE: FormState = { error: null, message: null };
