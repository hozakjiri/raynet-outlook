(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // lib/handlers.js
  var handlers_exports = {};
  __export(handlers_exports, {
    InputError: () => InputError,
    agenda: () => agenda,
    ares: () => ares,
    attach: () => attach,
    bcbycode: () => bcbycode,
    businesscase: () => businesscase,
    client: () => client,
    companies: () => companies,
    config: () => config,
    emaillog: () => emaillog,
    lookup: () => lookup,
    meeting: () => meeting,
    overdue: () => overdue,
    resolveParties: () => resolveParties,
    sendlog: () => sendlog,
    task: () => task,
    taskupdate: () => taskupdate,
    users: () => users
  });

  // lib/bytes.js
  function base64ToBytes(b64) {
    let s = String(b64 || "").replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
    while (s.length % 4) s += "=";
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function textToBase64(text) {
    const bytes = new TextEncoder().encode(String(text));
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  // lib/raynet.js
  var BASE_URL = typeof process !== "undefined" && process.env && process.env.RAYNET_BASE_URL || globalThis.RAYNET_BASE_URL || "https://app.raynet.cz/api/v2";
  var RaynetError = class extends Error {
    constructor(message, status, body) {
      super(message);
      this.status = status;
      this.body = body;
    }
  };
  var FREEMAIL = /* @__PURE__ */ new Set([
    "gmail.com",
    "googlemail.com",
    "seznam.cz",
    "email.cz",
    "post.cz",
    "centrum.cz",
    "atlas.cz",
    "volny.cz",
    "tiscali.cz",
    "outlook.com",
    "outlook.cz",
    "hotmail.com",
    "live.com",
    "yahoo.com",
    "icloud.com",
    "me.com",
    "gmx.com",
    "gmx.de",
    "gmx.at",
    "azet.sk",
    "zoznam.sk",
    "o2active.cz"
  ]);
  function emailDomain(email) {
    return (String(email || "").split("@")[1] || "").toLowerCase().trim();
  }
  var phaseCache = /* @__PURE__ */ new Map();
  var MAX_PARALLEL = 3;
  var active = 0;
  var queue = [];
  var acquire = () => active < MAX_PARALLEL ? (active++, Promise.resolve()) : new Promise((r) => queue.push(r));
  var release = () => {
    const next = queue.shift();
    if (next) next();
    else active--;
  };
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function limitedFetch(url, init) {
    const safe = init.method === "GET";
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
      const retryable = res && (res.status === 429 || safe && res.status >= 502 && res.status <= 504) || err && safe;
      if (!retryable || attempt >= 4) {
        if (err) throw err;
        return res;
      }
      await sleep(400 * attempt + Math.random() * 300);
    }
  }
  function createClient({ instance, user, apiKey, token }) {
    const auth = token ? "Bearer " + token : "Basic " + textToBase64(`${user}:${apiKey}`);
    async function call2(method, path, { query, json: json2, form, raw } = {}) {
      const url2 = new URL(BASE_URL.replace(/\/$/, "") + path);
      if (query) {
        for (const [k, v] of Object.entries(query)) {
          if (v !== void 0 && v !== null && v !== "") url2.searchParams.set(k, String(v));
        }
      }
      const headers = { Authorization: auth, Accept: "application/json" };
      if (instance && !token) headers["X-Instance-Name"] = instance;
      let body;
      if (json2 !== void 0) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(json2);
      } else if (form) {
        body = form;
      } else if (raw) {
        headers["Content-Type"] = raw.contentType;
        body = raw.raw;
      }
      const res = await limitedFetch(url2.toString(), { method, headers, body });
      const text = await res.text();
      let data;
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { raw: text };
      }
      if (res.status === 401 || res.status === 403) {
        throw new RaynetError("Neplatn\xE9 p\u0159ihla\u0161ovac\xED \xFAdaje k Raynetu (token / instance, e-mail, API kl\xED\u010D).", res.status, data);
      }
      if (res.status === 429) {
        throw new RaynetError(
          data.type === "RequestLimitReached" ? "Vy\u010Derp\xE1n denn\xED limit dotaz\u016F do Raynet API (24 000 za den pro celou firmu). Obnov\xED se o p\u016Flnoci UTC." : "Raynet je te\u010F p\u0159et\xED\u017Een\xFD (p\u0159\xEDli\u0161 mnoho dotaz\u016F najednou). Zkuste to pros\xEDm za p\xE1r sekund znovu.",
          429,
          data
        );
      }
      if (!res.ok || data.success === false || data.success === "false") {
        const msg = data.translatedMessage || data.message || `Raynet ${method} ${path} \u2192 HTTP ${res.status}`;
        throw new RaynetError(msg, res.status, data);
      }
      return data;
    }
    async function securityInfo() {
      var _a, _b;
      const d = await call2("GET", "/security/info");
      return { instance: d["X-Instance-Name"] || ((_a = d.data) == null ? void 0 : _a["X-Instance-Name"]) || null, username: d.username || ((_b = d.data) == null ? void 0 : _b.username) || null };
    }
    const list = async (path, query) => (await call2("GET", path, { query: { limit: 20, ...query } })).data || [];
    async function findOwnerPersonId() {
      var _a, _b;
      const accounts = await list("/userAccount/", { "username[LIKE_NOCASE]": user, limit: 5 });
      const acc = accounts.find((a) => (a.username || "").toLowerCase() === user.toLowerCase()) || accounts[0];
      return (_b = (_a = acc == null ? void 0 : acc.person) == null ? void 0 : _a.id) != null ? _b : null;
    }
    async function listPhases() {
      const cacheKey = instance || user;
      const c = phaseCache.get(cacheKey);
      if (c && Date.now() - c.at < 10 * 60 * 1e3) return c.data;
      const data = (await list("/businessCasePhase/", { limit: 100 })).filter((p) => !p.locked).map((p) => {
        var _a, _b, _c, _d;
        return {
          id: p.id,
          name: p.code01 || p.strValue01 || p.value || `Stav ${p.id}`,
          probability: (_a = p.probability) != null ? _a : null,
          // při zapnutém rozšíření „Typy obchodu“ patří každý stav k jednomu typu
          typeId: (_d = (_c = p.businessCaseTypeId) != null ? _c : (_b = p.businessCaseType) == null ? void 0 : _b.id) != null ? _d : typeof p.businessCaseType === "number" ? p.businessCaseType : null
        };
      });
      phaseCache.set(cacheKey, { at: Date.now(), data });
      return data;
    }
    async function listActivityCategories() {
      const cacheKey = (instance || user) + "|actcat";
      const c = phaseCache.get(cacheKey);
      if (c && Date.now() - c.at < 10 * 60 * 1e3) return c.data;
      let data = [];
      try {
        data = (await list("/activityCategory/", { limit: 200 })).filter((t) => !t.locked && t.rowAccess !== "INVALID" && t["rowInfo.rowAccess"] !== "INVALID").map((t) => ({ id: t.id, name: t.code01 || t.value || `Kategorie ${t.id}` }));
      } catch {
        data = [];
      }
      phaseCache.set(cacheKey, { at: Date.now(), data });
      return data;
    }
    async function listTypes() {
      const cacheKey = (instance || user) + "|types";
      const c = phaseCache.get(cacheKey);
      if (c && Date.now() - c.at < 10 * 60 * 1e3) return c.data;
      let data = [];
      try {
        data = (await list("/businessCaseType/", { limit: 100 })).filter((t) => !t.locked && t.rowAccess !== "INVALID" && t["rowInfo.rowAccess"] !== "INVALID").map((t) => ({ id: t.id, name: t.code01 || t.value || t.name || `Typ ${t.id}` }));
      } catch {
        data = [];
      }
      phaseCache.set(cacheKey, { at: Date.now(), data });
      return data;
    }
    async function findPersonByEmail(email) {
      if (!email) return null;
      return mapPerson((await list("/person/", { "contactInfo.email[LIKE_NOCASE]": email, limit: 5 }))[0]);
    }
    async function findCompaniesForEmail(email, personPromise) {
      const domain = emailDomain(email);
      const useDomain = domain && !FREEMAIL.has(domain);
      const [person, exact, byDomain] = await Promise.all([
        Promise.resolve(personPromise).catch(() => null),
        email ? list("/company/", { "primaryAddress-contactInfo.email[LIKE_NOCASE]": email, limit: 5 }) : [],
        useDomain ? list("/company/", { "primaryAddress-contactInfo.email[LIKE_NOCASE]": `%@${domain}`, limit: 10 }) : []
      ]);
      const seen = /* @__PURE__ */ new Map();
      const add = (c, how) => c && !seen.has(c.id) && seen.set(c.id, { ...c, matchedBy: how });
      if (person == null ? void 0 : person.company) add(person.company, "osoby");
      for (const c of exact) add(mapCompany(c), "e-mailu");
      for (const c of byDomain) add(mapCompany(c), "dom\xE9ny");
      if (!seen.size && useDomain) {
        try {
          for (const c of await list("/company/", { "primaryAddress-contactInfo.www[LIKE_NOCASE]": `%${domain}%`, limit: 10 }))
            add(mapCompany(c), "webu");
        } catch {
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
    async function suggestCompaniesForDomain(domain) {
      const base = domain.split(".").slice(-2, -1)[0] || domain;
      const tokens = base.split(/[-_]/).filter((t) => t.length >= 3);
      const terms = /* @__PURE__ */ new Set([base, ...tokens]);
      if (base.length >= 8) terms.add(base.slice(0, 6));
      const seen = /* @__PURE__ */ new Map();
      for (const t of [...terms].slice(0, 4)) {
        for (const c of await list("/company/", { "name[LIKE_NOCASE]": `%${t}%`, limit: 8 })) {
          if (!seen.has(c.id)) seen.set(c.id, { ...mapCompany(c), matchedBy: "podobn\xE9ho n\xE1zvu" });
        }
        if (seen.size >= 8) break;
      }
      return [...seen.values()].slice(0, 8);
    }
    async function findPersonsByName(fullName) {
      const parts = String(fullName).replace(/[,"'()]/g, " ").split(/\s+/).filter((p) => p.length >= 3 && !p.includes("@")).slice(0, 3);
      const found = /* @__PURE__ */ new Map();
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
        mapCompany
      );
    }
    const put = async (path, json2) => {
      var _a;
      return (_a = (await call2("PUT", path, { json: json2 })).data) == null ? void 0 : _a.id;
    };
    async function createCompany(c, defaults = {}) {
      var _a, _b, _c, _d;
      const address = {
        name: "S\xEDdlo",
        street: ((_a = c.address) == null ? void 0 : _a.street) || void 0,
        city: ((_b = c.address) == null ? void 0 : _b.city) || void 0,
        zipCode: ((_c = c.address) == null ? void 0 : _c.zipCode) || void 0,
        country: ((_d = c.address) == null ? void 0 : _d.country) || "CZ"
      };
      const contactInfo = { email: c.email || void 0, www: c.www || void 0, tel1: c.phone || void 0 };
      return put("/company/", clean({
        name: c.name.trim(),
        rating: defaults.rating || "B",
        state: defaults.state || "A_POTENTIAL",
        role: defaults.role || "A_SUBSCRIBER",
        regNumber: c.regNumber || void 0,
        taxNumber: c.taxNumber || void 0,
        addresses: [{ address: clean(address), contactInfo: clean(contactInfo) }]
      }));
    }
    async function createPerson(p, companyId) {
      return put("/person/", clean({
        titleBefore: p.titleBefore || void 0,
        firstName: p.firstName || void 0,
        lastName: p.lastName,
        titleAfter: p.titleAfter || void 0,
        contactInfo: clean({ email: p.email || void 0, tel1: p.phone || void 0, tel2: p.mobile || void 0 }),
        relationship: companyId ? clean({ company: companyId, type: p.position || "kontakt" }) : void 0
      }));
    }
    async function addPersonToCompany(personId, companyId, position) {
      return put(`/person/${personId}/relationship/`, { company: companyId, type: position || "kontakt" });
    }
    const createBusinessCase = (bc) => put("/businessCase/", bc);
    const createEmailActivity = (a) => put("/email/", a);
    async function findSyncedEmail(subject, dateStr) {
      var _a, _b, _c, _d;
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
        limit: 20
      });
      const when = (e) => {
        const x = String(e.completed || e.scheduledFrom || "").match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
        return x ? Date.UTC(+x[1], +x[2] - 1, +x[3], +x[4], +x[5]) : Infinity;
      };
      const best = rows.filter((e) => String(e.title || "").trim() === title && e.status === "COMPLETED").sort((a, b) => Math.abs(when(a) - at) - Math.abs(when(b) - at))[0];
      return best ? { id: best.id, businessCase: (_b = (_a = best.businessCase) == null ? void 0 : _a.id) != null ? _b : null, company: (_d = (_c = best.company) == null ? void 0 : _c.id) != null ? _d : null } : null;
    }
    const linkEmail = (id, data) => call2("POST", `/email/${id}/`, { json: clean(data) });
    async function attachFile(entityName, entityId, { fileName, contentType, buffer }) {
      var _a;
      let form;
      if (typeof FormData === "function" && typeof Blob === "function") {
        form = new FormData();
        form.append("file", new Blob([buffer], { type: contentType }), fileName);
      } else {
        form = multipartBody(fileName, contentType, buffer);
      }
      const up = await call2("POST", "/fileUpload", form.raw ? { raw: form } : { form });
      const f = up.data || up;
      await call2("PUT", `/attachment/${entityName}/${entityId}/`, {
        json: { uuid: f.uuid, fileName: f.fileName || fileName, contentType: f.contentType || contentType, fileSize: (_a = f.fileSize) != null ? _a : buffer.length }
      });
      return f.uuid;
    }
    async function listBusinessCases(companyId, { active: active2 = true } = {}) {
      const q = { company: companyId, limit: 50, sortColumn: "rowInfo.updatedAt", sortDirection: "DESC" };
      if (active2) q.status = "B_ACTIVE";
      return (await list("/businessCase/", q)).map(mapBusinessCase);
    }
    async function findBusinessCaseByCode(code) {
      const c = String(code || "").trim().toUpperCase();
      if (!c) return null;
      const found = (await list("/businessCase/", { code: c, limit: 2 }))[0];
      return found ? mapBusinessCase(found) : null;
    }
    async function listUsers() {
      const key = (instance || user) + "|users";
      const c = phaseCache.get(key);
      if (c && Date.now() - c.at < 10 * 60 * 1e3) return c.data;
      const data = (await list("/userAccount/", { limit: 500, sortColumn: "username", sortDirection: "ASC" })).filter((u) => {
        var _a;
        return (_a = u.person) == null ? void 0 : _a.id;
      }).map((u) => ({ personId: u.person.id, name: u.person.fullName || [u.person.firstName, u.person.lastName].filter(Boolean).join(" ") || u.username, username: u.username })).sort((a, b) => a.name.localeCompare(b.name, "cs"));
      phaseCache.set(key, { at: Date.now(), data });
      return data;
    }
    async function listOverdueTasks(personId, todayYmd) {
      const base = { limit: 100, sortColumn: "deadline", sortDirection: "ASC", "deadline[LT]": todayYmd };
      const [own, mine] = await Promise.all([
        list("/task/", { ...base, "owner-id": personId }).catch(() => []),
        list("/task/", { ...base, personFilter: personId }).catch(() => [])
      ]);
      const seen = /* @__PURE__ */ new Set();
      return [...own, ...mine].filter((t) => !seen.has(t.id) && seen.add(t.id)).filter((t) => !["COMPLETED", "CANCELLED"].includes(t.status)).map((t) => ({ ...mapActivity(t, "Task"), resolver: t.resolver ? { id: t.resolver.id, name: t.resolver.fullName || t.resolver.name || null } : null, url: url("Task", t.id) }));
    }
    async function updateTask(id, data) {
      await call2("POST", `/task/${id}/`, { json: clean({ ...data }) });
      return id;
    }
    async function getBusinessCase(id) {
      return (await call2("GET", `/businessCase/${id}/`)).data;
    }
    async function setBusinessCasePhase(id, phaseId) {
      var _a, _b;
      const bc = await getBusinessCase(id);
      await call2("POST", `/businessCase/${id}/`, {
        json: { name: bc.name, company: (_b = (_a = bc.company) == null ? void 0 : _a.id) != null ? _b : bc.company, businessCasePhase: Number(phaseId) }
      });
    }
    async function listActivities({ companyId, ownerId, from, till, limit = 30, sortDirection = "ASC", types, openOnly = false }) {
      const TYPES = {
        Meeting: { path: "/meeting/", dateField: "scheduledFrom" },
        Task: { path: "/task/", dateField: "deadline" },
        PhoneCall: { path: "/phonecall/", dateField: "scheduledFrom" },
        Email: { path: "/email/", dateField: "scheduledFrom" }
      };
      const wanted = (types || ["Meeting", "Task", "PhoneCall"]).filter((t) => TYPES[t]);
      const fetchType = async (type) => {
        const { path, dateField } = TYPES[type];
        const q = { limit, sortColumn: dateField, sortDirection };
        if (companyId) q.companyContextFilter = companyId;
        if (ownerId) q["owner-id"] = ownerId;
        const fmt = (v) => dateField === "deadline" ? String(v).slice(0, 10) : v;
        if (from) q[`${dateField}[GE]`] = fmt(from);
        if (till) q[`${dateField}[LE]`] = fmt(till);
        try {
          return (await list(path, q)).map((x) => mapActivity(x, type));
        } catch (e) {
          if (e.status === 401 || e.status === 403) throw e;
          return [];
        }
      };
      let items = (await Promise.all(wanted.map(fetchType))).flat();
      if (openOnly) items = items.filter((a) => !["COMPLETED", "CANCELLED"].includes(a.status));
      const time = (a) => a.scheduledFrom ? new Date(String(a.scheduledFrom).replace(" ", "T")).getTime() : sortDirection === "ASC" ? Infinity : -Infinity;
      items.sort((x, y) => sortDirection === "ASC" ? time(x) - time(y) : time(y) - time(x));
      return items.slice(0, limit).map((a) => ({ ...a, url: url(a.type, a.id) }));
    }
    const createTask = (t) => put("/task/", clean(t));
    const createPhoneCall = (a) => put("/phonecall/", clean(a));
    async function createMeeting(m) {
      const { meetingPlace, ...rest } = m;
      const id = await put("/meeting/", clean(rest));
      if (meetingPlace) {
        try {
          await call2("POST", `/meeting/${id}/`, { json: { title: rest.title, priority: rest.priority, meetingPlace } });
        } catch {
        }
      }
      return id;
    }
    async function updateMeeting(id, m) {
      await call2("POST", `/meeting/${id}/`, { json: clean({ ...m }) });
      return id;
    }
    function url(entity, id) {
      if (!instance || !id) return null;
      return `https://app.raynet.cz/${encodeURIComponent(instance)}/?view=DetailView&en=${entity}&ei=${id}`;
    }
    const businessCaseUrl = (id) => url("BusinessCase", id);
    return {
      securityInfo,
      findOwnerPersonId,
      listPhases,
      listTypes,
      listActivityCategories,
      findPersonByEmail,
      findCompaniesForEmail,
      findCompanyByRegNumber,
      findCompanyByExactName,
      searchCompanies,
      suggestCompaniesForDomain,
      findPersonsByName,
      createCompany,
      createPerson,
      addPersonToCompany,
      createBusinessCase,
      createEmailActivity,
      findSyncedEmail,
      linkEmail,
      attachFile,
      listBusinessCases,
      getBusinessCase,
      findBusinessCaseByCode,
      listUsers,
      listOverdueTasks,
      updateTask,
      setBusinessCasePhase,
      listActivities,
      createTask,
      createPhoneCall,
      createMeeting,
      updateMeeting,
      url,
      businessCaseUrl
    };
  }
  function multipartBody(fileName, contentType, bytes) {
    const boundary = "----raynetOutlook" + Math.random().toString(16).slice(2);
    const enc = new TextEncoder();
    const safeName = String(fileName).replace(/"/g, "'");
    const head = enc.encode(
      `--${boundary}\r
Content-Disposition: form-data; name="file"; filename="${safeName}"\r
Content-Type: ${contentType || "application/octet-stream"}\r
\r
`
    );
    const tail = enc.encode(`\r
--${boundary}--\r
`);
    const out = new Uint8Array(head.length + bytes.length + tail.length);
    out.set(head, 0);
    out.set(bytes, head.length);
    out.set(tail, head.length + bytes.length);
    return { raw: out, contentType: `multipart/form-data; boundary=${boundary}` };
  }
  function mapCompany(c) {
    var _a;
    if (!c) return null;
    const addr = ((_a = c.primaryAddress) == null ? void 0 : _a.address) || {};
    return { id: c.id, name: c.name, regNumber: c.regNumber || null, city: addr.city || null };
  }
  function mapPerson(p) {
    var _a;
    if (!p) return null;
    const name = p.fullName || [p.titleBefore, p.firstName, p.lastName].filter(Boolean).join(" ");
    const rel = ((_a = p.primaryRelationship) == null ? void 0 : _a.company) || p.company || null;
    return { id: p.id, name, company: rel ? { id: rel.id, name: rel.name } : null };
  }
  function findBcCode(...texts) {
    for (const t of texts) {
      const m = String(t || "").match(/\bOP-\d{2}-\d{1,6}\b/i);
      if (m) return m[0].toUpperCase();
    }
    return null;
  }
  function mapBusinessCase(b) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    if (!b) return null;
    return {
      id: b.id,
      code: b.code || null,
      name: b.name,
      phase: ((_a = b.businessCasePhase) == null ? void 0 : _a.value) || ((_b = b.businessCasePhase) == null ? void 0 : _b.code01) || null,
      phaseId: (_d = (_c = b.businessCasePhase) == null ? void 0 : _c.id) != null ? _d : null,
      typeId: (_f = (_e = b.businessCaseType) == null ? void 0 : _e.id) != null ? _f : typeof b.businessCaseType === "number" ? b.businessCaseType : null,
      type: ((_g = b.businessCaseType) == null ? void 0 : _g.value) || ((_h = b.businessCaseType) == null ? void 0 : _h.code01) || null,
      totalAmount: (_i = b.totalAmount) != null ? _i : null,
      scheduledEnd: b.scheduledEnd || null,
      status: b.status || null,
      company: b.company ? { id: (_j = b.company.id) != null ? _j : b.company, name: b.company.name || null } : null
    };
  }
  var ACTIVITY_TYPES = { Task: "\xDAkol", Meeting: "Sch\u016Fzka", PhoneCall: "Telefon\xE1t", Email: "E-mail", Letter: "Dopis", Event: "Ud\xE1lost" };
  function mapActivity(a, knownType) {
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
      description: typeof a.description === "string" ? a.description.slice(0, 500) : null
    };
  }
  function normalize(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[,.]/g, "").replace(/\s+/g, " ").trim();
  }
  function clean(o) {
    for (const k of Object.keys(o)) if (o[k] === void 0 || o[k] === "") delete o[k];
    return o;
  }

  // lib/token.js
  var utf8 = new TextDecoder("utf-8");
  function decode(buf, pos = 0, depth = 0) {
    if (pos >= buf.length) throw new Error("Ne\xFApln\xFD CBOR");
    if (depth > 8) throw new Error("P\u0159\xEDli\u0161 vno\u0159en\xFD CBOR");
    const ib = buf[pos++];
    const major = ib >> 5;
    const info = ib & 31;
    let len;
    if (info < 24) len = info;
    else if (info === 24) len = buf[pos++];
    else if (info === 25) len = buf[pos] << 8 | buf[pos + 1], pos += 2;
    else if (info === 26) len = (buf[pos] << 24 >>> 0) + (buf[pos + 1] << 16) + (buf[pos + 2] << 8) + buf[pos + 3], pos += 4;
    else if (info === 31) len = null;
    else throw new Error("Nepodporovan\xFD CBOR");
    switch (major) {
      case 0:
        return [len, pos];
      case 2:
      case 3:
        if (len === null || pos + len > buf.length) throw new Error("Ne\xFApln\xFD CBOR");
        if (major === 2) return [buf.subarray(pos, pos + len), pos + len];
        return [utf8.decode(buf.subarray(pos, pos + len)), pos + len];
      case 4: {
        const arr = [];
        while (len === null ? pos < buf.length && buf[pos] !== 255 : arr.length < len) {
          let v;
          [v, pos] = decode(buf, pos, depth + 1);
          arr.push(v);
        }
        return [arr, len === null ? pos + 1 : pos];
      }
      case 5: {
        const obj = {};
        let n = 0;
        while (len === null ? pos < buf.length && buf[pos] !== 255 : n < len) {
          let k, v;
          [k, pos] = decode(buf, pos, depth + 1);
          [v, pos] = decode(buf, pos, depth + 1);
          obj[k] = v;
          n++;
        }
        return [obj, len === null ? pos + 1 : pos];
      }
      default:
        throw new Error("Nepodporovan\xFD CBOR typ");
    }
  }
  function parseRaynetToken(token) {
    try {
      const [obj] = decode(base64ToBytes(token));
      if (obj && typeof obj.u === "string") return { instanceId: obj.i || null, user: obj.u };
    } catch {
    }
    return null;
  }

  // lib/ares.js
  var ARES = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/";
  async function aresByIco(ico) {
    const clean2 = String(ico || "").replace(/\s/g, "");
    if (!/^\d{6,8}$/.test(clean2)) throw new Error("I\u010CO mus\xED m\xEDt 6\u20138 \u010D\xEDslic");
    const res = await fetch(ARES + clean2.padStart(8, "0"), { headers: { Accept: "application/json" } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`ARES neodpov\xEDd\xE1 (HTTP ${res.status})`);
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
        country: s.kodStatu || "CZ"
      }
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
        country: s.kodStatu || "CZ"
      },
      addressText: s.textovaAdresa || null
    };
  }
  async function aresSearchByName(name) {
    const q = String(name || "").trim();
    if (q.length < 3) throw new Error("Zadejte aspo\u0148 3 znaky n\xE1zvu firmy");
    const res = await fetch(ARES + "vyhledat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ obchodniJmeno: q, start: 0, pocet: 10 })
    });
    if (res.status === 400 || res.status === 404) return [];
    if (!res.ok) throw new Error(`ARES neodpov\xEDd\xE1 (HTTP ${res.status})`);
    const d = await res.json();
    return (d.ekonomickeSubjekty || []).map(mapSubject);
  }

  // lib/html.js
  var MAX_HTML = 1e5;
  function escapeHtml(s) {
    return String(s != null ? s : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function textToHtml(text) {
    const t = String(text != null ? text : "").replace(/\r\n?/g, "\n").trim();
    if (!t) return "";
    return t.split(/\n{2,}/).map((para) => {
      const html = escapeHtml(para).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>");
      return `<p>${html}</p>`;
    }).join("");
  }
  var ALLOWED = /* @__PURE__ */ new Set([
    "p",
    "br",
    "div",
    "span",
    "b",
    "strong",
    "i",
    "em",
    "u",
    "s",
    "strike",
    "sub",
    "sup",
    "small",
    "font",
    "ul",
    "ol",
    "li",
    "blockquote",
    "pre",
    "code",
    "hr",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "td",
    "th",
    "caption",
    "a"
  ]);
  var KEEP_ATTR = { a: ["href"], table: ["border", "cellpadding"], td: ["colspan", "rowspan"], th: ["colspan", "rowspan"], font: ["color"] };
  function sanitizeHtml(html) {
    let s = String(html != null ? html : "");
    const body = s.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    if (body) s = body[1];
    s = s.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|head|title|meta|link|xml|object|embed|iframe|svg|math|form|noscript)\b[\s\S]*?<\/\1\s*>/gi, "").replace(/<(script|style|meta|link|object|embed|iframe|input|button|textarea|select|base|img)\b[^>]*\/?>/gi, "").replace(/<\/?o:p[^>]*>/gi, "");
    s = s.replace(/<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g, (m, slash, tag, attrs) => {
      var _a, _b, _c;
      const t = tag.toLowerCase();
      if (!ALLOWED.has(t)) return t === "br" ? "<br>" : "";
      if (slash) return `</${t}>`;
      const keep = KEEP_ATTR[t] || [];
      const out = [];
      for (const name of keep) {
        const am = attrs.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
        if (!am) continue;
        let v = (_c = (_b = (_a = am[2]) != null ? _a : am[3]) != null ? _b : am[4]) != null ? _c : "";
        if (name === "href" && !/^(https?:|mailto:|tel:)/i.test(v.trim())) continue;
        out.push(`${name}="${escapeHtml(v)}"`);
      }
      return `<${t}${out.length ? " " + out.join(" ") : ""}>`;
    });
    s = s.replace(/(<p>\s*(&nbsp;| |\s)*<\/p>\s*){2,}/gi, "<p>&nbsp;</p>").replace(/(<br>\s*){3,}/gi, "<br><br>").trim();
    if (s.length > MAX_HTML) return null;
    return s;
  }
  function toRaynetHtml({ html, text }, maxTextLen = 1e4) {
    const clean2 = html ? sanitizeHtml(html) : null;
    if (clean2 && clean2.replace(/<[^>]+>|&nbsp;|\s/g, "").length) return clean2;
    return textToHtml(String(text != null ? text : "").slice(0, maxTextLen));
  }
  var ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
  function htmlToText(html) {
    var _a;
    const clean2 = (_a = sanitizeHtml(html)) != null ? _a : String(html != null ? html : "");
    return clean2.replace(/<br>/gi, "\n").replace(/<li>/gi, "\n\u2022 ").replace(/<\/(p|div|h[1-6]|li|tr|table|blockquote|pre|ul|ol)>/gi, "\n").replace(/<hr>/gi, "\n").replace(/<\/t[dh]>/gi, "	").replace(/<[^>]+>/g, "").replace(/&(#\d+|#39|[a-z]+);/gi, (m, e) => {
      var _a2;
      return (_a2 = ENTITIES[e.toLowerCase()]) != null ? _a2 : e[0] === "#" ? String.fromCharCode(+e.slice(1)) : m;
    });
  }
  var REPLY_HEADER = /^\s*\*?(Od|From|Da|Von|De|Fra|Från)\s*:\s*\*?\s*\S/i;
  var SEPARATOR = "\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500";
  function emailActivityText({ text, html }, max = 3e4, { latestOnly = false } = {}) {
    let t = String(text != null ? text : "").trim() ? String(text) : htmlToText(html);
    t = t.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").replace(/[ \t]+\n/g, "\n").replace(/^_{10,}$/gm, "").replace(/^-{3,}\s*(Original Message|Původní zpráva|Messaggio originale|Ursprüngliche Nachricht)\s*-{3,}$/gim, "");
    const lines = t.split("\n");
    const out = [];
    lines.forEach((line, i) => {
      if (i > 0 && REPLY_HEADER.test(line) && out.some((l) => l.trim())) {
        while (out.length && !out[out.length - 1].trim()) out.pop();
        out.push("", SEPARATOR);
      }
      out.push(line.replace(/^\s*\*(\w[^*]{0,30}:)\*/, "$1"));
    });
    t = out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    if (latestOnly) {
      const parts = t.split("\n\n" + SEPARATOR + "\n");
      const top = parts[0].trim();
      t = top.replace(/\s+/g, "").length >= 40 || parts.length === 1 ? top : (top + "\n\n" + SEPARATOR + "\n" + parts[1]).trim();
      if (parts.length > (t === top ? 1 : 2)) t += "\n\n(star\u0161\xED zpr\xE1vy z vl\xE1kna jsou v Outlooku)";
    }
    return t.length > max ? t.slice(0, max) + "\n\n\u2026 (zkr\xE1ceno \u2013 cel\xFD e-mail je v Outlooku)" : t;
  }

  // lib/handlers.js
  var MAX_TEXT = 1e4;
  var MAX_EML_BYTES = 20 * 1024 * 1024;
  var InputError = class extends Error {
  };
  var json = (status, body) => ({ status, jsonBody: body });
  function credentials(request) {
    const instance = (request.headers.get("x-raynet-instance") || "").trim().toLowerCase() || null;
    if (instance && !/^[a-z0-9._-]{1,64}$/.test(instance)) throw new InputError("Neplatn\xFD n\xE1zev instance.");
    const token = (request.headers.get("x-raynet-token") || "").trim().replace(/^Bearer\s+/i, "");
    if (token) {
      if (!/^[A-Za-z0-9_-]{20,2000}$/.test(token)) throw new InputError("Neplatn\xFD form\xE1t API tokenu.");
      const parsed = parseRaynetToken(token);
      const user2 = (parsed == null ? void 0 : parsed.user) || (request.headers.get("x-raynet-user") || "").trim();
      if (!user2) throw new InputError("Z tokenu nejde zjistit u\u017Eivatele \u2013 vypl\u0148te v Nastaven\xED i p\u0159ihla\u0161ovac\xED e-mail.");
      return { token, user: user2, instance };
    }
    const user = (request.headers.get("x-raynet-user") || "").trim();
    const apiKey = (request.headers.get("x-raynet-key") || "").trim();
    if (!instance || !user || !apiKey)
      throw new InputError("Dopl\u0148te v Nastaven\xED API token, nebo instanci + p\u0159ihla\u0161ovac\xED e-mail + API kl\xED\u010D.");
    return { instance, user, apiKey };
  }
  function handler(fn) {
    return async (request, context) => {
      try {
        const creds = credentials(request);
        if (creds.token) creds.instance = await realInstance(creds) || creds.instance;
        const rn = createClient(creds);
        return await fn({ request, context, rn, creds });
      } catch (e) {
        if (e instanceof InputError) return json(400, { error: e.message });
        if (e instanceof RaynetError) {
          context.warn("Raynet error", e.status, e.message);
          return json(e.status === 401 || e.status === 403 ? 401 : 502, { error: "Raynet: " + e.message });
        }
        context.error(e);
        if (e instanceof TypeError && /fetch|network|load failed/i.test(e.message))
          return json(503, { error: "Raynet te\u010F neodpov\u011Bd\u011Bl (kr\xE1tk\xFD v\xFDpadek spojen\xED nebo p\u0159et\xED\u017Een\xED). Zkuste to pros\xEDm znovu za p\xE1r sekund." });
        return json(500, { error: e.message || "Neo\u010Dek\xE1van\xE1 chyba" });
      }
    };
  }
  var instanceCache = /* @__PURE__ */ new Map();
  async function realInstance(creds) {
    const c = instanceCache.get(creds.token);
    if (c && Date.now() - c.at < 60 * 60 * 1e3) return c.name;
    try {
      const { instance } = await createClient({ ...creds, instance: null }).securityInfo();
      const name = instance && /^[a-z0-9._-]{1,64}$/i.test(instance) ? instance.toLowerCase() : null;
      instanceCache.set(creds.token, { at: Date.now(), name });
      return name;
    } catch (e) {
      if (e instanceof RaynetError && (e.status === 401 || e.status === 403)) throw e;
      return null;
    }
  }
  async function requireOwner(rn) {
    const ownerId = await rn.findOwnerPersonId();
    if (!ownerId) throw new InputError("V\xE1\u0161 u\u017Eivatel nebyl v Raynetu nalezen \u2013 zkontrolujte \xFAdaje v Nastaven\xED.");
    return ownerId;
  }
  var txt = (s, n = MAX_TEXT) => s == null ? void 0 : String(s).slice(0, n);
  var num = (v) => v === null || v === void 0 || v === "" ? void 0 : Number(v);
  async function resolveParties(rn, b, context) {
    var _a, _b, _c, _d, _e;
    const report = { company: null, person: null };
    let companyId = num(b.companyId) || null;
    if (companyId) {
      report.company = { id: companyId, action: "existing" };
    } else if ((_b = (_a = b.newCompany) == null ? void 0 : _a.name) == null ? void 0 : _b.trim()) {
      const nc = b.newCompany;
      let found = null, how = null;
      if (nc.regNumber && (found = await rn.findCompanyByRegNumber(nc.regNumber))) how = "I\u010CO";
      if (!found && (found = await rn.findCompanyByExactName(nc.name))) how = "n\xE1zvu";
      if (!found && ((_c = b.newPerson) == null ? void 0 : _c.email)) {
        const cands = await rn.findCompaniesForEmail(b.newPerson.email, null);
        if (cands.length === 1) found = cands[0], how = cands[0].matchedBy;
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
    } else if ((_e = (_d = b.newPerson) == null ? void 0 : _d.lastName) == null ? void 0 : _e.trim()) {
      const np = b.newPerson;
      const found = np.email ? await rn.findPersonByEmail(np.email) : null;
      if (found) {
        personId = found.id;
        report.person = { id: found.id, name: found.name, action: "matched", how: "e-mailu" };
        if (!found.company && companyId) {
          try {
            await rn.addPersonToCompany(found.id, companyId, np.position);
          } catch (e) {
            context.warn("Vazba osoba\u2013firma selhala", e.message);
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
    if (!(eml == null ? void 0 : eml.base64)) return;
    try {
      const buffer = base64ToBytes(eml.base64);
      if (buffer.length > MAX_EML_BYTES) return warnings.push("E-mail je v\u011Bt\u0161\xED ne\u017E 20 MB, nep\u0159ilo\u017Een \u2013 p\u0159\xEDlohy ulo\u017Ete do Raynetu ru\u010Dn\u011B.");
      await rn.attachFile(entity, id, { fileName: safeFileName(eml.fileName || "email"), contentType: "message/rfc822", buffer });
    } catch (e) {
      warnings.push("E-mail se nepoda\u0159ilo p\u0159ilo\u017Eit: " + e.message);
    }
  }
  var MAX_FILE_BYTES = 20 * 1024 * 1024;
  var MAX_FILES_TOTAL = 40 * 1024 * 1024;
  async function attachFiles(rn, entity, id, files, warnings) {
    if (!id || !Array.isArray(files) || !files.length) return 0;
    let done = 0, total = 0;
    for (const f of files.slice(0, 30)) {
      try {
        const buffer = base64ToBytes(f.base64);
        if (buffer.length > MAX_FILE_BYTES) {
          warnings.push(`P\u0159\xEDloha \u201E${f.name}\u201C je v\u011Bt\u0161\xED ne\u017E 20 MB \u2013 nenahr\xE1na.`);
          continue;
        }
        if ((total += buffer.length) > MAX_FILES_TOTAL) {
          warnings.push("P\u0159\xEDlohy dohromady p\u0159esahuj\xED 40 MB \u2013 zbyl\xE9 nenahr\xE1ny.");
          break;
        }
        await rn.attachFile(entity, id, {
          fileName: String(f.name || "priloha").replace(/[\\/:*?"<>|\r\n]+/g, "_").slice(0, 150),
          contentType: f.contentType || "application/octet-stream",
          buffer
        });
        done++;
      } catch (e) {
        warnings.push(`P\u0159\xEDlohu \u201E${f.name}\u201C se nepoda\u0159ilo nahr\xE1t: ${e.message}`);
      }
    }
    return done;
  }
  async function logEmail(rn, { ownerId, companyId, personId, businessCaseId, subject, body, html, date }, warnings, { trySynced = true } = {}) {
    if (trySynced) {
      try {
        const synced = await rn.findSyncedEmail(subject, date);
        if (synced) {
          if (businessCaseId && synced.businessCase && synced.businessCase !== businessCaseId)
            warnings.push("E-mail byl v Raynetu p\u0159ipojen\xFD k jin\xE9mu OP \u2013 te\u010F je p\u0159ipojen\xFD k vybran\xE9mu.");
          await rn.linkEmail(synced.id, {
            company: companyId || void 0,
            businessCase: businessCaseId || void 0
          });
          return { id: synced.id, linked: true };
        }
      } catch (e) {
      }
    }
    try {
      const id = await rn.createEmailActivity({
        title: txt(subject || "(bez p\u0159edm\u011Btu)", 255),
        priority: "DEFAULT",
        owner: ownerId,
        company: companyId || void 0,
        person: personId || void 0,
        businessCase: businessCaseId || void 0,
        scheduledFrom: date || void 0,
        scheduledTill: date || void 0,
        description: emailActivityText({ text: body, html }, 8e3, { latestOnly: true }) || void 0
      });
      return id ? { id, linked: false } : null;
    } catch (e) {
      warnings.push("E-mailovou aktivitu se nepoda\u0159ilo vytvo\u0159it: " + e.message);
      return null;
    }
  }
  var config = handler(async ({ rn, creds }) => {
    const [ownerId, phases, types, categories] = await Promise.all([rn.findOwnerPersonId(), rn.listPhases(), rn.listTypes(), rn.listActivityCategories()]);
    return json(200, { ownerId, phases, types, categories, user: creds.user, instance: creds.instance });
  });
  var lookup = handler(async ({ request, rn }) => {
    const email = (request.query.get("email") || "").trim().toLowerCase();
    const name = (request.query.get("name") || "").trim();
    const domain = emailDomain(email);
    const freemail = FREEMAIL.has(domain);
    const personP = rn.findPersonByEmail(email);
    const [person, companies2, byName, similar] = await Promise.all([
      personP,
      rn.findCompaniesForEmail(email, personP),
      name ? rn.findPersonsByName(name).catch(() => []) : [],
      domain && !freemail ? rn.suggestCompaniesForDomain(domain).catch(() => []) : []
    ]);
    const known = new Set(companies2.map((c) => c.id));
    return json(200, {
      email,
      person,
      companies: companies2,
      // návrhy jen když nic přesného nenalezeno
      suggestions: companies2.length ? [] : similar.filter((c) => !known.has(c.id)),
      personCandidates: person ? [] : byName,
      domain,
      freemail
    });
  });
  var companies = handler(async ({ request, rn }) => json(200, await rn.searchCompanies(request.query.get("q") || "")));
  var ares = handler(async ({ request, rn }) => {
    const name = request.query.get("name");
    if (name) {
      let list;
      try {
        list = await aresSearchByName(name);
      } catch (e) {
        throw new InputError(e.message);
      }
      const withExisting = await Promise.all(
        list.slice(0, 10).map(async (f) => {
          const [detail, existing2] = await Promise.all([
            f.taxNumber ? null : aresByIco(f.regNumber).catch(() => null),
            rn.findCompanyByRegNumber(f.regNumber).catch(() => null)
          ]);
          return { ...f, taxNumber: f.taxNumber || (detail == null ? void 0 : detail.taxNumber) || null, vatGroup: f.vatGroup || !!(detail == null ? void 0 : detail.vatGroup), existing: existing2 };
        })
      );
      return json(200, withExisting);
    }
    let data;
    try {
      data = await aresByIco(request.query.get("ico") || "");
    } catch (e) {
      throw new InputError(e.message);
    }
    if (!data) return json(404, { error: "I\u010CO v ARES nenalezeno" });
    const existing = await rn.findCompanyByRegNumber(data.regNumber);
    return json(200, { ...data, existing });
  });
  var client = handler(async ({ request, rn }) => {
    const companyId = num(request.query.get("companyId"));
    if (!companyId) throw new InputError("Chyb\xED companyId");
    const now = request.query.get("now") || void 0;
    const [businessCases, upcoming, recent] = await Promise.all([
      rn.listBusinessCases(companyId),
      rn.listActivities({ companyId, from: now, limit: 10, sortDirection: "ASC", openOnly: true }).catch(() => []),
      rn.listActivities({ companyId, till: now, limit: 5, sortDirection: "DESC", types: ["Meeting", "Task", "PhoneCall", "Email"] }).catch(() => [])
    ]);
    return json(200, {
      companyUrl: rn.url("Company", companyId),
      businessCases: businessCases.map((b) => ({ ...b, url: rn.url("BusinessCase", b.id) })),
      upcoming,
      recent
    });
  });
  var agenda = handler(async ({ request, rn }) => {
    const ownerId = await requireOwner(rn);
    const items = await rn.listActivities({
      ownerId,
      from: request.query.get("from") || void 0,
      till: request.query.get("till") || void 0,
      limit: 100,
      types: ["Meeting", "Task", "PhoneCall"]
    });
    return json(200, items);
  });
  var businesscase = handler(async ({ request, context, rn }) => {
    var _a, _b, _c;
    const b = await request.json();
    if (!((_a = b.name) == null ? void 0 : _a.trim())) throw new InputError("Vypl\u0148te p\u0159edm\u011Bt obchodn\xEDho p\u0159\xEDpadu");
    if (!b.companyId && !((_c = (_b = b.newCompany) == null ? void 0 : _b.name) == null ? void 0 : _c.trim())) throw new InputError("Vyberte firmu nebo vypl\u0148te n\xE1zev nov\xE9 firmy");
    const ownerId = await requireOwner(rn);
    const { companyId, personId, report } = await resolveParties(rn, b, context);
    const value = num(b.estimatedValue);
    const bcData = Object.fromEntries(
      Object.entries({
        name: txt(b.name.trim(), 255),
        company: companyId,
        owner: ownerId,
        person: personId || void 0,
        businessCaseType: num(b.typeId),
        businessCasePhase: num(b.phaseId),
        estimatedValue: value,
        totalAmount: value,
        validFrom: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
        scheduledEnd: b.scheduledEnd || void 0,
        description: b.description ? textToHtml(txt(b.description)) : void 0
      }).filter(([, v]) => v !== void 0)
    );
    let id;
    try {
      id = await rn.createBusinessCase(bcData);
    } catch (e) {
      if (!bcData.businessCaseType || !(e instanceof RaynetError) || e.status !== 400) throw e;
      delete bcData.businessCaseType;
      id = await rn.createBusinessCase(bcData);
    }
    const warnings = [];
    const mail = b.createEmailActivity ? await logEmail(rn, { ownerId, companyId, personId, businessCaseId: id, subject: b.emailSubject || b.name, body: b.emailBody || b.description, html: b.emailHtml, date: b.emailDate }, warnings) : null;
    let filesAttached = 0;
    if (!(mail == null ? void 0 : mail.linked)) {
      await attachEml(rn, "businessCase", id, b.eml, warnings);
      filesAttached = await attachFiles(rn, "businessCase", id, b.files, warnings);
    }
    const code = await bcCode(rn, id);
    return json(201, { id, code, name: b.name.trim(), url: rn.businessCaseUrl(id), filesAttached, emailLinked: mail ? mail.linked : void 0, ...report, warnings });
  });
  var attach = handler(async ({ request, rn }) => {
    const b = await request.json();
    const bcId = num(b.businessCaseId);
    if (!bcId) throw new InputError("Vyberte obchodn\xED p\u0159\xEDpad");
    const ownerId = await requireOwner(rn);
    const warnings = [];
    const mail = b.createEmailActivity ? await logEmail(rn, { ownerId, companyId: num(b.companyId), personId: num(b.personId), businessCaseId: bcId, subject: b.emailSubject, body: b.emailBody, html: b.emailHtml, date: b.emailDate }, warnings) : null;
    let filesAttached = 0;
    if (!(mail == null ? void 0 : mail.linked)) {
      await attachEml(rn, "businessCase", bcId, b.eml, warnings);
      filesAttached = await attachFiles(rn, "businessCase", bcId, b.files, warnings);
    }
    if (b.phaseId) {
      try {
        await rn.setBusinessCasePhase(bcId, b.phaseId);
      } catch (e) {
        warnings.push("F\xE1zi OP se nepoda\u0159ilo zm\u011Bnit: " + e.message);
      }
    }
    const detail = await rn.getBusinessCase(bcId).catch(() => null);
    return json(200, { id: bcId, code: (detail == null ? void 0 : detail.code) || null, name: (detail == null ? void 0 : detail.name) || null, url: rn.businessCaseUrl(bcId), filesAttached, emailLinked: mail ? mail.linked : void 0, warnings });
  });
  var task = handler(async ({ request, context, rn }) => {
    var _a;
    const b = await request.json();
    if (!((_a = b.title) == null ? void 0 : _a.trim())) throw new InputError("Vypl\u0148te n\xE1zev \xFAkolu");
    if (!b.deadline) throw new InputError("Vypl\u0148te term\xEDn \xFAkolu");
    const ownerId = await requireOwner(rn);
    const { companyId, personId, report } = await resolveParties(rn, b, context);
    const note = b.description ? textToHtml(txt(b.description)) : "";
    const mail = b.includeEmail ? toRaynetHtml({ html: b.emailHtml, text: b.emailBody }) : "";
    const mailHead = b.includeEmail ? `<p><b>E-mail:</b> ${escapeHtmlLite(b.emailSubject || "")}${b.emailFrom ? " \u2013 od " + escapeHtmlLite(b.emailFrom) : ""}</p>` : "";
    const description = [note, mail ? "<hr>" + mailHead + mail : ""].filter(Boolean).join("") || void 0;
    const DT = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
    for (const k of ["deadline", "scheduledFrom", "scheduledTill", "completed"])
      if (b[k] && !DT.test(b[k])) throw new InputError("Neplatn\xE9 datum: " + k);
    if (b.scheduledFrom && b.scheduledTill && b.scheduledTill < b.scheduledFrom) throw new InputError("Konec napl\xE1nov\xE1n\xED je d\u0159\xEDv ne\u017E za\u010D\xE1tek.");
    const assigner = num(b.ownerId) || ownerId;
    const resolver = num(b.resolverId) || assigner;
    const tags = (Array.isArray(b.tags) ? b.tags : String(b.tags || "").split(",")).map((t) => txt(String(t).trim(), 60)).filter(Boolean).slice(0, 20);
    const id = await rn.createTask({
      title: txt(b.title.trim(), 255),
      priority: ["MINOR", "DEFAULT", "CRITICAL"].includes(b.priority) ? b.priority : "DEFAULT",
      category: num(b.categoryId),
      owner: assigner,
      resolver,
      deadline: b.deadline,
      scheduledFrom: b.scheduledFrom || void 0,
      scheduledTill: b.scheduledTill || void 0,
      completed: b.completed || void 0,
      solution: b.completed && b.solution ? textToHtml(txt(b.solution)) : void 0,
      tags: tags.length ? tags : void 0,
      company: companyId || void 0,
      person: personId || void 0,
      businessCase: num(b.businessCaseId),
      description
    });
    const warnings = [];
    if (b.personal || b.completed) {
      try {
        await rn.updateTask(id, { ...b.personal ? { personal: true } : {}, ...b.completed ? { status: "COMPLETED", completed: b.completed } : {} });
      } catch (e) {
        warnings.push("\xDAkol je zalo\u017Een\xFD, ale " + (b.personal ? "soukrom\xED" : "dokon\u010Den\xED") + " se nepoda\u0159ilo nastavit: " + e.message);
      }
    }
    const filesAttached = await attachFiles(rn, "task", id, b.files, warnings);
    await attachEml(rn, "task", id, b.eml, warnings);
    return json(201, { id, url: rn.url("Task", id), handedOver: resolver !== ownerId, filesAttached, ...report, warnings });
  });
  var meeting = handler(async ({ request, context, rn }) => {
    var _a, _b;
    const b = await request.json();
    if (!((_a = b.title) == null ? void 0 : _a.trim())) throw new InputError("Vypl\u0148te n\xE1zev");
    if (!b.scheduledFrom) throw new InputError("Vypl\u0148te za\u010D\xE1tek");
    const ownerId = await requireOwner(rn);
    const kind = b.kind === "phonecall" ? "phonecall" : "meeting";
    const description = [b.place ? `M\xEDsto: ${b.place}` : null, ((_b = b.attendees) == null ? void 0 : _b.length) ? `\xDA\u010Dastn\xEDci: ${b.attendees.join(", ")}` : null, b.description].filter(Boolean).join("\n\n");
    if (b.raynetId && kind === "meeting") {
      try {
        await rn.updateMeeting(num(b.raynetId), {
          title: txt(b.title.trim(), 255),
          priority: "DEFAULT",
          scheduledFrom: b.scheduledFrom,
          scheduledTill: b.scheduledTill || void 0,
          meetingPlace: b.place || void 0,
          description: textToHtml(txt(description))
        });
        return json(200, { id: num(b.raynetId), url: rn.url("Meeting", b.raynetId), action: "updated", warnings: [] });
      } catch (e) {
        if (e.status !== 404) throw e;
      }
    }
    const { companyId, personId, report } = await resolveParties(rn, b, context);
    const data = {
      title: txt(b.title.trim(), 255),
      priority: "DEFAULT",
      owner: ownerId,
      company: companyId || void 0,
      person: personId || void 0,
      businessCase: num(b.businessCaseId),
      scheduledFrom: b.scheduledFrom,
      scheduledTill: b.scheduledTill || void 0,
      description: textToHtml(txt(description))
    };
    const id = kind === "meeting" ? await rn.createMeeting({ ...data, meetingPlace: b.place || void 0 }) : await rn.createPhoneCall(data);
    return json(201, { id, kind, url: rn.url(kind === "meeting" ? "Meeting" : "PhoneCall", id), action: "created", ...report, warnings: [] });
  });
  var bcbycode = handler(async ({ request, rn }) => {
    const code = findBcCode(request.query.get("code"));
    if (!code) throw new InputError("Neplatn\xE9 \u010D\xEDslo OP");
    const bc = await rn.findBusinessCaseByCode(code);
    if (!bc) return json(404, { error: `${code} v Raynetu nenalezen` });
    return json(200, { ...bc, url: rn.businessCaseUrl(bc.id) });
  });
  var users = handler(async ({ rn }) => {
    const [me, list] = await Promise.all([rn.findOwnerPersonId(), rn.listUsers()]);
    return json(200, { me, users: list });
  });
  var overdue = handler(async ({ request, rn }) => {
    const ownerId = await requireOwner(rn);
    const today = /^\d{4}-\d{2}-\d{2}$/.test(request.query.get("today") || "") ? request.query.get("today") : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    return json(200, await rn.listOverdueTasks(ownerId, today));
  });
  var taskupdate = handler(async ({ request, rn }) => {
    const b = await request.json();
    const id = num(b.id);
    if (!id) throw new InputError("Chyb\xED ID \xFAkolu");
    if (b.action === "complete") {
      await rn.updateTask(id, { status: "COMPLETED", completed: b.now || void 0 });
      return json(200, { id, status: "COMPLETED" });
    }
    if (b.action === "postpone") {
      if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(b.deadline || "")) throw new InputError("Neplatn\xFD nov\xFD term\xEDn");
      await rn.updateTask(id, { deadline: b.deadline });
      return json(200, { id, deadline: b.deadline });
    }
    throw new InputError("Nezn\xE1m\xE1 akce");
  });
  var emaillog = handler(async ({ request, context, rn }) => {
    const b = await request.json();
    const ownerId = await requireOwner(rn);
    const { companyId, personId, report } = await resolveParties(rn, b, context);
    if (!companyId && !personId && !b.businessCaseId) throw new InputError("Vyberte firmu, osobu nebo OP, ke kter\xE9mu e-mail pat\u0159\xED");
    const warnings = [];
    const mail = await logEmail(rn, { ownerId, companyId, personId, businessCaseId: num(b.businessCaseId), subject: b.emailSubject, body: b.emailBody, html: b.emailHtml, date: b.emailDate }, warnings, { trySynced: !b.compose });
    if (!mail) throw new InputError(warnings.join(" "));
    const id = mail.id;
    let filesAttached = 0;
    if (!mail.linked) {
      if (b.businessCaseId) await attachEml(rn, "businessCase", num(b.businessCaseId), b.eml, warnings);
      filesAttached = b.businessCaseId ? await attachFiles(rn, "businessCase", num(b.businessCaseId), b.files, warnings) : await attachFiles(rn, "email", id, b.files, warnings);
    }
    return json(201, { id, url: rn.url("Email", id), filesAttached, emailLinked: mail.linked, ...report, warnings });
  });
  var sendlog = handler(async ({ request, context, rn }) => {
    var _a, _b, _c, _d, _e, _f, _g;
    const b = await request.json();
    const ownerId = await requireOwner(rn);
    const warnings = [];
    const mail = { subject: b.emailSubject, body: b.emailBody, html: b.emailHtml, date: b.emailDate };
    const code = findBcCode(b.emailSubject, b.emailBody);
    const codeBc = code ? await rn.findBusinessCaseByCode(code).catch(() => null) : null;
    const followUpDays = num((_a = b.explicit) == null ? void 0 : _a.followUpDays);
    if (b.explicit) {
      const explicit = { ...b.explicit };
      if (!explicit.businessCaseId && codeBc) {
        explicit.businessCaseId = codeBc.id;
        if (!explicit.companyId && !explicit.newCompany && ((_b = codeBc.company) == null ? void 0 : _b.id)) explicit.companyId = codeBc.company.id;
      }
      const { companyId, personId, report } = await resolveParties(rn, explicit, context);
      const bcId = num(explicit.businessCaseId);
      if (!companyId && !personId && !bcId) return json(200, { logged: false, reason: "bez c\xEDle" });
      const id = (_c = await logEmail(rn, { ownerId, companyId, personId, businessCaseId: bcId, ...mail }, warnings, { trySynced: false })) == null ? void 0 : _c.id;
      const filesAttached = id ? bcId ? await attachFiles(rn, "businessCase", bcId, b.files, warnings) : await attachFiles(rn, "email", id, b.files, warnings) : 0;
      const followUp = followUpDays ? await createFollowUp(rn, { ownerId, companyId, personId, businessCaseId: bcId, subject: b.emailSubject, days: followUpDays, now: b.emailDate }, warnings) : null;
      return json(id ? 201 : 200, { logged: !!id, id, mode: "explicit", businessCaseId: bcId || null, followUp, filesAttached, ...report, warnings });
    }
    if (b.auto && codeBc) {
      const id = (_e = await logEmail(rn, { ownerId, companyId: (_d = codeBc.company) == null ? void 0 : _d.id, businessCaseId: codeBc.id, ...mail }, warnings, { trySynced: false })) == null ? void 0 : _e.id;
      const filesAttached = id ? await attachFiles(rn, "businessCase", codeBc.id, b.files, warnings) : 0;
      return json(id ? 201 : 200, { logged: !!id, id, mode: "auto-op", businessCaseId: codeBc.id, code, filesAttached, warnings });
    }
    if (!b.auto) return json(200, { logged: false, reason: "vypnuto" });
    for (const r of (b.recipients || []).slice(0, 10)) {
      const email = String(r.email || "").trim().toLowerCase();
      if (!email) continue;
      const personP = rn.findPersonByEmail(email);
      const [person, companies2] = await Promise.all([personP, rn.findCompaniesForEmail(email, personP)]);
      const companyId = ((_f = person == null ? void 0 : person.company) == null ? void 0 : _f.id) || (companies2.length === 1 ? companies2[0].id : null);
      if (!person && !companyId) continue;
      const id = (_g = await logEmail(rn, { ownerId, companyId, personId: person == null ? void 0 : person.id, ...mail }, warnings, { trySynced: false })) == null ? void 0 : _g.id;
      const filesAttached = id ? await attachFiles(rn, "email", id, b.files, warnings) : 0;
      return json(id ? 201 : 200, { logged: !!id, id, mode: "auto", recipient: email, companyId, personId: (person == null ? void 0 : person.id) || null, filesAttached, warnings });
    }
    return json(200, { logged: false, reason: "\u017E\xE1dn\xFD zn\xE1m\xFD z\xE1kazn\xEDk mezi adres\xE1ty" });
  });
  async function createFollowUp(rn, { ownerId, companyId, personId, businessCaseId, subject, days, now }, warnings) {
    try {
      const m = String(now || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : /* @__PURE__ */ new Date();
      d.setUTCDate(d.getUTCDate() + Math.min(Math.max(days, 1), 90));
      const deadline = d.toISOString().slice(0, 10) + " 09:00";
      const clean2 = String(subject || "").replace(/^\s*((re|fw|fwd|odp|vs|aw|wg)\s*:\s*)+/i, "").trim();
      const id = await rn.createTask({
        title: txt(`Ozvat se: ${clean2 || "odeslan\xFD e-mail"}`, 255),
        priority: "DEFAULT",
        owner: ownerId,
        resolver: ownerId,
        deadline,
        company: companyId || void 0,
        person: personId || void 0,
        businessCase: businessCaseId || void 0,
        description: textToHtml(`P\u0159ipom\xEDnka z Outlooku \u2013 zkontrolovat, zda z\xE1kazn\xEDk na e-mail \u201E${clean2}\u201C odpov\u011Bd\u011Bl, p\u0159\xEDpadn\u011B se ozvat.`)
      });
      return { id, deadline };
    } catch (e) {
      warnings.push("P\u0159ipom\xEDnku se nepoda\u0159ilo vytvo\u0159it: " + e.message);
      return null;
    }
  }
  var escapeHtmlLite = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  async function bcCode(rn, id) {
    var _a;
    try {
      return ((_a = await rn.getBusinessCase(id)) == null ? void 0 : _a.code) || null;
    } catch {
      return null;
    }
  }
  function safeFileName(name) {
    const cleaned = String(name).replace(/[\\/:*?"<>|\r\n]+/g, "_").trim().slice(0, 120) || "email";
    return cleaned.toLowerCase().endsWith(".eml") ? cleaned : cleaned + ".eml";
  }

  // lib/local-api.js
  var ROUTES = {
    GET: ["config", "lookup", "companies", "ares", "client", "agenda", "bcbycode", "users", "overdue"],
    POST: ["businesscase", "attach", "task", "meeting", "emaillog", "sendlog", "taskupdate"]
  };
  var log = { log: console.log, warn: console.warn, error: console.error };
  async function call(method, path, body, headers) {
    var _a, _b;
    const url = new URL(path, "https://local.invalid/");
    const name = url.pathname.replace(/^\/+/, "").replace(/\/$/, "");
    if (!((_a = ROUTES[method]) == null ? void 0 : _a.includes(name))) return { status: 404, body: { error: "Nezn\xE1m\xFD po\u017Eadavek" } };
    const request = {
      headers: new Headers(headers || {}),
      query: url.searchParams,
      json: async () => body || {}
    };
    const res = await handlers_exports[name](request, log);
    return { status: res.status || 200, body: (_b = res.jsonBody) != null ? _b : {} };
  }
  globalThis.RNLocal = { call };
})();
