import { isManualErp } from "@/lib/erp";

/** Avisa cuando la tienda no usa lo que se carga en el panel (ERP_MODE distinto de manual). */
export default function ManualModeNotice() {
  if (isManualErp()) return null;
  return (
    <p role="status" className="mt-3 rounded-xl border-2 border-ink bg-mustard-soft p-3">
      <strong>La tienda está usando datos simulados (ERP_MODE=fake).</strong> Lo que cargues acá queda guardado, pero la
      web no lo muestra hasta configurar <code>ERP_MODE=manual</code>.
    </p>
  );
}
