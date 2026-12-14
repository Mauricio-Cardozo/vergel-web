import type { ProductFormDefaults } from "@/components/admin/ProductEditForm";
import { formatPrice } from "@/lib/format";
import type { ChangeField, ChangeSource } from "./history";
import { formatDecimalAr } from "./numbers";

// Textos y formatos para mostrar precio, stock e historial en el panel.

const stockNumber = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });

export function formatStock(value: number | string, unit: string): string {
  const text = stockNumber.format(Number(value));
  return unit === "kg" ? `${text} kg` : `${text} u.`;
}

export const FIELD_LABEL: Record<ChangeField, string> = {
  price: "Precio",
  listPrice: "Precio de lista",
  stock: "Stock",
  active: "Se vende",
  name: "Nombre",
  unit: "Unidad",
};

export const SOURCE_LABEL: Record<ChangeSource, string> = {
  panel: "Panel",
  csv: "Importación CSV",
  "venta-web": "Venta web",
};

export function formatChangeValue(field: string, value: string | null, unit = "unidad"): string {
  if (value === null) return "—";
  switch (field) {
    case "price":
    case "listPrice":
      return formatPrice(Number(value));
    case "stock":
      return formatStock(value, unit);
    case "active":
      return value === "true" ? "Sí" : "No";
    case "unit":
      return value === "kg" ? "kg" : "unidad";
    default:
      return value;
  }
}

interface ManualValues {
  name: string;
  price: string;
  listPrice: string | null;
  stock: string;
  unit: string;
  active: boolean;
}

/** Valores para precargar el formulario: los cargados o, si no hay, el nombre de la ficha. */
export function formDefaults(name: string, manual: ManualValues | null): ProductFormDefaults {
  if (!manual) return { name, price: "", listPrice: "", stock: "", unit: "unidad", active: true };
  return {
    name: manual.name,
    price: formatDecimalAr(manual.price, 2, 2),
    listPrice: manual.listPrice ? formatDecimalAr(manual.listPrice, 2, 2) : "",
    stock: formatDecimalAr(manual.stock, 0, 3),
    unit: manual.unit === "kg" ? "kg" : "unidad",
    active: manual.active,
  };
}

/** Avisos de por qué un producto no se vende o no se muestra en la web. */
export type ProductFlag = "sin-precio" | "precio-cero" | "inactivo" | "sin-ficha";

export const FLAG_LABEL: Record<ProductFlag, string> = {
  "sin-precio": "Sin precio: no se vende",
  "precio-cero": "Precio 0: no se vende",
  inactivo: "Inactivo: no se vende",
  "sin-ficha": "Sin ficha en Sanity: no se muestra",
};
