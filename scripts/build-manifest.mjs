// Vygeneruje manifest.xml z manifest.template.xml.
// Použití:  node scripts/build-manifest.mjs <host> [addin-guid]
//   např.   node scripts/build-manifest.mjs raynet-addin.azurestaticapps.net
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";

const [host, addinIdArg] = process.argv.slice(2);
if (!host) {
  console.error("Použití: node scripts/build-manifest.mjs <host[/cesta] bez https://> [addin-guid]");
  process.exit(1);
}

// ID doplňku musí zůstat stejné i při dalších buildech → uložíme ho do .addin-id
let addinId = addinIdArg;
if (!addinId) {
  addinId = existsSync(".addin-id") ? readFileSync(".addin-id", "utf8").trim() : randomUUID();
}
writeFileSync(".addin-id", addinId);

const cleanHost = host.replace(/^https?:\/\//, "").replace(/\/$/, ""); // např. hozakjiri.github.io/raynet-outlook
const origin = "https://" + cleanHost.split("/")[0];
const out = readFileSync("manifest.template.xml", "utf8")
  .replaceAll("{{ORIGIN}}", origin)
  .replaceAll("{{HOST}}", cleanHost)
  .replaceAll("{{ADDIN_ID}}", addinId);

writeFileSync("manifest.xml", out);
