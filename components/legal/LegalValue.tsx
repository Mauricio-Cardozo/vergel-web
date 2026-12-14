/** Un dato del vendedor, o un aviso claro si el local todavía no lo cargó en Sanity. */
export default function LegalValue({ value }: { value: string | null }) {
  if (value) return <>{value}</>;
  return (
    <span className="rounded-md border-2 border-alert bg-alert-soft px-1.5 text-sm font-bold text-alert">
      Dato a completar
    </span>
  );
}
