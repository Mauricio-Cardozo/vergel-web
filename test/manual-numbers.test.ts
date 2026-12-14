import { describe, expect, it } from "vitest";
import {
  decimalPlaces,
  formatDecimalAr,
  parseArNumber,
  priceText,
  stockText,
  toFixedText,
  trimDecimalText,
} from "@/lib/manual/numbers";

/** Lee y devuelve el número con hasta 3 decimales, o el estado si no es "ok". */
function read(raw: string): string {
  const parsed = parseArNumber(raw);
  if (parsed.status !== "ok") return parsed.status;
  return trimDecimalText(toFixedText(parsed.value, 3));
}

describe("números escritos en Argentina", () => {
  it.each([
    ["1.234,50", "1234.5"],
    ["$ 1.234,50", "1234.5"],
    ["$1.234,50", "1234.5"],
    ["ARS 1.234,50", "1234.5"],
    ["1.234,50 $", "1234.5"],
    [" $ 1.234,50", "1234.5"], // espacios duros como los de Excel
    ["1234,5", "1234.5"],
    ["1234.5", "1234.5"],
    ["1,5", "1.5"],
    [",5", "0.5"],
    ["5,", "5"],
    ["1.234", "1234"],
    ["12.345", "12345"],
    ["0.500", "0.5"],
    ["1234.567", "1234.567"],
    ["1.2345", "1.235"], // el ayudante redondea a 3 decimales
    ["1,234.50", "1234.5"],
    ["1.234.567,89", "1234567.89"],
    ["1.234.567", "1234567"],
    ["1,234,567", "1234567"],
    ["1 234,50", "1234.5"],
    ["007", "7"],
    ["0", "0"],
    ["2200", "2200"],
  ])("lee %j como %s", (raw, expected) => {
    expect(read(raw)).toBe(expected);
  });

  it.each(["", "   ", " "])("vacío: %j", (raw) => {
    expect(parseArNumber(raw).status).toBe("empty");
  });

  it.each(["abc", "12a", "1,2,3.4,5", "1.23.4", "12.34.56", "1e5", "1,23E+05", "#N/A", ".", "$", "--5", "1,2.3"])(
    "inválido: %j",
    (raw) => {
      expect(parseArNumber(raw).status).toBe("invalid");
    },
  );

  it("marca los negativos y no confunde -0", () => {
    const negative = parseArNumber("-1.234,5");
    expect(negative.status === "ok" && negative.value.negative).toBe(true);
    const parens = parseArNumber("(15)");
    expect(parens.status === "ok" && parens.value.negative).toBe(true);
    const zero = parseArNumber("-0");
    expect(zero.status === "ok" && zero.value.negative).toBe(false);
  });

  it("cuenta los decimales que importan", () => {
    const parsed = parseArNumber("1234,50");
    expect(parsed.status === "ok" && decimalPlaces(parsed.value)).toBe(1);
    const kilos = parseArNumber("1,125");
    expect(kilos.status === "ok" && decimalPlaces(kilos.value)).toBe(3);
  });

  it("redondea la mitad hacia arriba sin errores de coma flotante", () => {
    const fixed = (raw: string, decimals: number) => {
      const parsed = parseArNumber(raw);
      return parsed.status === "ok" ? toFixedText(parsed.value, decimals) : parsed.status;
    };
    expect(fixed("1,005", 2)).toBe("1.01");
    expect(fixed("1,004", 2)).toBe("1.00");
    expect(fixed("9,999", 2)).toBe("10.00");
    expect(fixed("0,0049", 2)).toBe("0.00");
    expect(fixed("1234,5", 2)).toBe("1234.50");
    expect(fixed("2,5", 0)).toBe("3");
  });
});

describe("formato de salida", () => {
  it("texto canónico para guardar y comparar", () => {
    expect(priceText(1234.5)).toBe("1234.50");
    expect(priceText({ toFixed: (d: number) => (2200).toFixed(d) })).toBe("2200.00");
    expect(stockText(12)).toBe("12");
    expect(stockText(1.5)).toBe("1.5");
    expect(stockText("0.125")).toBe("0.125");
  });

  it("coma decimal y sin miles, para campos y CSV", () => {
    expect(formatDecimalAr(1234.5, 2, 2)).toBe("1234,50");
    expect(formatDecimalAr(2200, 2, 2)).toBe("2200,00");
    expect(formatDecimalAr(12, 0, 3)).toBe("12");
    expect(formatDecimalAr(1.5, 0, 3)).toBe("1,5");
    expect(formatDecimalAr("0.125", 0, 3)).toBe("0,125");
  });

  it("lo que formatea se vuelve a leer igual", () => {
    for (const value of [0.5, 1, 12.25, 1234.5, 9999999.99]) {
      expect(Number(read(formatDecimalAr(value, 2, 2)))).toBe(value);
    }
  });
});
