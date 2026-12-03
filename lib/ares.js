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
    // Člen skupiny DPH nemá vlastní DIČ – ARES uvádí DIČ skupiny (dicSkDph)
    taxNumber: d.dic || d.dicSkDph || null,
    vatGroup: !d.dic && !!d.dicSkDph,
    address: {
      street: [s.nazevUlice || s.nazevCastiObce, cislo].filter(Boolean).join(" ") || null,
      city: s.nazevObce || null,
      zipCode: s.psc ? String(s.psc).replace(/^(\d{3})(\d{2})$/, "$1 $2") : null,
      country: s.kodStatu || "CZ",
    },
  };
}

function mapSubject(d) {
  const s = d.sidlo || {};
  const cislo = [s.cisloDomovni, s.cisloOrientacni].filter(Boolean).join("/");
  return {
    name: d.obchodniJmeno,
    regNumber: d.ico,
    taxNumber: d.dic || d.dicSkDph || null,
    vatGroup: !d.dic && !!d.dicSkDph,
    address: {
      street: [s.nazevUlice || s.nazevCastiObce, cislo].filter(Boolean).join(" ") || null,
      city: s.nazevObce || null,
      zipCode: s.psc ? String(s.psc).replace(/^(\d{3})(\d{2})$/, "$1 $2") : null,
      country: s.kodStatu || "CZ",
    },
    addressText: s.textovaAdresa || null,
  };
}

/** Hledání firem v ARES podle obchodního jména (max. 10 výsledků). */
export async function aresSearchByName(name) {
  const q = String(name || "").trim();
  if (q.length < 3) throw new Error("Zadejte aspoň 3 znaky názvu firmy");
  const res = await fetch(ARES + "vyhledat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ obchodniJmeno: q, start: 0, pocet: 10 }),
  });
  if (res.status === 400 || res.status === 404) return [];
  if (!res.ok) throw new Error(`ARES neodpovídá (HTTP ${res.status})`);
  const d = await res.json();
  return (d.ekonomickeSubjekty || []).map(mapSubject);
}
