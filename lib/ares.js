// Načtení firmy z ARES (veřejný registr ekonomických subjektů ČR) podle IČO.
const ARES = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/";

export async function aresByIco(ico) {
  const clean = String(ico || "").replace(/\s/g, "");
  if (!/^\d{6,8}$/.test(clean)) throw new Error("IČO musí mít 6–8 číslic");
  const res = await fetch(ARES + clean.padStart(8, "0"), { headers: { Accept: "application/json" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`ARES neodpovídá (HTTP ${res.status})`);
  const d = await res.json();
  const s = d.sidlo || {};
  const cislo = [s.cisloDomovni, s.cisloOrientacni].filter(Boolean).join("/");
  return {
    name: d.obchodniJmeno,
    regNumber: d.ico,
    taxNumber: d.dic || null,
    address: {
      street: [s.nazevUlice || s.nazevCastiObce, cislo].filter(Boolean).join(" ") || null,
      city: s.nazevObce || null,
      zipCode: s.psc ? String(s.psc).replace(/^(\d{3})(\d{2})$/, "$1 $2") : null,
      country: s.kodStatu || "CZ",
    },
  };
}
