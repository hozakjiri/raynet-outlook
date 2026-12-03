// Živé ověření proti RAYNET CRM – ve výchozím stavu POUZE ČTE.
// Token se bere z proměnné prostředí, nikam se neukládá.
//
//   PowerShell:  $env:RAYNET_TOKEN="v2…"; $env:RAYNET_INSTANCE="technotrade"; node scripts/smoke-test.mjs
//   bash:        RAYNET_TOKEN="v2…" RAYNET_INSTANCE="technotrade" node scripts/smoke-test.mjs
//
// Volitelně:  --email jan@firma.cz   … vyhledá osobu/firmu podle e-mailu
//             --write                … založí testovací ÚKOL na zítra (pak ho v Raynetu smažte)

import { createClient } from "../lib/raynet.js";
import { parseRaynetToken } from "../lib/token.js";

const token = (process.env.RAYNET_TOKEN || "").replace(/^Bearer\s+/i, "").trim();
const instance = (process.env.RAYNET_INSTANCE || "").trim() || null;
if (!token) {
  console.error("Nastavte RAYNET_TOKEN (Bearer token z Raynetu).");
  process.exit(1);
}
const args = process.argv.slice(2);
const email = args.includes("--email") ? args[args.indexOf("--email") + 1] : null;
const write = args.includes("--write");

const parsed = parseRaynetToken(token);
console.log("Token:", parsed ? `uživatel ${parsed.user}` : "nelze rozbalit (použije se tak, jak je)");
const rn = createClient({ token, user: parsed?.user, instance });

const pad = (n) => String(n).padStart(2, "0");
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
let failures = 0;

async function step(name, fn) {
  try {
    const r = await fn();
    console.log(`✓ ${name}:`, typeof r === "string" ? r : JSON.stringify(r).slice(0, 300));
    return r;
  } catch (e) {
    failures++;
    console.log(`✗ ${name}: ${e.message}${e.status ? " (HTTP " + e.status + ")" : ""}`);
    return null;
  }
}

const ownerId = await step("Přihlášení + vlastník (userAccount)", () => rn.findOwnerPersonId());
await step("Fáze OP", async () => (await rn.listPhases()).map((p) => p.name).join(", "));
const now = new Date();
const in14 = new Date(now.getTime() + 14 * 864e5);
await step("Moje aktivity na 14 dní (kalendář)", async () => {
  const a = await rn.listActivities({ ownerId, from: fmt(now), till: fmt(in14), limit: 10 });
  return `${a.length} položek` + (a[0] ? ` – první: ${a[0].typeLabel} „${a[0].title}“ ${a[0].scheduledFrom}` : "");
});
if (email) {
  const person = await step(`Osoba podle e-mailu ${email}`, () => rn.findPersonByEmail(email));
  const companies = await step("Firmy podle e-mailu/domény", () => rn.findCompaniesForEmail(email, person));
  if (companies?.[0]) {
    await step(`Otevřené OP firmy ${companies[0].name}`, async () => (await rn.listBusinessCases(companies[0].id)).map((b) => b.name));
    await step("Aktivity firmy", async () => (await rn.listActivities({ companyId: companies[0].id, limit: 5 })).length + " položek");
  }
}
if (write && ownerId) {
  const tomorrow = new Date(now.getTime() + 864e5);
  tomorrow.setHours(9, 0, 0, 0);
  await step("ZÁPIS: testovací úkol", async () => {
    const id = await rn.createTask({ title: "TEST – Raynet pro Outlook (smazat)", priority: "MINOR", owner: ownerId, resolver: ownerId, deadline: fmt(tomorrow) });
    return `úkol #${id} ${rn.url("Task", id) || ""}`;
  });
}
console.log(failures ? `\n${failures} kontrol selhalo.` : "\nVše v pořádku.");
process.exit(failures ? 1 : 0);
