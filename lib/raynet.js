import { textToBase64 } from "./bytes.js";
// Klient pro RAYNET CRM REST API v2 – vždy s údaji konkrétního uživatele.
// Autentizace: basic auth (přihlašovací e-mail + API klíč) + hlavička X-Instance-Name.

// Adresu lze pro testy přepsat (Node: RAYNET_BASE_URL, prohlížeč: globalThis.RAYNET_BASE_URL)
const BASE_URL =
  (typeof process !== "undefined" && process.env && process.env.RAYNET_BASE_URL) ||
  globalThis.RAYNET_BASE_URL ||
  "https://app.raynet.cz/api/v2";

export class RaynetError extends Error {
  constructor(message, status, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

// Freemailové domény – podle nich firmu nehledáme ani nezakládáme web.
export const FREEMAIL = new Set([
  "gmail.com", "googlemail.com", "seznam.cz", "email.cz", "post.cz", "centrum.cz", "atlas.cz",
  "volny.cz", "tiscali.cz", "outlook.com", "outlook.cz", "hotmail.com", "live.com", "yahoo.com",
  "icloud.com", "me.com", "gmx.com", "gmx.de", "gmx.at", "azet.sk", "zoznam.sk", "o2active.cz",
]);

export function emailDomain(email) {
  return (String(email || "").split("@")[1] || "").toLowerCase().trim();
}

const phaseCache = new Map(); // instance → { at, data }

// Raynet povolí jednomu klientovi nejvýš 4 souběžná spojení (jinak 429 Too Many Requests,
// které prohlížeč často ohlásí jen jako „nelze se připojit“). Držíme se pod limitem
// a při přetížení nebo výpadku spojení to krátce zkusíme znovu.
const MAX_PARALLEL = 3;
let active = 0;
const queue = [];
const acquire = () => (active < MAX_PARALLEL ? (active++, Promise.resolve()) : new Promise((r) => queue.push(r)));
const release = () => {
  const next = queue.shift();
  if (next) next();
  else active--;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function limitedFetch(url, init) {
  const safe = init.method === "GET"; // GET lze opakovat vždy; zápis jen když ho Raynet prokazatelně odmítl (429)
  for (let attempt = 1; ; attempt++) {
    await acquire();
    let res, err;
    try {
      res = await fetch(url, init);
    } catch (e) {
      err = e;
    } finally {
      release();
    }
    const retryable = (res && (res.status === 429 || (safe && res.status >= 502 && res.status <= 504))) || (err && safe);
    if (!retryable || attempt >= 4) {
      if (err) throw err;
      return res;
    }
    await sleep(400 * attempt + Math.random() * 300);
  }
}

/**
 * Klient pro jednoho uživatele. Přihlášení buď
 *   { token }                    – Raynet API token (Authorization: Bearer …), instance je v tokenu
 *   { instance, user, apiKey }   – klasicky basic auth + X-Instance-Name
 * `instance` (název) se v režimu tokenu použije jen pro odkazy do Raynetu a jako hlavička, je-li zadán.
 */
export function createClient({ instance, user, apiKey, token }) {
  const auth = token ? "Bearer " + token : "Basic " + textToBase64(`${user}:${apiKey}`);

  async function call(method, path, { query, json, form, raw } = {}) {
    const url = new URL(BASE_URL.replace(/\/$/, "") + path);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
      }
    }
    const headers = { Authorization: auth, Accept: "application/json" };
    // Token už instanci obsahuje – název posíláme jen při přihlášení e-mailem + klíčem
    // (v režimu tokenu slouží název instance pouze pro odkazy do Raynetu).
    if (instance && !token) headers["X-Instance-Name"] = instance;
    let body;
    if (json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(json);
    } else if (form) {
      body = form; // FormData – Content-Type (boundary) doplní fetch sám
    } else if (raw) {
      headers["Content-Type"] = raw.contentType;
      body = raw.raw;
    }
    const res = await limitedFetch(url.toString(), { method, headers, body });
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    if (res.status === 401 || res.status === 403) {
      throw new RaynetError("Neplatné přihlašovací údaje k Raynetu (token / instance, e-mail, API klíč).", res.status, data);
    }
    if (res.status === 429) {
      throw new RaynetError(
        data.type === "RequestLimitReached"
          ? "Vyčerpán denní limit dotazů do Raynet API (24 000 za den pro celou firmu). Obnoví se o půlnoci UTC."
          : "Raynet je teď přetížený (příliš mnoho dotazů najednou). Zkuste to prosím za pár sekund znovu.",
        429,
        data,
      );
    }
    if (!res.ok || data.success === false || data.success === "false") {
      const msg = data.translatedMessage || data.message || `Raynet ${method} ${path} → HTTP ${res.status}`;
      throw new RaynetError(msg, res.status, data);
    }
    return data;
  }

  /** Skutečný název instance a uživatel podle přihlášení (token) – GET /security/info. */
  async function securityInfo() {
    const d = await call("GET", "/security/info");
    return { instance: d["X-Instance-Name"] || d.data?.["X-Instance-Name"] || null, username: d.username || d.data?.username || null };
  }

  const list = async (path, query) => (await call("GET", path, { query: { limit: 20, ...query } })).data || [];

  // ---------- čtení ----------

  /** ID osoby (owner) přihlášeného uživatele – podle jeho loginu do Raynetu. */
  async function findOwnerPersonId() {
    const accounts = await list("/userAccount/", { "username[LIKE_NOCASE]": user, limit: 5 });
    const acc = accounts.find((a) => (a.username || "").toLowerCase() === user.toLowerCase()) || accounts[0];
    return acc?.person?.id ?? null;
  }

  async function listPhases() {
    const cacheKey = instance || user;
    const c = phaseCache.get(cacheKey);
    if (c && Date.now() - c.at < 10 * 60 * 1000) return c.data;
    const data = (await list("/businessCasePhase/", { limit: 100 }))
      .filter((p) => !p.locked)
      .map((p) => ({
        id: p.id,
        name: p.code01 || p.strValue01 || p.value || `Stav ${p.id}`,
        probability: p.probability ?? null,
        // při zapnutém rozšíření „Typy obchodu“ patří každý stav k jednomu typu
        typeId: p.businessCaseTypeId ?? p.businessCaseType?.id ?? (typeof p.businessCaseType === "number" ? p.businessCaseType : null),
      }));
    phaseCache.set(cacheKey, { at: Date.now(), data });
    return data;
  }

  /** Kategorie aktivit (číselník ActivityCategory) – pro úkoly. */
  async function listActivityCategories() {
    const cacheKey = (instance || user) + "|actcat";
    const c = phaseCache.get(cacheKey);
    if (c && Date.now() - c.at < 10 * 60 * 1000) return c.data;
    let data = [];
    try {
      data = (await list("/activityCategory/", { limit: 200 }))
        .filter((t) => !t.locked && t.rowAccess !== "INVALID" && t["rowInfo.rowAccess"] !== "INVALID")
        .map((t) => ({ id: t.id, name: t.code01 || t.value || `Kategorie ${t.id}` }));
    } catch {
      data = [];
    }
    phaseCache.set(cacheKey, { at: Date.now(), data });
    return data;
  }

  /** Typy obchodu (Projekt, Prodej, Servis …) – prázdné, pokud rozšíření „Typy obchodu“ není zapnuté. */
  async function listTypes() {
    const cacheKey = (instance || user) + "|types";
    const c = phaseCache.get(cacheKey);
    if (c && Date.now() - c.at < 10 * 60 * 1000) return c.data;
    let data = [];
    try {
      data = (await list("/businessCaseType/", { limit: 100 }))
        .filter((t) => !t.locked && t.rowAccess !== "INVALID" && t["rowInfo.rowAccess"] !== "INVALID")
        .map((t) => ({ id: t.id, name: t.code01 || t.value || t.name || `Typ ${t.id}` }));
    } catch {
      data = [];
    }
    phaseCache.set(cacheKey, { at: Date.now(), data });
    return data;
  }

  /** Osoba podle e-mailu. */
  async function findPersonByEmail(email) {
    if (!email) return null;
    return mapPerson((await list("/person/", { "contactInfo.email[LIKE_NOCASE]": email, limit: 5 }))[0]);
  }

  /** Kandidátní firmy podle e-mailu odesílatele (osoba → e-mail → doména → web). */
  /**
   * Kandidátní firmy podle e-mailu: firma osoby → přesný e-mail → doména → web.
   * `personPromise` může být Promise (dotazy pak běží souběžně s hledáním osoby).
   */
  async function findCompaniesForEmail(email, personPromise) {
    const domain = emailDomain(email);
    const useDomain = domain && !FREEMAIL.has(domain);
    const [person, exact, byDomain] = await Promise.all([
      Promise.resolve(personPromise).catch(() => null),
      email ? list("/company/", { "primaryAddress-contactInfo.email[LIKE_NOCASE]": email, limit: 5 }) : [],
      useDomain ? list("/company/", { "primaryAddress-contactInfo.email[LIKE_NOCASE]": `%@${domain}`, limit: 10 }) : [],
    ]);
    const seen = new Map();
    const add = (c, how) => c && !seen.has(c.id) && seen.set(c.id, { ...c, matchedBy: how });
    if (person?.company) add(person.company, "osoby");
    for (const c of exact) add(mapCompany(c), "e-mailu");
    for (const c of byDomain) add(mapCompany(c), "domény");
    if (!seen.size && useDomain) {
      try {
        for (const c of await list("/company/", { "primaryAddress-contactInfo.www[LIKE_NOCASE]": `%${domain}%`, limit: 10 }))
          add(mapCompany(c), "webu");
      } catch {
        /* filtr na www nemusí být podporován */
      }
    }
    return [...seen.values()];
  }

  async function findCompanyByRegNumber(regNumber) {
    const ico = String(regNumber || "").replace(/\s/g, "");
    if (!ico) return null;
    return mapCompany((await list("/company/", { regNumber: ico, limit: 2 }))[0]);
  }

  async function findCompanyByExactName(name) {
    const n = String(name || "").trim();
    if (!n) return null;
    const hits = await list("/company/", { "name[LIKE_NOCASE]": n, limit: 5 });
    return mapCompany(hits.find((c) => normalize(c.name) === normalize(n)) || null);
  }

  /** Firmy s podobným názvem podle domény – pro případ, že e-mail ani doména v Raynetu nejsou. */
  async function suggestCompaniesForDomain(domain) {
    const base = domain.split(".").slice(-2, -1)[0] || domain; // excaliburarmy
    const tokens = base.split(/[-_]/).filter((t) => t.length >= 3);
    const terms = new Set([base, ...tokens]);
    if (base.length >= 8) terms.add(base.slice(0, 6)); // slepené názvy: „excaliburarmy“ → „excali“
    const seen = new Map();
    for (const t of [...terms].slice(0, 4)) {
      for (const c of await list("/company/", { "name[LIKE_NOCASE]": `%${t}%`, limit: 8 })) {
        if (!seen.has(c.id)) seen.set(c.id, { ...mapCompany(c), matchedBy: "podobného názvu" });
      }
      if (seen.size >= 8) break;
    }
    return [...seen.values()].slice(0, 8);
  }

  /** Osoby podle jména a příjmení (bez ohledu na pořadí). */
  async function findPersonsByName(fullName) {
    // Pořadí jméno/příjmení v Outlooku bývá různé → zkusit každé slovo jako příjmení
    const parts = String(fullName).replace(/[,"'()]/g, " ").split(/\s+/).filter((p) => p.length >= 3 && !p.includes("@")).slice(0, 3);
    const found = new Map();
    for (const last of parts) {
      const others = parts.filter((p) => p !== last).map((p) => p.toLowerCase().slice(0, 3));
      for (const p of await list("/person/", { "lastName[LIKE_NOCASE]": last, limit: 10 })) {
        const firstOk = !others.length || others.some((o) => (p.firstName || "").toLowerCase().startsWith(o));
        if (firstOk && !found.has(p.id)) found.set(p.id, mapPerson(p));
      }
    }
    return [...found.values()].slice(0, 5);
  }

  async function searchCompanies(q) {
    if (!q || q.trim().length < 2) return [];
    return (await list("/company/", { "name[LIKE_NOCASE]": `%${q.trim()}%`, limit: 15, sortColumn: "name", sortDirection: "ASC" })).map(
      mapCompany,
    );
  }

  // ---------- zápis ----------

  const put = async (path, json) => (await call("PUT", path, { json })).data?.id;

  async function createCompany(c, defaults = {}) {
    const address = {
      name: "Sídlo",
      street: c.address?.street || undefined,
      city: c.address?.city || undefined,
      zipCode: c.address?.zipCode || undefined,
      country: c.address?.country || "CZ",
    };
    const contactInfo = { email: c.email || undefined, www: c.www || undefined, tel1: c.phone || undefined };
    return put("/company/", clean({
      name: c.name.trim(),
      rating: defaults.rating || "B",
      state: defaults.state || "A_POTENTIAL",
      role: defaults.role || "A_SUBSCRIBER",
      regNumber: c.regNumber || undefined,
      taxNumber: c.taxNumber || undefined,
      addresses: [{ address: clean(address), contactInfo: clean(contactInfo) }],
    }));
  }

  async function createPerson(p, companyId) {
    return put("/person/", clean({
      titleBefore: p.titleBefore || undefined,
      firstName: p.firstName || undefined,
      lastName: p.lastName,
      titleAfter: p.titleAfter || undefined,
      contactInfo: clean({ email: p.email || undefined, tel1: p.phone || undefined, tel2: p.mobile || undefined }),
      relationship: companyId ? clean({ company: companyId, type: p.position || "kontakt" }) : undefined,
    }));
  }

  async function addPersonToCompany(personId, companyId, position) {
    return put(`/person/${personId}/relationship/`, { company: companyId, type: position || "kontakt" });
  }

  const createBusinessCase = (bc) => put("/businessCase/", bc);
  const createEmailActivity = (a) => put("/email/", a);

  /**
   * E-mail, který Raynet sám stáhl synchronizací pošty (zdroj „Inbox & Outbox“, stav Realizován):
   * stejný předmět, čas do ±3 dnů od data e-mailu. Kopie založené přes API mají stav Naplánován.
   */
  async function findSyncedEmail(subject, dateStr) {
    const title = String(subject || "").trim();
    const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
    if (!title || !m) return null;
    const at = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    const fmt = (t) => new Date(t).toISOString().slice(0, 16).replace("T", " ");
    const rows = await list("/email/", {
      title,
      status: "COMPLETED",
      "completed[GE]": fmt(at - 3 * 864e5),
      "completed[LE]": fmt(at + 3 * 864e5),
      limit: 20,
    });
    const when = (e) => {
      const x = String(e.completed || e.scheduledFrom || "").match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
      return x ? Date.UTC(+x[1], +x[2] - 1, +x[3], +x[4], +x[5]) : Infinity;
    };
    const best = rows
      .filter((e) => String(e.title || "").trim() === title && e.status === "COMPLETED")
      .sort((a, b) => Math.abs(when(a) - at) - Math.abs(when(b) - at))[0];
    return best ? { id: best.id, businessCase: best.businessCase?.id ?? null, company: best.company?.id ?? null } : null;
  }

  /** Připojit e-mail ke klientovi / OP (úprava existující e-mailové aktivity). */
  const linkEmail = (id, data) => call("POST", `/email/${id}/`, { json: clean(data) });

  async function attachFile(entityName, entityId, { fileName, contentType, buffer }) {
    let form;
    if (typeof FormData === "function" && typeof Blob === "function") {
      form = new FormData();
      form.append("file", new Blob([buffer], { type: contentType }), fileName);
    } else {
      form = multipartBody(fileName, contentType, buffer); // odlehčené prostředí klasického Outlooku
    }
    const up = await call("POST", "/fileUpload", form.raw ? { raw: form } : { form });
    const f = up.data || up;
    await call("PUT", `/attachment/${entityName}/${entityId}/`, {
      json: { uuid: f.uuid, fileName: f.fileName || fileName, contentType: f.contentType || contentType, fileSize: f.fileSize ?? buffer.length },
    });
    return f.uuid;
  }

  // ---------- přehled klienta, OP, aktivity ----------

  async function listBusinessCases(companyId, { active = true } = {}) {
    const q = { company: companyId, limit: 50, sortColumn: "rowInfo.updatedAt", sortDirection: "DESC" };
    if (active) q.status = "B_ACTIVE";
    return (await list("/businessCase/", q)).map(mapBusinessCase);
  }

  /** OP podle čísla (např. „OP-26-148“) – i uzavřený. */
  async function findBusinessCaseByCode(code) {
    const c = String(code || "").trim().toUpperCase();
    if (!c) return null;
    const found = (await list("/businessCase/", { code: c, limit: 2 }))[0];
    return found ? mapBusinessCase(found) : null;
  }

  /** Uživatelé Raynetu (kolegové) – komu jde předat úkol. */
  async function listUsers() {
    const key = (instance || user) + "|users";
    const c = phaseCache.get(key);
    if (c && Date.now() - c.at < 10 * 60 * 1000) return c.data;
    const data = (await list("/userAccount/", { limit: 500, sortColumn: "username", sortDirection: "ASC" }))
      .filter((u) => u.person?.id)
      .map((u) => ({ personId: u.person.id, name: u.person.fullName || [u.person.firstName, u.person.lastName].filter(Boolean).join(" ") || u.username, username: u.username }))
      .sort((a, b) => a.name.localeCompare(b.name, "cs"));
    phaseCache.set(key, { at: Date.now(), data });
    return data;
  }

  /** Úkoly po termínu (nedokončené) – kde jsem vlastník nebo účastník/řešitel. */
  async function listOverdueTasks(personId, todayYmd) {
    const base = { limit: 100, sortColumn: "deadline", sortDirection: "ASC", "deadline[LT]": todayYmd };
    const [own, mine] = await Promise.all([
      list("/task/", { ...base, "owner-id": personId }).catch(() => []),
      list("/task/", { ...base, personFilter: personId }).catch(() => []),
    ]);
    const seen = new Set();
    return [...own, ...mine]
      .filter((t) => !seen.has(t.id) && seen.add(t.id))
      .filter((t) => !["COMPLETED", "CANCELLED"].includes(t.status))
      .map((t) => ({ ...mapActivity(t, "Task"), resolver: t.resolver ? { id: t.resolver.id, name: t.resolver.fullName || t.resolver.name || null } : null, url: url("Task", t.id) }));
  }

  /** Úprava úkolu (stav, termín …). */
  async function updateTask(id, data) {
    await call("POST", `/task/${id}/`, { json: clean({ ...data }) });
    return id;
  }

  async function getBusinessCase(id) {
    return (await call("GET", `/businessCase/${id}/`)).data;
  }

  /** Posun fáze OP (update vyžaduje name + company, proto je načteme z detailu). */
  async function setBusinessCasePhase(id, phaseId) {
    const bc = await getBusinessCase(id);
    await call("POST", `/businessCase/${id}/`, {
      json: { name: bc.name, company: bc.company?.id ?? bc.company, businessCasePhase: Number(phaseId) },
    });
  }

  /** Aktivity (všechny typy) – podle firmy nebo vlastníka a časového okna. */
  /**
   * Aktivity podle typu. Přehled /activity/ v Raynetu typ neuvádí, proto se čte každý typ zvlášť
   * (schůzky, úkoly, telefonáty, e-maily) a výsledky se spojí a seřadí podle termínu.
   *  types: ["Meeting","Task","PhoneCall","Email"], openOnly: vynechat dokončené/zrušené
   */
  async function listActivities({ companyId, ownerId, from, till, limit = 30, sortDirection = "ASC", types, openOnly = false }) {
    const TYPES = {
      Meeting: { path: "/meeting/", dateField: "scheduledFrom" },
      Task: { path: "/task/", dateField: "deadline" },
      PhoneCall: { path: "/phonecall/", dateField: "scheduledFrom" },
      Email: { path: "/email/", dateField: "scheduledFrom" },
    };
    const wanted = (types || ["Meeting", "Task", "PhoneCall"]).filter((t) => TYPES[t]);
    const fetchType = async (type) => {
      const { path, dateField } = TYPES[type];
      const q = { limit, sortColumn: dateField, sortDirection };
      if (companyId) q.companyContextFilter = companyId;
      if (ownerId) q["owner-id"] = ownerId;
      // Raynet filtruje deadline po dnech (YYYY-MM-DD), schůzky a telefonáty po minutách
      const fmt = (v) => (dateField === "deadline" ? String(v).slice(0, 10) : v);
      if (from) q[`${dateField}[GE]`] = fmt(from);
      if (till) q[`${dateField}[LE]`] = fmt(till);
      try {
        return (await list(path, q)).map((x) => mapActivity(x, type));
      } catch (e) {
        if (e.status === 401 || e.status === 403) throw e;
        return []; // typ, který instance nepodporuje / nemá právo – přeskočit
      }
    };
    let items = (await Promise.all(wanted.map(fetchType))).flat();
    if (openOnly) items = items.filter((a) => !["COMPLETED", "CANCELLED"].includes(a.status));
    const time = (a) => (a.scheduledFrom ? new Date(String(a.scheduledFrom).replace(" ", "T")).getTime() : sortDirection === "ASC" ? Infinity : -Infinity);
    items.sort((x, y) => (sortDirection === "ASC" ? time(x) - time(y) : time(y) - time(x)));
    return items.slice(0, limit).map((a) => ({ ...a, url: url(a.type, a.id) }));
  }

  const createTask = (t) => put("/task/", clean(t));
  const createPhoneCall = (a) => put("/phonecall/", clean(a));

  async function createMeeting(m) {
    const { meetingPlace, ...rest } = m;
    const id = await put("/meeting/", clean(rest));
    if (meetingPlace) {
      // místo není v create schématu – doplníme ho aktualizací (best effort)
      try {
        await call("POST", `/meeting/${id}/`, { json: { title: rest.title, priority: rest.priority, meetingPlace } });
      } catch {
        /* nevadí, místo je i v popisu */
      }
    }
    return id;
  }

  async function updateMeeting(id, m) {
    await call("POST", `/meeting/${id}/`, { json: clean({ ...m }) });
    return id;
  }

  // ---------- odkazy do Raynetu ----------

  function url(entity, id) {
    if (!instance || !id) return null;
    return `https://app.raynet.cz/${encodeURIComponent(instance)}/?view=DetailView&en=${entity}&ei=${id}`;
  }
  const businessCaseUrl = (id) => url("BusinessCase", id);

  return {
    securityInfo, findOwnerPersonId, listPhases, listTypes, listActivityCategories, findPersonByEmail, findCompaniesForEmail, findCompanyByRegNumber,
    findCompanyByExactName, searchCompanies, suggestCompaniesForDomain, findPersonsByName, createCompany, createPerson, addPersonToCompany,
    createBusinessCase, createEmailActivity, findSyncedEmail, linkEmail, attachFile, listBusinessCases, getBusinessCase,
    findBusinessCaseByCode, listUsers, listOverdueTasks, updateTask,
    setBusinessCasePhase, listActivities, createTask, createPhoneCall, createMeeting, updateMeeting,
    url, businessCaseUrl,
  };
}

// ---------- pomocníci ----------

/** Ruční multipart/form-data (pole „file“) pro prostředí bez FormData/Blob. */
function multipartBody(fileName, contentType, bytes) {
  const boundary = "----raynetOutlook" + Math.random().toString(16).slice(2);
  const enc = new TextEncoder();
  const safeName = String(fileName).replace(/"/g, "'");
  const head = enc.encode(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${safeName}"\r\nContent-Type: ${contentType || "application/octet-stream"}\r\n\r\n`,
  );
  const tail = enc.encode(`\r\n--${boundary}--\r\n`);
  const out = new Uint8Array(head.length + bytes.length + tail.length);
  out.set(head, 0);
  out.set(bytes, head.length);
  out.set(tail, head.length + bytes.length);
  return { raw: out, contentType: `multipart/form-data; boundary=${boundary}` };
}

export function mapCompany(c) {
  if (!c) return null;
  const addr = c.primaryAddress?.address || {};
  return { id: c.id, name: c.name, regNumber: c.regNumber || null, city: addr.city || null };
}

export function mapPerson(p) {
  if (!p) return null;
  const name = p.fullName || [p.titleBefore, p.firstName, p.lastName].filter(Boolean).join(" ");
  const rel = p.primaryRelationship?.company || p.company || null;
  return { id: p.id, name, company: rel ? { id: rel.id, name: rel.name } : null };
}

/** Číslo OP v textu (předmět, tělo e-mailu) – např. „OP-26-148“. */
export function findBcCode(...texts) {
  for (const t of texts) {
    const m = String(t || "").match(/\bOP-\d{2}-\d{1,6}\b/i);
    if (m) return m[0].toUpperCase();
  }
  return null;
}

export function mapBusinessCase(b) {
  if (!b) return null;
  return {
    id: b.id,
    code: b.code || null,
    name: b.name,
    phase: b.businessCasePhase?.value || b.businessCasePhase?.code01 || null,
    phaseId: b.businessCasePhase?.id ?? null,
    typeId: b.businessCaseType?.id ?? (typeof b.businessCaseType === "number" ? b.businessCaseType : null),
    type: b.businessCaseType?.value || b.businessCaseType?.code01 || null,
    totalAmount: b.totalAmount ?? null,
    scheduledEnd: b.scheduledEnd || null,
    status: b.status || null,
    company: b.company ? { id: b.company.id ?? b.company, name: b.company.name || null } : null,
  };
}

const ACTIVITY_TYPES = { Task: "Úkol", Meeting: "Schůzka", PhoneCall: "Telefonát", Email: "E-mail", Letter: "Dopis", Event: "Událost" };

export function mapActivity(a, knownType) {
  const rawType = knownType || a.entityName || a.activityType || a.type || a["@type"] || "";
  const key = Object.keys(ACTIVITY_TYPES).find((k) => String(rawType).toLowerCase().includes(k.toLowerCase()));
  return {
    id: a.id,
    type: key || "Activity",
    typeLabel: ACTIVITY_TYPES[key] || "Aktivita",
    title: a.title,
    // úkol má hlavně termín (deadline), ostatní začátek (scheduledFrom)
    scheduledFrom: key === "Task" ? a.deadline || a.scheduledFrom || null : a.scheduledFrom || a.deadline || null,
    scheduledTill: a.scheduledTill || null,
    status: a.status || null,
    place: a.meetingPlace || null,
    company: a.company ? { id: a.company.id, name: a.company.name } : null,
    businessCase: a.businessCase ? { id: a.businessCase.id, name: a.businessCase.name } : null,
    description: typeof a.description === "string" ? a.description.slice(0, 500) : null,
  };
}


function normalize(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[,.]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function clean(o) {
  for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === "") delete o[k];
  return o;
}
