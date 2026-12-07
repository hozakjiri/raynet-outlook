// Logika doplňku nad Raynet API. Běží přímo v Outlooku (panel i odesílací událost).
// Přihlašovací údaje se předávají jako „hlavičky“ požadavku (nikam se neukládají):
//   X-Raynet-Token                                  – Raynet API token (Bearer), nebo
//   X-Raynet-Instance + X-Raynet-User + X-Raynet-Key – klasické údaje
//   X-Raynet-Instance je i v režimu tokenu volitelný (pro odkazy do Raynetu).
import { createClient, RaynetError, FREEMAIL, emailDomain, findBcCode } from "./raynet.js";
import { parseRaynetToken } from "./token.js";
import { aresByIco, aresSearchByName } from "./ares.js";
import { base64ToBytes } from "./bytes.js";
import { textToHtml, toRaynetHtml, emailActivityText } from "./html.js";

const MAX_TEXT = 10000;
const MAX_EML_BYTES = 20 * 1024 * 1024;

export class InputError extends Error {}
const json = (status, body) => ({ status, jsonBody: body });

function credentials(request) {
  const instance = (request.headers.get("x-raynet-instance") || "").trim().toLowerCase() || null;
  if (instance && !/^[a-z0-9._-]{1,64}$/.test(instance)) throw new InputError("Neplatný název instance.");
  const token = (request.headers.get("x-raynet-token") || "").trim().replace(/^Bearer\s+/i, "");
  if (token) {
    if (!/^[A-Za-z0-9_-]{20,2000}$/.test(token)) throw new InputError("Neplatný formát API tokenu.");
    const parsed = parseRaynetToken(token);
    const user = parsed?.user || (request.headers.get("x-raynet-user") || "").trim();
    if (!user) throw new InputError("Z tokenu nejde zjistit uživatele – vyplňte v Nastavení i přihlašovací e-mail.");
    return { token, user, instance };
  }
  const user = (request.headers.get("x-raynet-user") || "").trim();
  const apiKey = (request.headers.get("x-raynet-key") || "").trim();
  if (!instance || !user || !apiKey)
    throw new InputError("Doplňte v Nastavení API token, nebo instanci + přihlašovací e-mail + API klíč.");
  return { instance, user, apiKey };
}

function handler(fn) {
  return async (request, context) => {
    try {
      const creds = credentials(request);
      // Odkazy do Raynetu: název instance vždy podle tokenu (ne podle ručně vyplněného – mohl být starý/špatný)
      if (creds.token) creds.instance = (await realInstance(creds)) || creds.instance;
      const rn = createClient(creds);
      return await fn({ request, context, rn, creds });
    } catch (e) {
      if (e instanceof InputError) return json(400, { error: e.message });
      if (e instanceof RaynetError) {
        context.warn("Raynet error", e.status, e.message); // bez údajů uživatele
        return json(e.status === 401 || e.status === 403 ? 401 : 502, { error: "Raynet: " + e.message });
      }
      context.error(e);
      // fetch selhal úplně (výpadek spojení, Raynet odmítl bez hlaviček CORS – typicky přetížení)
      if (e instanceof TypeError && /fetch|network|load failed/i.test(e.message))
        return json(503, { error: "Raynet teď neodpověděl (krátký výpadek spojení nebo přetížení). Zkuste to prosím znovu za pár sekund." });
      return json(500, { error: e.message || "Neočekávaná chyba" });
    }
  };
}

const instanceCache = new Map(); // token → { at, name }
async function realInstance(creds) {
  const c = instanceCache.get(creds.token);
  if (c && Date.now() - c.at < 60 * 60 * 1000) return c.name;
  try {
    const { instance } = await createClient({ ...creds, instance: null }).securityInfo();
    const name = instance && /^[a-z0-9._-]{1,64}$/i.test(instance) ? instance.toLowerCase() : null;
    instanceCache.set(creds.token, { at: Date.now(), name });
    return name;
  } catch (e) {
    if (e instanceof RaynetError && (e.status === 401 || e.status === 403)) throw e;
    return null; // nedostupné → použije se název z Nastavení
  }
}

async function requireOwner(rn) {
  const ownerId = await rn.findOwnerPersonId();
  if (!ownerId) throw new InputError("Váš uživatel nebyl v Raynetu nalezen – zkontrolujte údaje v Nastavení.");
  return ownerId;
}

const txt = (s, n = MAX_TEXT) => (s == null ? undefined : String(s).slice(0, n));
const num = (v) => (v === null || v === undefined || v === "" ? undefined : Number(v));

/**
 * Firma + osoba: existuje → použít, neexistuje → založit.
 * body.companyId | body.newCompany{…},  body.personId | body.newPerson{…}
 */
export async function resolveParties(rn, b, context) {
  const report = { company: null, person: null };

  let companyId = num(b.companyId) || null;
  if (companyId) {
    report.company = { id: companyId, action: "existing" };
  } else if (b.newCompany?.name?.trim()) {
    const nc = b.newCompany;
    let found = null, how = null;
    if (nc.regNumber && (found = await rn.findCompanyByRegNumber(nc.regNumber))) how = "IČO";
    if (!found && (found = await rn.findCompanyByExactName(nc.name))) how = "názvu";
    if (!found && b.newPerson?.email) {
      const cands = await rn.findCompaniesForEmail(b.newPerson.email, null);
      if (cands.length === 1) (found = cands[0]), (how = cands[0].matchedBy);
    }
    if (found) {
      companyId = found.id;
      report.company = { id: found.id, name: found.name, action: "matched", how };
    } else {
      companyId = await rn.createCompany(nc, b.companyDefaults || {});
      report.company = { id: companyId, name: nc.name, action: "created" };
    }
  }

  let personId = num(b.personId) || null;
  if (personId) {
    report.person = { id: personId, action: "existing" };
  } else if (b.newPerson?.lastName?.trim()) {
    const np = b.newPerson;
    const found = np.email ? await rn.findPersonByEmail(np.email) : null;
    if (found) {
      personId = found.id;
      report.person = { id: found.id, name: found.name, action: "matched", how: "e-mailu" };
      if (!found.company && companyId) {
        try {
          await rn.addPersonToCompany(found.id, companyId, np.position);
        } catch (e) {
          context.warn("Vazba osoba–firma selhala", e.message);
        }
      }
    } else {
      personId = await rn.createPerson(np, companyId);
      report.person = { id: personId, name: [np.firstName, np.lastName].filter(Boolean).join(" "), action: "created" };
    }
  }
  if (report.company) report.company.url = rn.url("Company", companyId);
  if (report.person) report.person.url = rn.url("Person", personId);
  return { companyId, personId, report };
}

async function attachEml(rn, entity, id, eml, warnings) {
  if (!eml?.base64) return;
  try {
    const buffer = base64ToBytes(eml.base64);
    if (buffer.length > MAX_EML_BYTES) return warnings.push("E-mail je větší než 20 MB, nepřiložen – přílohy uložte do Raynetu ručně.");
    await rn.attachFile(entity, id, { fileName: safeFileName(eml.fileName || "email"), contentType: "message/rfc822", buffer });
  } catch (e) {
    warnings.push("E-mail se nepodařilo přiložit: " + e.message);
  }
}

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_FILES_TOTAL = 40 * 1024 * 1024;

/** Přílohy e-mailu (files: [{ name, contentType, base64 }]) → soubory u záznamu v Raynetu. Vrací počet nahraných. */
async function attachFiles(rn, entity, id, files, warnings) {
  if (!id || !Array.isArray(files) || !files.length) return 0;
  let done = 0, total = 0;
  for (const f of files.slice(0, 30)) {
    try {
      const buffer = base64ToBytes(f.base64);
      if (buffer.length > MAX_FILE_BYTES) {
        warnings.push(`Příloha „${f.name}“ je větší než 20 MB – nenahrána.`);
        continue;
      }
      if ((total += buffer.length) > MAX_FILES_TOTAL) {
        warnings.push("Přílohy dohromady přesahují 40 MB – zbylé nenahrány.");
        break;
      }
      await rn.attachFile(entity, id, {
        fileName: String(f.name || "priloha").replace(/[\\/:*?"<>|\r\n]+/g, "_").slice(0, 150),
        contentType: f.contentType || "application/octet-stream",
        buffer,
      });
      done++;
    } catch (e) {
      warnings.push(`Přílohu „${f.name}“ se nepodařilo nahrát: ${e.message}`);
    }
  }
  return done;
}

/**
 * Uložit e-mail do Raynetu.
 * 1) Když ho Raynet už má ze synchronizace pošty (pěkně formátovaný, s přílohami), jen ho připojí ke klientovi a OP.
 * 2) Jinak založí e-mailovou aktivitu přes API – ta je v Raynetu „Nepodporovaný e-mail“ a Raynet z ní
 *    odstraní veškeré formátování i řádky, proto jde jen stručný text.
 * Vrací { id, linked } nebo null.
 */
async function logEmail(rn, { ownerId, companyId, personId, businessCaseId, subject, body, html, date }, warnings, { trySynced = true } = {}) {
  if (trySynced) {
    try {
      const synced = await rn.findSyncedEmail(subject, date);
      if (synced) {
        if (businessCaseId && synced.businessCase && synced.businessCase !== businessCaseId)
          warnings.push("E-mail byl v Raynetu připojený k jinému OP – teď je připojený k vybranému.");
        await rn.linkEmail(synced.id, {
          company: companyId || undefined,
          businessCase: businessCaseId || undefined,
        });
        return { id: synced.id, linked: true };
      }
    } catch (e) {
      // dohledání je jen vylepšení – při chybě se založí kopie
    }
  }
  try {
    const id = await rn.createEmailActivity({
      title: txt(subject || "(bez předmětu)", 255),
      priority: "DEFAULT",
      owner: ownerId,
      company: companyId || undefined,
      person: personId || undefined,
      businessCase: businessCaseId || undefined,
      scheduledFrom: date || undefined,
      scheduledTill: date || undefined,
      description: emailActivityText({ text: body, html }, 8000, { latestOnly: true }) || undefined,
    });
    return id ? { id, linked: false } : null;
  } catch (e) {
    warnings.push("E-mailovou aktivitu se nepodařilo vytvořit: " + e.message);
    return null;
  }
}

// =============================== ENDPOINTY ===============================

// GET /api/config → ověří údaje, vrátí vlastníka a fáze OP
export const config = handler(async ({ rn, creds }) => {
  const [ownerId, phases, types, categories] = await Promise.all([rn.findOwnerPersonId(), rn.listPhases(), rn.listTypes(), rn.listActivityCategories()]);
  return json(200, { ownerId, phases, types, categories, user: creds.user, instance: creds.instance });
});

// GET /api/lookup?email=… → osoba + kandidátní firmy podle e-mailu
export const lookup = handler(async ({ request, rn }) => {
  const email = (request.query.get("email") || "").trim().toLowerCase();
  const name = (request.query.get("name") || "").trim();
  const domain = emailDomain(email);
  const freemail = FREEMAIL.has(domain);
  // Vše souběžně: osoba podle e-mailu, firmy podle e-mailu/domény, osoby podle jména, podobné názvy firem
  const personP = rn.findPersonByEmail(email);
  const [person, companies, byName, similar] = await Promise.all([
    personP,
    rn.findCompaniesForEmail(email, personP),
    name ? rn.findPersonsByName(name).catch(() => []) : [],
    domain && !freemail ? rn.suggestCompaniesForDomain(domain).catch(() => []) : [],
  ]);
  const known = new Set(companies.map((c) => c.id));
  return json(200, {
    email,
    person,
    companies,
    // návrhy jen když nic přesného nenalezeno
    suggestions: companies.length ? [] : similar.filter((c) => !known.has(c.id)),
    personCandidates: person ? [] : byName,
    domain,
    freemail,
  });
});

// GET /api/companies?q=…
export const companies = handler(async ({ request, rn }) => json(200, await rn.searchCompanies(request.query.get("q") || "")));

// GET /api/ares?ico=…   → jedna firma podle IČO (+ zda už je v Raynetu)
// GET /api/ares?name=…  → seznam firem podle názvu (+ zda už jsou v Raynetu)
export const ares = handler(async ({ request, rn }) => {
  const name = request.query.get("name");
  if (name) {
    let list;
    try {
      list = await aresSearchByName(name);
    } catch (e) {
      throw new InputError(e.message);
    }
    // Vyhledávání v ARES nevrací DIČ → doplnit z detailu subjektu; současně ověřit, zda už je firma v Raynetu
    const withExisting = await Promise.all(
      list.slice(0, 10).map(async (f) => {
        const [detail, existing] = await Promise.all([
          f.taxNumber ? null : aresByIco(f.regNumber).catch(() => null),
          rn.findCompanyByRegNumber(f.regNumber).catch(() => null),
        ]);
        return { ...f, taxNumber: f.taxNumber || detail?.taxNumber || null, vatGroup: f.vatGroup || !!detail?.vatGroup, existing };
      }),
    );
    return json(200, withExisting);
  }
  let data;
  try {
    data = await aresByIco(request.query.get("ico") || "");
  } catch (e) {
    throw new InputError(e.message);
  }
  if (!data) return json(404, { error: "IČO v ARES nenalezeno" });
  const existing = await rn.findCompanyByRegNumber(data.regNumber);
  return json(200, { ...data, existing });
});

// GET /api/client?companyId=… → otevřené OP + nadcházející a poslední aktivity firmy
export const client = handler(async ({ request, rn }) => {
  const companyId = num(request.query.get("companyId"));
  if (!companyId) throw new InputError("Chybí companyId");
  const now = request.query.get("now") || undefined; // "YYYY-MM-DD HH:mm" v čase uživatele
  const [businessCases, upcoming, recent] = await Promise.all([
    rn.listBusinessCases(companyId),
    rn.listActivities({ companyId, from: now, limit: 10, sortDirection: "ASC", openOnly: true }).catch(() => []),
    rn.listActivities({ companyId, till: now, limit: 5, sortDirection: "DESC", types: ["Meeting", "Task", "PhoneCall", "Email"] }).catch(() => []),
  ]);
  return json(200, {
    companyUrl: rn.url("Company", companyId),
    businessCases: businessCases.map((b) => ({ ...b, url: rn.url("BusinessCase", b.id) })),
    upcoming,
    recent,
  });
});

// GET /api/agenda?from=…&till=… → moje aktivity (schůzky, úkoly, telefonáty) v období
export const agenda = handler(async ({ request, rn }) => {
  const ownerId = await requireOwner(rn);
  const items = await rn.listActivities({
    ownerId,
    from: request.query.get("from") || undefined,
    till: request.query.get("till") || undefined,
    limit: 100,
    types: ["Meeting", "Task", "PhoneCall"],
  });
  return json(200, items);
});

// POST /api/businesscase → nový OP (+ firma/osoba podle potřeby, .eml, e-mailová aktivita)
export const businesscase = handler(async ({ request, context, rn }) => {
  const b = await request.json();
  if (!b.name?.trim()) throw new InputError("Vyplňte předmět obchodního případu");
  if (!b.companyId && !b.newCompany?.name?.trim()) throw new InputError("Vyberte firmu nebo vyplňte název nové firmy");
  const ownerId = await requireOwner(rn);
  const { companyId, personId, report } = await resolveParties(rn, b, context);

  const value = num(b.estimatedValue);
  const bcData = Object.fromEntries(
      Object.entries({
        name: txt(b.name.trim(), 255),
        company: companyId,
        owner: ownerId,
        person: personId || undefined,
        businessCaseType: num(b.typeId),
        businessCasePhase: num(b.phaseId),
        estimatedValue: value,
        totalAmount: value,
        validFrom: new Date().toISOString().slice(0, 10),
        scheduledEnd: b.scheduledEnd || undefined,
        description: b.description ? textToHtml(txt(b.description)) : undefined,
      }).filter(([, v]) => v !== undefined),
  );
  let id;
  try {
    id = await rn.createBusinessCase(bcData);
  } catch (e) {
    // typ obchodu není v API dokumentovaný – kdyby ho Raynet odmítl, typ určí zvolený stav
    if (!bcData.businessCaseType || !(e instanceof RaynetError) || e.status !== 400) throw e;
    delete bcData.businessCaseType;
    id = await rn.createBusinessCase(bcData);
  }
  const warnings = [];
  const mail = b.createEmailActivity
    ? await logEmail(rn, { ownerId, companyId, personId, businessCaseId: id, subject: b.emailSubject || b.name, body: b.emailBody || b.description, html: b.emailHtml, date: b.emailDate }, warnings)
    : null;
  // e-mail ze synchronizace už přílohy má – znovu je nenahrávat (šetří úložiště Raynetu)
  let filesAttached = 0;
  if (!mail?.linked) {
    await attachEml(rn, "businessCase", id, b.eml, warnings);
    filesAttached = await attachFiles(rn, "businessCase", id, b.files, warnings);
  }
  const code = await bcCode(rn, id);
  return json(201, { id, code, name: b.name.trim(), url: rn.businessCaseUrl(id), filesAttached, emailLinked: mail ? mail.linked : undefined, ...report, warnings });
});

// POST /api/attach → e-mail k existujícímu OP (příloha, aktivita, volitelně posun fáze)
export const attach = handler(async ({ request, rn }) => {
  const b = await request.json();
  const bcId = num(b.businessCaseId);
  if (!bcId) throw new InputError("Vyberte obchodní případ");
  const ownerId = await requireOwner(rn);
  const warnings = [];
  const mail = b.createEmailActivity
    ? await logEmail(rn, { ownerId, companyId: num(b.companyId), personId: num(b.personId), businessCaseId: bcId, subject: b.emailSubject, body: b.emailBody, html: b.emailHtml, date: b.emailDate }, warnings)
    : null;
  let filesAttached = 0;
  if (!mail?.linked) {
    await attachEml(rn, "businessCase", bcId, b.eml, warnings);
    filesAttached = await attachFiles(rn, "businessCase", bcId, b.files, warnings);
  }
  if (b.phaseId) {
    try {
      await rn.setBusinessCasePhase(bcId, b.phaseId);
    } catch (e) {
      warnings.push("Fázi OP se nepodařilo změnit: " + e.message);
    }
  }
  const detail = await rn.getBusinessCase(bcId).catch(() => null);
  return json(200, { id: bcId, code: detail?.code || null, name: detail?.name || null, url: rn.businessCaseUrl(bcId), filesAttached, emailLinked: mail ? mail.linked : undefined, warnings });
});

// POST /api/task → úkol (řešitel = já, nebo zadaný)
export const task = handler(async ({ request, context, rn }) => {
  const b = await request.json();
  if (!b.title?.trim()) throw new InputError("Vyplňte název úkolu");
  if (!b.deadline) throw new InputError("Vyplňte termín úkolu");
  const ownerId = await requireOwner(rn);
  const { companyId, personId, report } = await resolveParties(rn, b, context);
  // Text úkolu: poznámka + (volitelně) celý formátovaný e-mail
  const note = b.description ? textToHtml(txt(b.description)) : "";
  const mail = b.includeEmail ? toRaynetHtml({ html: b.emailHtml, text: b.emailBody }) : "";
  const mailHead = b.includeEmail
    ? `<p><b>E-mail:</b> ${escapeHtmlLite(b.emailSubject || "")}${b.emailFrom ? " – od " + escapeHtmlLite(b.emailFrom) : ""}</p>`
    : "";
  const description = [note, mail ? "<hr>" + mailHead + mail : ""].filter(Boolean).join("") || undefined;
  const DT = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
  for (const k of ["deadline", "scheduledFrom", "scheduledTill", "completed"])
    if (b[k] && !DT.test(b[k])) throw new InputError("Neplatné datum: " + k);
  if (b.scheduledFrom && b.scheduledTill && b.scheduledTill < b.scheduledFrom) throw new InputError("Konec naplánování je dřív než začátek.");
  const assigner = num(b.ownerId) || ownerId; // Zadavatel
  const resolver = num(b.resolverId) || assigner; // Řešitel
  const tags = (Array.isArray(b.tags) ? b.tags : String(b.tags || "").split(","))
    .map((t) => txt(String(t).trim(), 60))
    .filter(Boolean)
    .slice(0, 20);
  const id = await rn.createTask({
    title: txt(b.title.trim(), 255),
    priority: ["MINOR", "DEFAULT", "CRITICAL"].includes(b.priority) ? b.priority : "DEFAULT",
    category: num(b.categoryId),
    owner: assigner,
    resolver,
    deadline: b.deadline,
    scheduledFrom: b.scheduledFrom || undefined,
    scheduledTill: b.scheduledTill || undefined,
    completed: b.completed || undefined,
    solution: b.completed && b.solution ? textToHtml(txt(b.solution)) : undefined,
    tags: tags.length ? tags : undefined,
    company: companyId || undefined,
    person: personId || undefined,
    businessCase: num(b.businessCaseId),
    description,
  });
  const warnings = [];
  // Soukromý úkol a dokončení jdou v Raynet API nastavit až úpravou
  if (b.personal || b.completed) {
    try {
      await rn.updateTask(id, { ...(b.personal ? { personal: true } : {}), ...(b.completed ? { status: "COMPLETED", completed: b.completed } : {}) });
    } catch (e) {
      warnings.push("Úkol je založený, ale " + (b.personal ? "soukromí" : "dokončení") + " se nepodařilo nastavit: " + e.message);
    }
  }
  const filesAttached = await attachFiles(rn, "task", id, b.files, warnings);
  await attachEml(rn, "task", id, b.eml, warnings);
  return json(201, { id, url: rn.url("Task", id), handedOver: resolver !== ownerId, filesAttached, ...report, warnings });
});

// POST /api/meeting → schůzka nebo telefonát; s raynetId = aktualizace existující schůzky
export const meeting = handler(async ({ request, context, rn }) => {
  const b = await request.json();
  if (!b.title?.trim()) throw new InputError("Vyplňte název");
  if (!b.scheduledFrom) throw new InputError("Vyplňte začátek");
  const ownerId = await requireOwner(rn);
  const kind = b.kind === "phonecall" ? "phonecall" : "meeting";
  const description = [b.place ? `Místo: ${b.place}` : null, b.attendees?.length ? `Účastníci: ${b.attendees.join(", ")}` : null, b.description]
    .filter(Boolean)
    .join("\n\n");

  // Aktualizace dříve uložené schůzky (vazba uložená u položky v Outlooku)
  if (b.raynetId && kind === "meeting") {
    try {
      await rn.updateMeeting(num(b.raynetId), {
        title: txt(b.title.trim(), 255),
        priority: "DEFAULT",
        scheduledFrom: b.scheduledFrom,
        scheduledTill: b.scheduledTill || undefined,
        meetingPlace: b.place || undefined,
        description: textToHtml(txt(description)),
      });
      return json(200, { id: num(b.raynetId), url: rn.url("Meeting", b.raynetId), action: "updated", warnings: [] });
    } catch (e) {
      if (e.status !== 404) throw e; // smazaná v Raynetu → založíme novou
    }
  }

  const { companyId, personId, report } = await resolveParties(rn, b, context);
  const data = {
    title: txt(b.title.trim(), 255),
    priority: "DEFAULT",
    owner: ownerId,
    company: companyId || undefined,
    person: personId || undefined,
    businessCase: num(b.businessCaseId),
    scheduledFrom: b.scheduledFrom,
    scheduledTill: b.scheduledTill || undefined,
    description: textToHtml(txt(description)),
  };
  const id = kind === "meeting" ? await rn.createMeeting({ ...data, meetingPlace: b.place || undefined }) : await rn.createPhoneCall(data);
  return json(201, { id, kind, url: rn.url(kind === "meeting" ? "Meeting" : "PhoneCall", id), action: "created", ...report, warnings: [] });
});

// GET /api/bcbycode?code=OP-26-148 → OP podle čísla (+ firma)
export const bcbycode = handler(async ({ request, rn }) => {
  const code = findBcCode(request.query.get("code"));
  if (!code) throw new InputError("Neplatné číslo OP");
  const bc = await rn.findBusinessCaseByCode(code);
  if (!bc) return json(404, { error: `${code} v Raynetu nenalezen` });
  return json(200, { ...bc, url: rn.businessCaseUrl(bc.id) });
});

// GET /api/users → kolegové v Raynetu (komu předat úkol)
export const users = handler(async ({ rn }) => {
  const [me, list] = await Promise.all([rn.findOwnerPersonId(), rn.listUsers()]);
  return json(200, { me, users: list });
});

// GET /api/overdue?today=YYYY-MM-DD → moje nedokončené úkoly po termínu
export const overdue = handler(async ({ request, rn }) => {
  const ownerId = await requireOwner(rn);
  const today = /^\d{4}-\d{2}-\d{2}$/.test(request.query.get("today") || "") ? request.query.get("today") : new Date().toISOString().slice(0, 10);
  return json(200, await rn.listOverdueTasks(ownerId, today));
});

// POST /api/taskupdate { id, action: "complete" | "postpone", deadline?, now? }
export const taskupdate = handler(async ({ request, rn }) => {
  const b = await request.json();
  const id = num(b.id);
  if (!id) throw new InputError("Chybí ID úkolu");
  if (b.action === "complete") {
    await rn.updateTask(id, { status: "COMPLETED", completed: b.now || undefined });
    return json(200, { id, status: "COMPLETED" });
  }
  if (b.action === "postpone") {
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(b.deadline || "")) throw new InputError("Neplatný nový termín");
    await rn.updateTask(id, { deadline: b.deadline });
    return json(200, { id, deadline: b.deadline });
  }
  throw new InputError("Neznámá akce");
});

// POST /api/emaillog → zalogovat e-mail (čtený i psaný) jako e-mailovou aktivitu, volitelně s .eml k OP
export const emaillog = handler(async ({ request, context, rn }) => {
  const b = await request.json();
  const ownerId = await requireOwner(rn);
  const { companyId, personId, report } = await resolveParties(rn, b, context);
  if (!companyId && !personId && !b.businessCaseId) throw new InputError("Vyberte firmu, osobu nebo OP, ke kterému e-mail patří");
  const warnings = [];
  // psaný e-mail v Raynetu ještě být nemůže
  const mail = await logEmail(rn, { ownerId, companyId, personId, businessCaseId: num(b.businessCaseId), subject: b.emailSubject, body: b.emailBody, html: b.emailHtml, date: b.emailDate }, warnings, { trySynced: !b.compose });
  if (!mail) throw new InputError(warnings.join(" "));
  const id = mail.id;
  let filesAttached = 0;
  if (!mail.linked) {
    if (b.businessCaseId) await attachEml(rn, "businessCase", num(b.businessCaseId), b.eml, warnings);
    // přílohy: k OP, je-li vybrán, jinak k e-mailové aktivitě
    filesAttached = b.businessCaseId
      ? await attachFiles(rn, "businessCase", num(b.businessCaseId), b.files, warnings)
      : await attachFiles(rn, "email", id, b.files, warnings);
  }
  return json(201, { id, url: rn.url("Email", id), filesAttached, emailLinked: mail.linked, ...report, warnings });
});

/**
 * POST /api/sendlog – volá se při odeslání e-mailu (Outlook OnMessageSend).
 * body: { recipients:[{email,name}], explicit: {companyId|newCompany, personId|newPerson, businessCaseId} | null,
 *         auto: bool, emailSubject, emailBody, emailDate }
 * explicit = uživatel u e-mailu zvolil „zalogovat po odeslání“ → zalogovat přesně tam.
 * auto     = automatický režim → zalogovat jen ke známému zákazníkovi (jednoznačná osoba/firma), nic nezakládat.
 */
export const sendlog = handler(async ({ request, context, rn }) => {
  const b = await request.json();
  const ownerId = await requireOwner(rn);
  const warnings = [];
  const mail = { subject: b.emailSubject, body: b.emailBody, html: b.emailHtml, date: b.emailDate };

  // Číslo OP v předmětu / textu → e-mail patří k tomuto OP
  const code = findBcCode(b.emailSubject, b.emailBody);
  const codeBc = code ? await rn.findBusinessCaseByCode(code).catch(() => null) : null;
  const followUpDays = num(b.explicit?.followUpDays);

  if (b.explicit) {
    const explicit = { ...b.explicit };
    if (!explicit.businessCaseId && codeBc) {
      explicit.businessCaseId = codeBc.id;
      if (!explicit.companyId && !explicit.newCompany && codeBc.company?.id) explicit.companyId = codeBc.company.id;
    }
    const { companyId, personId, report } = await resolveParties(rn, explicit, context);
    const bcId = num(explicit.businessCaseId);
    if (!companyId && !personId && !bcId) return json(200, { logged: false, reason: "bez cíle" });
    const id = (await logEmail(rn, { ownerId, companyId, personId, businessCaseId: bcId, ...mail }, warnings, { trySynced: false }))?.id;
    const filesAttached = id ? (bcId ? await attachFiles(rn, "businessCase", bcId, b.files, warnings) : await attachFiles(rn, "email", id, b.files, warnings)) : 0;
    const followUp = followUpDays ? await createFollowUp(rn, { ownerId, companyId, personId, businessCaseId: bcId, subject: b.emailSubject, days: followUpDays, now: b.emailDate }, warnings) : null;
    return json(id ? 201 : 200, { logged: !!id, id, mode: "explicit", businessCaseId: bcId || null, followUp, filesAttached, ...report, warnings });
  }

  // Automaticky: e-mail s číslem OP → k tomu OP (i když adresát v Raynetu není)
  if (b.auto && codeBc) {
    const id = (await logEmail(rn, { ownerId, companyId: codeBc.company?.id, businessCaseId: codeBc.id, ...mail }, warnings, { trySynced: false }))?.id;
    const filesAttached = id ? await attachFiles(rn, "businessCase", codeBc.id, b.files, warnings) : 0;
    return json(id ? 201 : 200, { logged: !!id, id, mode: "auto-op", businessCaseId: codeBc.id, code, filesAttached, warnings });
  }

  if (!b.auto) return json(200, { logged: false, reason: "vypnuto" });
  for (const r of (b.recipients || []).slice(0, 10)) {
    const email = String(r.email || "").trim().toLowerCase();
    if (!email) continue;
    const personP = rn.findPersonByEmail(email);
    const [person, companies] = await Promise.all([personP, rn.findCompaniesForEmail(email, personP)]);
    const companyId = person?.company?.id || (companies.length === 1 ? companies[0].id : null);
    if (!person && !companyId) continue; // neznámý adresát – nic nezakládat
    const id = (await logEmail(rn, { ownerId, companyId, personId: person?.id, ...mail }, warnings, { trySynced: false }))?.id;
    const filesAttached = id ? await attachFiles(rn, "email", id, b.files, warnings) : 0;
    return json(id ? 201 : 200, { logged: !!id, id, mode: "auto", recipient: email, companyId, personId: person?.id || null, filesAttached, warnings });
  }
  return json(200, { logged: false, reason: "žádný známý zákazník mezi adresáty" });
});

/** Připomínka „ozvat se“ – úkol za N dní v 9:00 (now = „YYYY-MM-DD HH:mm“ v čase uživatele). */
async function createFollowUp(rn, { ownerId, companyId, personId, businessCaseId, subject, days, now }, warnings) {
  try {
    const m = String(now || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : new Date();
    d.setUTCDate(d.getUTCDate() + Math.min(Math.max(days, 1), 90));
    const deadline = d.toISOString().slice(0, 10) + " 09:00";
    const clean = String(subject || "").replace(/^\s*((re|fw|fwd|odp|vs|aw|wg)\s*:\s*)+/i, "").trim();
    const id = await rn.createTask({
      title: txt(`Ozvat se: ${clean || "odeslaný e-mail"}`, 255),
      priority: "DEFAULT",
      owner: ownerId,
      resolver: ownerId,
      deadline,
      company: companyId || undefined,
      person: personId || undefined,
      businessCase: businessCaseId || undefined,
      description: textToHtml(`Připomínka z Outlooku – zkontrolovat, zda zákazník na e-mail „${clean}“ odpověděl, případně se ozvat.`),
    });
    return { id, deadline };
  } catch (e) {
    warnings.push("Připomínku se nepodařilo vytvořit: " + e.message);
    return null;
  }
}

const escapeHtmlLite = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Číslo OP (např. „OP-26-123“) – Raynet ho přiděluje při založení. */
async function bcCode(rn, id) {
  try {
    return (await rn.getBusinessCase(id))?.code || null;
  } catch {
    return null;
  }
}

function safeFileName(name) {
  const cleaned = String(name).replace(/[\\/:*?"<>|\r\n]+/g, "_").trim().slice(0, 120) || "email";
  return cleaned.toLowerCase().endsWith(".eml") ? cleaned : cleaned + ".eml";
}
