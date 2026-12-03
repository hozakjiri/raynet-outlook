// Vygeneruje manifest.xml z manifest.template.xml.
// Použití:  node scripts/build-manifest.mjs <host> [addin-guid]
//   např.   node scripts/build-manifest.mjs raynet-addin.azurestaticapps.net
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";

const [host, addinIdArg] = process.argv.slice(2);
if (!host) {
  console.error("Použití: node scripts/build-manifest.mjs <host bez https://> [addin-guid]");
  process.exit(1);
}

// ID doplňku musí zůstat stejné i při dalších buildech → uložíme ho do .addin-id
let addinId = addinIdArg;
if (!addinId) {
  addinId = existsSync(".addin-id") ? readFileSync(".addin-id", "utf8").trim() : randomUUID();
}
writeFileSync(".addin-id", addinId);

const out = readFileSync("manifest.template.xml", "utf8")
  .replaceAll("{{HOST}}", host.replace(/^https?:\/\//, "").replace(/\/$/, ""))
  .replaceAll("{{ADDIN_ID}}", addinId);

writeFileSync("manifest.xml", out);

// Adresa API pro odesílací událost v klasickém Outlooku (tam není „location“) – udržet v souladu s hostem
const leFile = "web/src/launchevent.js";
const le = readFileSync(leFile, "utf8");
const cleanHost = host.replace(/^https?:\/\//, "").replace(/\/$/, "");
const leNew = le.replace(/var RAYNET_API_FALLBACK = "[^"]*";/, `var RAYNET_API_FALLBACK = "https://${cleanHost}";`);
if (leNew !== le) {
  writeFileSync(leFile, leNew);
  console.log(`launchevent.js: API → https://${cleanHost} (nezapomeňte nahrát na GitHub)`);
}
console.log(`manifest.xml vytvořen (host=${host}, addinId=${addinId})`);
