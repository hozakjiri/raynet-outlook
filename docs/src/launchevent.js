(() => {
  var __defProp = Object.defineProperty;
  var __defProps = Object.defineProperties;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
  var __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __spreadValues = (a, b) => {
    for (var prop in b || (b = {}))
      if (__hasOwnProp.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    if (__getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(b)) {
        if (__propIsEnum.call(b, prop))
          __defNormalProp(a, prop, b[prop]);
      }
    return a;
  };
  var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
  var __objRest = (source, exclude) => {
    var target = {};
    for (var prop in source)
      if (__hasOwnProp.call(source, prop) && exclude.indexOf(prop) < 0)
        target[prop] = source[prop];
    if (source != null && __getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(source)) {
        if (exclude.indexOf(prop) < 0 && __propIsEnum.call(source, prop))
          target[prop] = source[prop];
      }
    return target;
  };
  var __async = (__this, __arguments, generator) => {
    return new Promise((resolve, reject) => {
      var fulfilled = (value) => {
        try {
          step(generator.next(value));
        } catch (e) {
          reject(e);
        }
      };
      var rejected = (value) => {
        try {
          step(generator.throw(value));
        } catch (e) {
          reject(e);
        }
      };
      var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
      step((generator = generator.apply(__this, __arguments)).next());
    });
  };

  // lib/runtime-polyfills.js
  var g = globalThis;
  if (typeof g.atob !== "function" || typeof g.btoa !== "function") {
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    g.btoa = (bin) => {
      let out = "";
      for (let i = 0; i < bin.length; i += 3) {
        const a = bin.charCodeAt(i), b = bin.charCodeAt(i + 1), c = bin.charCodeAt(i + 2);
        const n = a << 16 | (b || 0) << 8 | (c || 0);
        out += A[n >> 18 & 63] + A[n >> 12 & 63] + (isNaN(b) ? "=" : A[n >> 6 & 63]) + (isNaN(c) ? "=" : A[n & 63]);
      }
      return out;
    };
    g.atob = (s) => {
      s = String(s).replace(/=+$/, "");
      let out = "", buf = 0, bits = 0;
      for (const ch of s) {
        const v = A.indexOf(ch);
        if (v < 0) continue;
        buf = buf << 6 | v;
        bits += 6;
        if (bits >= 8) {
          bits -= 8;
          out += String.fromCharCode(buf >> bits & 255);
        }
      }
      return out;
    };
  }
  if (typeof g.TextEncoder !== "function") {
    g.TextEncoder = class {
      encode(str) {
        const utf82 = unescape(encodeURIComponent(String(str)));
        const out = new Uint8Array(utf82.length);
        for (let i = 0; i < utf82.length; i++) out[i] = utf82.charCodeAt(i);
        return out;
      }
    };
  }
  if (typeof g.TextDecoder !== "function") {
    g.TextDecoder = class {
      decode(bytes) {
        let bin = "";
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        try {
          return decodeURIComponent(escape(bin));
        } catch (e) {
          return bin;
        }
      }
    };
  }
  if (typeof g.URLSearchParams !== "function") {
    g.URLSearchParams = class {
      constructor(init) {
        this._p = [];
        if (typeof init === "string")
          for (const part of init.replace(/^\?/, "").split("&").filter(Boolean)) {
            const [k, v = ""] = part.split("=");
            this._p.push([decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, " "))]);
          }
      }
      get(k) {
        const e = this._p.find((p) => p[0] === k);
        return e ? e[1] : null;
      }
      set(k, v) {
        this._p = this._p.filter((p) => p[0] !== k);
        this._p.push([k, String(v)]);
      }
      toString() {
        return this._p.map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v)).join("&");
      }
    };
  }
  if (typeof g.URL !== "function") {
    g.URL = class {
      constructor(href) {
        const [base, q = ""] = String(href).split("?");
        this._base = base;
        this.searchParams = new g.URLSearchParams(q);
      }
      toString() {
        const q = this.searchParams.toString();
        return this._base + (q ? "?" + q : "");
      }
      get href() {
        return this.toString();
      }
    };
  }
  if (typeof g.Headers !== "function") {
    g.Headers = class {
      constructor(init) {
        this._h = {};
        for (const k of Object.keys(init || {})) this._h[k.toLowerCase()] = String(init[k]);
      }
      get(k) {
        const v = this._h[String(k).toLowerCase()];
        return v === void 0 ? null : v;
      }
    };
  }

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
  function limitedFetch(url, init) {
    return __async(this, null, function* () {
      const safe = init.method === "GET";
      for (let attempt = 1; ; attempt++) {
        yield acquire();
        let res, err;
        try {
          res = yield fetch(url, init);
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
        yield sleep(400 * attempt + Math.random() * 300);
      }
    });
  }
  function createClient({ instance, user, apiKey, token }) {
    const auth = token ? "Bearer " + token : "Basic " + textToBase64(`${user}:${apiKey}`);
    function call(_0, _1) {
      return __async(this, arguments, function* (method, path, { query, json: json2, form, raw } = {}) {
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
        const res = yield limitedFetch(url2.toString(), { method, headers, body });
        const text = yield res.text();
        let data;
        try {
          data = text ? JSON.parse(text) : {};
        } catch (e) {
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
      });
    }
    function securityInfo() {
      return __async(this, null, function* () {
        var _a, _b;
        const d = yield call("GET", "/security/info");
        return { instance: d["X-Instance-Name"] || ((_a = d.data) == null ? void 0 : _a["X-Instance-Name"]) || null, username: d.username || ((_b = d.data) == null ? void 0 : _b.username) || null };
      });
    }
    const list = (path, query) => __async(this, null, function* () {
      return (yield call("GET", path, { query: __spreadValues({ limit: 20 }, query) })).data || [];
    });
    function findOwnerPersonId() {
      return __async(this, null, function* () {
        var _a, _b;
        const accounts = yield list("/userAccount/", { "username[LIKE_NOCASE]": user, limit: 5 });
        const acc = accounts.find((a) => (a.username || "").toLowerCase() === user.toLowerCase()) || accounts[0];
        return (_b = (_a = acc == null ? void 0 : acc.person) == null ? void 0 : _a.id) != null ? _b : null;
      });
    }
    function listPhases() {
      return __async(this, null, function* () {
        const cacheKey = instance || user;
        const c = phaseCache.get(cacheKey);
        if (c && Date.now() - c.at < 10 * 60 * 1e3) return c.data;
        const data = (yield list("/businessCasePhase/", { limit: 100 })).filter((p) => !p.locked).map((p) => {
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
      });
    }
    function listActivityCategories() {
      return __async(this, null, function* () {
        const cacheKey = (instance || user) + "|actcat";
        const c = phaseCache.get(cacheKey);
        if (c && Date.now() - c.at < 10 * 60 * 1e3) return c.data;
        let data = [];
        try {
          data = (yield list("/activityCategory/", { limit: 200 })).filter((t) => !t.locked && t.rowAccess !== "INVALID" && t["rowInfo.rowAccess"] !== "INVALID").map((t) => ({ id: t.id, name: t.code01 || t.value || `Kategorie ${t.id}` }));
        } catch (e) {
          data = [];
        }
        phaseCache.set(cacheKey, { at: Date.now(), data });
        return data;
      });
    }
    function listTypes() {
      return __async(this, null, function* () {
        const cacheKey = (instance || user) + "|types";
        const c = phaseCache.get(cacheKey);
        if (c && Date.now() - c.at < 10 * 60 * 1e3) return c.data;
        let data = [];
        try {
          data = (yield list("/businessCaseType/", { limit: 100 })).filter((t) => !t.locked && t.rowAccess !== "INVALID" && t["rowInfo.rowAccess"] !== "INVALID").map((t) => ({ id: t.id, name: t.code01 || t.value || t.name || `Typ ${t.id}` }));
        } catch (e) {
          data = [];
        }
        phaseCache.set(cacheKey, { at: Date.now(), data });
        return data;
      });
    }
    function findPersonByEmail(email) {
      return __async(this, null, function* () {
        if (!email) return null;
        return mapPerson((yield list("/person/", { "contactInfo.email[LIKE_NOCASE]": email, limit: 5 }))[0]);
      });
    }
    function findCompaniesForEmail(email, personPromise) {
      return __async(this, null, function* () {
        const domain = emailDomain(email);
        const useDomain = domain && !FREEMAIL.has(domain);
        const [person, exact, byDomain] = yield Promise.all([
          Promise.resolve(personPromise).catch(() => null),
          email ? list("/company/", { "primaryAddress-contactInfo.email[LIKE_NOCASE]": email, limit: 5 }) : [],
          useDomain ? list("/company/", { "primaryAddress-contactInfo.email[LIKE_NOCASE]": `%@${domain}`, limit: 10 }) : []
        ]);
        const seen = /* @__PURE__ */ new Map();
        const add = (c, how) => c && !seen.has(c.id) && seen.set(c.id, __spreadProps(__spreadValues({}, c), { matchedBy: how }));
        if (person == null ? void 0 : person.company) add(person.company, "osoby");
        for (const c of exact) add(mapCompany(c), "e-mailu");
        for (const c of byDomain) add(mapCompany(c), "dom\xE9ny");
        if (!seen.size && useDomain) {
          try {
            for (const c of yield list("/company/", { "primaryAddress-contactInfo.www[LIKE_NOCASE]": `%${domain}%`, limit: 10 }))
              add(mapCompany(c), "webu");
          } catch (e) {
          }
        }
        return [...seen.values()];
      });
    }
    function findCompanyByRegNumber(regNumber) {
      return __async(this, null, function* () {
        const ico = String(regNumber || "").replace(/\s/g, "");
        if (!ico) return null;
        return mapCompany((yield list("/company/", { regNumber: ico, limit: 2 }))[0]);
      });
    }
    function findCompanyByExactName(name) {
      return __async(this, null, function* () {
        const n = String(name || "").trim();
        if (!n) return null;
        const hits = yield list("/company/", { "name[LIKE_NOCASE]": n, limit: 5 });
        return mapCompany(hits.find((c) => normalize(c.name) === normalize(n)) || null);
      });
    }
    function suggestCompaniesForDomain(domain) {
      return __async(this, null, function* () {
        const base = domain.split(".").slice(-2, -1)[0] || domain;
        const tokens = base.split(/[-_]/).filter((t) => t.length >= 3);
        const terms = /* @__PURE__ */ new Set([base, ...tokens]);
        if (base.length >= 8) terms.add(base.slice(0, 6));
        const seen = /* @__PURE__ */ new Map();
        for (const t of [...terms].slice(0, 4)) {
          for (const c of yield list("/company/", { "name[LIKE_NOCASE]": `%${t}%`, limit: 8 })) {
            if (!seen.has(c.id)) seen.set(c.id, __spreadProps(__spreadValues({}, mapCompany(c)), { matchedBy: "podobn\xE9ho n\xE1zvu" }));
          }
          if (seen.size >= 8) break;
        }
        return [...seen.values()].slice(0, 8);
      });
    }
    function findPersonsByName(fullName) {
      return __async(this, null, function* () {
        const parts = String(fullName).replace(/[,"'()]/g, " ").split(/\s+/).filter((p) => p.length >= 3 && !p.includes("@")).slice(0, 3);
        const found = /* @__PURE__ */ new Map();
        for (const last of parts) {
          const others = parts.filter((p) => p !== last).map((p) => p.toLowerCase().slice(0, 3));
          for (const p of yield list("/person/", { "lastName[LIKE_NOCASE]": last, limit: 10 })) {
            const firstOk = !others.length || others.some((o) => (p.firstName || "").toLowerCase().startsWith(o));
            if (firstOk && !found.has(p.id)) found.set(p.id, mapPerson(p));
          }
        }
        return [...found.values()].slice(0, 5);
      });
    }
    function searchCompanies(q) {
      return __async(this, null, function* () {
        if (!q || q.trim().length < 2) return [];
        return (yield list("/company/", { "name[LIKE_NOCASE]": `%${q.trim()}%`, limit: 15, sortColumn: "name", sortDirection: "ASC" })).map(
          mapCompany
        );
      });
    }
    const put = (path, json2) => __async(this, null, function* () {
      var _a;
      return (_a = (yield call("PUT", path, { json: json2 })).data) == null ? void 0 : _a.id;
    });
    function createCompany(_0) {
      return __async(this, arguments, function* (c, defaults = {}) {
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
      });
    }
    function createPerson(p, companyId) {
      return __async(this, null, function* () {
        return put("/person/", clean({
          titleBefore: p.titleBefore || void 0,
          firstName: p.firstName || void 0,
          lastName: p.lastName,
          titleAfter: p.titleAfter || void 0,
          contactInfo: clean({ email: p.email || void 0, tel1: p.phone || void 0, tel2: p.mobile || void 0 }),
          relationship: companyId ? clean({ company: companyId, type: p.position || "kontakt" }) : void 0
        }));
      });
    }
    function addPersonToCompany(personId, companyId, position) {
      return __async(this, null, function* () {
        return put(`/person/${personId}/relationship/`, { company: companyId, type: position || "kontakt" });
      });
    }
    const createBusinessCase = (bc) => put("/businessCase/", bc);
    const createEmailActivity = (a) => put("/email/", a);
    function findSyncedEmail(subject, dateStr) {
      return __async(this, null, function* () {
        var _a, _b, _c, _d;
        const title = String(subject || "").trim();
        const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
        if (!title || !m) return null;
        const at = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
        const fmt = (t) => new Date(t).toISOString().slice(0, 16).replace("T", " ");
        const rows = yield list("/email/", {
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
      });
    }
    const linkEmail = (id, data) => call("POST", `/email/${id}/`, { json: clean(data) });
    function attachFile(_0, _1, _2) {
      return __async(this, arguments, function* (entityName, entityId, { fileName, contentType, buffer }) {
        var _a;
        let form;
        if (typeof FormData === "function" && typeof Blob === "function") {
          form = new FormData();
          form.append("file", new Blob([buffer], { type: contentType }), fileName);
        } else {
          form = multipartBody(fileName, contentType, buffer);
        }
        const up = yield call("POST", "/fileUpload", form.raw ? { raw: form } : { form });
        const f = up.data || up;
        yield call("PUT", `/attachment/${entityName}/${entityId}/`, {
          json: { uuid: f.uuid, fileName: f.fileName || fileName, contentType: f.contentType || contentType, fileSize: (_a = f.fileSize) != null ? _a : buffer.length }
        });
        return f.uuid;
      });
    }
    function listBusinessCases(_0) {
      return __async(this, arguments, function* (companyId, { active: active2 = true } = {}) {
        const q = { company: companyId, limit: 50, sortColumn: "rowInfo.updatedAt", sortDirection: "DESC" };
        if (active2) q.status = "B_ACTIVE";
        return (yield list("/businessCase/", q)).map(mapBusinessCase);
      });
    }
    function findBusinessCaseByCode(code) {
      return __async(this, null, function* () {
        const c = String(code || "").trim().toUpperCase();
        if (!c) return null;
        const found = (yield list("/businessCase/", { code: c, limit: 2 }))[0];
        return found ? mapBusinessCase(found) : null;
      });
    }
    function listUsers() {
      return __async(this, null, function* () {
        const key = (instance || user) + "|users";
        const c = phaseCache.get(key);
        if (c && Date.now() - c.at < 10 * 60 * 1e3) return c.data;
        const data = (yield list("/userAccount/", { limit: 500, sortColumn: "username", sortDirection: "ASC" })).filter((u) => {
          var _a;
          return (_a = u.person) == null ? void 0 : _a.id;
        }).map((u) => ({ personId: u.person.id, name: u.person.fullName || [u.person.firstName, u.person.lastName].filter(Boolean).join(" ") || u.username, username: u.username })).sort((a, b) => a.name.localeCompare(b.name, "cs"));
        phaseCache.set(key, { at: Date.now(), data });
        return data;
      });
    }
    function listOverdueTasks(personId, todayYmd) {
      return __async(this, null, function* () {
        const base = { limit: 100, sortColumn: "deadline", sortDirection: "ASC", "deadline[LT]": todayYmd };
        const [own, mine] = yield Promise.all([
          list("/task/", __spreadProps(__spreadValues({}, base), { "owner-id": personId })).catch(() => []),
          list("/task/", __spreadProps(__spreadValues({}, base), { personFilter: personId })).catch(() => [])
        ]);
        const seen = /* @__PURE__ */ new Set();
        return [...own, ...mine].filter((t) => !seen.has(t.id) && seen.add(t.id)).filter((t) => !["COMPLETED", "CANCELLED"].includes(t.status)).map((t) => __spreadProps(__spreadValues({}, mapActivity(t, "Task")), { resolver: t.resolver ? { id: t.resolver.id, name: t.resolver.fullName || t.resolver.name || null } : null, url: url("Task", t.id) }));
      });
    }
    function updateTask(id, data) {
      return __async(this, null, function* () {
        yield call("POST", `/task/${id}/`, { json: clean(__spreadValues({}, data)) });
        return id;
      });
    }
    function getBusinessCase(id) {
      return __async(this, null, function* () {
        return (yield call("GET", `/businessCase/${id}/`)).data;
      });
    }
    function setBusinessCasePhase(id, phaseId) {
      return __async(this, null, function* () {
        var _a, _b;
        const bc = yield getBusinessCase(id);
        yield call("POST", `/businessCase/${id}/`, {
          json: { name: bc.name, company: (_b = (_a = bc.company) == null ? void 0 : _a.id) != null ? _b : bc.company, businessCasePhase: Number(phaseId) }
        });
      });
    }
    function listActivities(_0) {
      return __async(this, arguments, function* ({ companyId, ownerId, from, till, limit = 30, sortDirection = "ASC", types, openOnly = false }) {
        const TYPES = {
          Meeting: { path: "/meeting/", dateField: "scheduledFrom" },
          Task: { path: "/task/", dateField: "deadline" },
          PhoneCall: { path: "/phonecall/", dateField: "scheduledFrom" },
          Email: { path: "/email/", dateField: "scheduledFrom" }
        };
        const wanted = (types || ["Meeting", "Task", "PhoneCall"]).filter((t) => TYPES[t]);
        const fetchType = (type) => __async(this, null, function* () {
          const { path, dateField } = TYPES[type];
          const q = { limit, sortColumn: dateField, sortDirection };
          if (companyId) q.companyContextFilter = companyId;
          if (ownerId) q["owner-id"] = ownerId;
          const fmt = (v) => dateField === "deadline" ? String(v).slice(0, 10) : v;
          if (from) q[`${dateField}[GE]`] = fmt(from);
          if (till) q[`${dateField}[LE]`] = fmt(till);
          try {
            return (yield list(path, q)).map((x) => mapActivity(x, type));
          } catch (e) {
            if (e.status === 401 || e.status === 403) throw e;
            return [];
          }
        });
        let items = (yield Promise.all(wanted.map(fetchType))).flat();
        if (openOnly) items = items.filter((a) => !["COMPLETED", "CANCELLED"].includes(a.status));
        const time = (a) => a.scheduledFrom ? new Date(String(a.scheduledFrom).replace(" ", "T")).getTime() : sortDirection === "ASC" ? Infinity : -Infinity;
        items.sort((x, y) => sortDirection === "ASC" ? time(x) - time(y) : time(y) - time(x));
        return items.slice(0, limit).map((a) => __spreadProps(__spreadValues({}, a), { url: url(a.type, a.id) }));
      });
    }
    const createTask = (t) => put("/task/", clean(t));
    const createPhoneCall = (a) => put("/phonecall/", clean(a));
    function createMeeting(m) {
      return __async(this, null, function* () {
        const _a = m, { meetingPlace } = _a, rest = __objRest(_a, ["meetingPlace"]);
        const id = yield put("/meeting/", clean(rest));
        if (meetingPlace) {
          try {
            yield call("POST", `/meeting/${id}/`, { json: { title: rest.title, priority: rest.priority, meetingPlace } });
          } catch (e) {
          }
        }
        return id;
      });
    }
    function updateMeeting(id, m) {
      return __async(this, null, function* () {
        yield call("POST", `/meeting/${id}/`, { json: clean(__spreadValues({}, m)) });
        return id;
      });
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
    } catch (e) {
    }
    return null;
  }

  // lib/ares.js
  var ARES = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/";
  function aresByIco(ico) {
    return __async(this, null, function* () {
      const clean2 = String(ico || "").replace(/\s/g, "");
      if (!/^\d{6,8}$/.test(clean2)) throw new Error("I\u010CO mus\xED m\xEDt 6\u20138 \u010D\xEDslic");
      const res = yield fetch(ARES + clean2.padStart(8, "0"), { headers: { Accept: "application/json" } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`ARES neodpov\xEDd\xE1 (HTTP ${res.status})`);
      const d = yield res.json();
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
    });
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
  function aresSearchByName(name) {
    return __async(this, null, function* () {
      const q = String(name || "").trim();
      if (q.length < 3) throw new Error("Zadejte aspo\u0148 3 znaky n\xE1zvu firmy");
      const res = yield fetch(ARES + "vyhledat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ obchodniJmeno: q, start: 0, pocet: 10 })
      });
      if (res.status === 400 || res.status === 404) return [];
      if (!res.ok) throw new Error(`ARES neodpov\xEDd\xE1 (HTTP ${res.status})`);
      const d = yield res.json();
      return (d.ekonomickeSubjekty || []).map(mapSubject);
    });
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
    return (request, context) => __async(this, null, function* () {
      try {
        const creds = credentials(request);
        if (creds.token) creds.instance = (yield realInstance(creds)) || creds.instance;
        const rn = createClient(creds);
        return yield fn({ request, context, rn, creds });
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
    });
  }
  var instanceCache = /* @__PURE__ */ new Map();
  function realInstance(creds) {
    return __async(this, null, function* () {
      const c = instanceCache.get(creds.token);
      if (c && Date.now() - c.at < 60 * 60 * 1e3) return c.name;
      try {
        const { instance } = yield createClient(__spreadProps(__spreadValues({}, creds), { instance: null })).securityInfo();
        const name = instance && /^[a-z0-9._-]{1,64}$/i.test(instance) ? instance.toLowerCase() : null;
        instanceCache.set(creds.token, { at: Date.now(), name });
        return name;
      } catch (e) {
        if (e instanceof RaynetError && (e.status === 401 || e.status === 403)) throw e;
        return null;
      }
    });
  }
  function requireOwner(rn) {
    return __async(this, null, function* () {
      const ownerId = yield rn.findOwnerPersonId();
      if (!ownerId) throw new InputError("V\xE1\u0161 u\u017Eivatel nebyl v Raynetu nalezen \u2013 zkontrolujte \xFAdaje v Nastaven\xED.");
      return ownerId;
    });
  }
  var txt = (s, n = MAX_TEXT) => s == null ? void 0 : String(s).slice(0, n);
  var num = (v) => v === null || v === void 0 || v === "" ? void 0 : Number(v);
  function resolveParties(rn, b, context) {
    return __async(this, null, function* () {
      var _a, _b, _c, _d, _e;
      const report = { company: null, person: null };
      let companyId = num(b.companyId) || null;
      if (companyId) {
        report.company = { id: companyId, action: "existing" };
      } else if ((_b = (_a = b.newCompany) == null ? void 0 : _a.name) == null ? void 0 : _b.trim()) {
        const nc = b.newCompany;
        let found = null, how = null;
        if (nc.regNumber && (found = yield rn.findCompanyByRegNumber(nc.regNumber))) how = "I\u010CO";
        if (!found && (found = yield rn.findCompanyByExactName(nc.name))) how = "n\xE1zvu";
        if (!found && ((_c = b.newPerson) == null ? void 0 : _c.email)) {
          const cands = yield rn.findCompaniesForEmail(b.newPerson.email, null);
          if (cands.length === 1) found = cands[0], how = cands[0].matchedBy;
        }
        if (found) {
          companyId = found.id;
          report.company = { id: found.id, name: found.name, action: "matched", how };
        } else {
          companyId = yield rn.createCompany(nc, b.companyDefaults || {});
          report.company = { id: companyId, name: nc.name, action: "created" };
        }
      }
      let personId = num(b.personId) || null;
      if (personId) {
        report.person = { id: personId, action: "existing" };
      } else if ((_e = (_d = b.newPerson) == null ? void 0 : _d.lastName) == null ? void 0 : _e.trim()) {
        const np = b.newPerson;
        const found = np.email ? yield rn.findPersonByEmail(np.email) : null;
        if (found) {
          personId = found.id;
          report.person = { id: found.id, name: found.name, action: "matched", how: "e-mailu" };
          if (!found.company && companyId) {
            try {
              yield rn.addPersonToCompany(found.id, companyId, np.position);
            } catch (e) {
              context.warn("Vazba osoba\u2013firma selhala", e.message);
            }
          }
        } else {
          personId = yield rn.createPerson(np, companyId);
          report.person = { id: personId, name: [np.firstName, np.lastName].filter(Boolean).join(" "), action: "created" };
        }
      }
      if (report.company) report.company.url = rn.url("Company", companyId);
      if (report.person) report.person.url = rn.url("Person", personId);
      return { companyId, personId, report };
    });
  }
  function attachEml(rn, entity, id, eml, warnings) {
    return __async(this, null, function* () {
      if (!(eml == null ? void 0 : eml.base64)) return;
      try {
        const buffer = base64ToBytes(eml.base64);
        if (buffer.length > MAX_EML_BYTES) return warnings.push("E-mail je v\u011Bt\u0161\xED ne\u017E 20 MB, nep\u0159ilo\u017Een \u2013 p\u0159\xEDlohy ulo\u017Ete do Raynetu ru\u010Dn\u011B.");
        yield rn.attachFile(entity, id, { fileName: safeFileName(eml.fileName || "email"), contentType: "message/rfc822", buffer });
      } catch (e) {
        warnings.push("E-mail se nepoda\u0159ilo p\u0159ilo\u017Eit: " + e.message);
      }
    });
  }
  var MAX_FILE_BYTES = 20 * 1024 * 1024;
  var MAX_FILES_TOTAL = 40 * 1024 * 1024;
  function attachFiles(rn, entity, id, files, warnings) {
    return __async(this, null, function* () {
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
          yield rn.attachFile(entity, id, {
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
    });
  }
  function logEmail(_0, _1, _2) {
    return __async(this, arguments, function* (rn, { ownerId, companyId, personId, businessCaseId, subject, body, html, date }, warnings, { trySynced = true } = {}) {
      if (trySynced) {
        try {
          const synced = yield rn.findSyncedEmail(subject, date);
          if (synced) {
            if (businessCaseId && synced.businessCase && synced.businessCase !== businessCaseId)
              warnings.push("E-mail byl v Raynetu p\u0159ipojen\xFD k jin\xE9mu OP \u2013 te\u010F je p\u0159ipojen\xFD k vybran\xE9mu.");
            yield rn.linkEmail(synced.id, {
              company: companyId || void 0,
              businessCase: businessCaseId || void 0
            });
            return { id: synced.id, linked: true };
          }
        } catch (e) {
        }
      }
      try {
        const id = yield rn.createEmailActivity({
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
    });
  }
  var config = handler((_0) => __async(void 0, [_0], function* ({ rn, creds }) {
    const [ownerId, phases, types, categories] = yield Promise.all([rn.findOwnerPersonId(), rn.listPhases(), rn.listTypes(), rn.listActivityCategories()]);
    return json(200, { ownerId, phases, types, categories, user: creds.user, instance: creds.instance });
  }));
  var lookup = handler((_0) => __async(void 0, [_0], function* ({ request, rn }) {
    const email = (request.query.get("email") || "").trim().toLowerCase();
    const name = (request.query.get("name") || "").trim();
    const domain = emailDomain(email);
    const freemail = FREEMAIL.has(domain);
    const personP = rn.findPersonByEmail(email);
    const [person, companies2, byName, similar] = yield Promise.all([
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
  }));
  var companies = handler((_0) => __async(void 0, [_0], function* ({ request, rn }) {
    return json(200, yield rn.searchCompanies(request.query.get("q") || ""));
  }));
  var ares = handler((_0) => __async(void 0, [_0], function* ({ request, rn }) {
    const name = request.query.get("name");
    if (name) {
      let list;
      try {
        list = yield aresSearchByName(name);
      } catch (e) {
        throw new InputError(e.message);
      }
      const withExisting = yield Promise.all(
        list.slice(0, 10).map((f) => __async(void 0, null, function* () {
          const [detail, existing2] = yield Promise.all([
            f.taxNumber ? null : aresByIco(f.regNumber).catch(() => null),
            rn.findCompanyByRegNumber(f.regNumber).catch(() => null)
          ]);
          return __spreadProps(__spreadValues({}, f), { taxNumber: f.taxNumber || (detail == null ? void 0 : detail.taxNumber) || null, vatGroup: f.vatGroup || !!(detail == null ? void 0 : detail.vatGroup), existing: existing2 });
        }))
      );
      return json(200, withExisting);
    }
    let data;
    try {
      data = yield aresByIco(request.query.get("ico") || "");
    } catch (e) {
      throw new InputError(e.message);
    }
    if (!data) return json(404, { error: "I\u010CO v ARES nenalezeno" });
    const existing = yield rn.findCompanyByRegNumber(data.regNumber);
    return json(200, __spreadProps(__spreadValues({}, data), { existing }));
  }));
  var client = handler((_0) => __async(void 0, [_0], function* ({ request, rn }) {
    const companyId = num(request.query.get("companyId"));
    if (!companyId) throw new InputError("Chyb\xED companyId");
    const now = request.query.get("now") || void 0;
    const [businessCases, upcoming, recent] = yield Promise.all([
      rn.listBusinessCases(companyId),
      rn.listActivities({ companyId, from: now, limit: 10, sortDirection: "ASC", openOnly: true }).catch(() => []),
      rn.listActivities({ companyId, till: now, limit: 5, sortDirection: "DESC", types: ["Meeting", "Task", "PhoneCall", "Email"] }).catch(() => [])
    ]);
    return json(200, {
      companyUrl: rn.url("Company", companyId),
      businessCases: businessCases.map((b) => __spreadProps(__spreadValues({}, b), { url: rn.url("BusinessCase", b.id) })),
      upcoming,
      recent
    });
  }));
  var agenda = handler((_0) => __async(void 0, [_0], function* ({ request, rn }) {
    const ownerId = yield requireOwner(rn);
    const items = yield rn.listActivities({
      ownerId,
      from: request.query.get("from") || void 0,
      till: request.query.get("till") || void 0,
      limit: 100,
      types: ["Meeting", "Task", "PhoneCall"]
    });
    return json(200, items);
  }));
  var businesscase = handler((_0) => __async(void 0, [_0], function* ({ request, context, rn }) {
    var _a, _b, _c;
    const b = yield request.json();
    if (!((_a = b.name) == null ? void 0 : _a.trim())) throw new InputError("Vypl\u0148te p\u0159edm\u011Bt obchodn\xEDho p\u0159\xEDpadu");
    if (!b.companyId && !((_c = (_b = b.newCompany) == null ? void 0 : _b.name) == null ? void 0 : _c.trim())) throw new InputError("Vyberte firmu nebo vypl\u0148te n\xE1zev nov\xE9 firmy");
    const ownerId = yield requireOwner(rn);
    const { companyId, personId, report } = yield resolveParties(rn, b, context);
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
      id = yield rn.createBusinessCase(bcData);
    } catch (e) {
      if (!bcData.businessCaseType || !(e instanceof RaynetError) || e.status !== 400) throw e;
      delete bcData.businessCaseType;
      id = yield rn.createBusinessCase(bcData);
    }
    const warnings = [];
    const mail = b.createEmailActivity ? yield logEmail(rn, { ownerId, companyId, personId, businessCaseId: id, subject: b.emailSubject || b.name, body: b.emailBody || b.description, html: b.emailHtml, date: b.emailDate }, warnings) : null;
    let filesAttached = 0;
    if (!(mail == null ? void 0 : mail.linked)) {
      yield attachEml(rn, "businessCase", id, b.eml, warnings);
      filesAttached = yield attachFiles(rn, "businessCase", id, b.files, warnings);
    }
    const code = yield bcCode(rn, id);
    return json(201, __spreadProps(__spreadValues({ id, code, name: b.name.trim(), url: rn.businessCaseUrl(id), filesAttached, emailLinked: mail ? mail.linked : void 0 }, report), { warnings }));
  }));
  var attach = handler((_0) => __async(void 0, [_0], function* ({ request, rn }) {
    const b = yield request.json();
    const bcId = num(b.businessCaseId);
    if (!bcId) throw new InputError("Vyberte obchodn\xED p\u0159\xEDpad");
    const ownerId = yield requireOwner(rn);
    const warnings = [];
    const mail = b.createEmailActivity ? yield logEmail(rn, { ownerId, companyId: num(b.companyId), personId: num(b.personId), businessCaseId: bcId, subject: b.emailSubject, body: b.emailBody, html: b.emailHtml, date: b.emailDate }, warnings) : null;
    let filesAttached = 0;
    if (!(mail == null ? void 0 : mail.linked)) {
      yield attachEml(rn, "businessCase", bcId, b.eml, warnings);
      filesAttached = yield attachFiles(rn, "businessCase", bcId, b.files, warnings);
    }
    if (b.phaseId) {
      try {
        yield rn.setBusinessCasePhase(bcId, b.phaseId);
      } catch (e) {
        warnings.push("F\xE1zi OP se nepoda\u0159ilo zm\u011Bnit: " + e.message);
      }
    }
    const detail = yield rn.getBusinessCase(bcId).catch(() => null);
    return json(200, { id: bcId, code: (detail == null ? void 0 : detail.code) || null, name: (detail == null ? void 0 : detail.name) || null, url: rn.businessCaseUrl(bcId), filesAttached, emailLinked: mail ? mail.linked : void 0, warnings });
  }));
  var task = handler((_0) => __async(void 0, [_0], function* ({ request, context, rn }) {
    var _a;
    const b = yield request.json();
    if (!((_a = b.title) == null ? void 0 : _a.trim())) throw new InputError("Vypl\u0148te n\xE1zev \xFAkolu");
    if (!b.deadline) throw new InputError("Vypl\u0148te term\xEDn \xFAkolu");
    const ownerId = yield requireOwner(rn);
    const { companyId, personId, report } = yield resolveParties(rn, b, context);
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
    const id = yield rn.createTask({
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
        yield rn.updateTask(id, __spreadValues(__spreadValues({}, b.personal ? { personal: true } : {}), b.completed ? { status: "COMPLETED", completed: b.completed } : {}));
      } catch (e) {
        warnings.push("\xDAkol je zalo\u017Een\xFD, ale " + (b.personal ? "soukrom\xED" : "dokon\u010Den\xED") + " se nepoda\u0159ilo nastavit: " + e.message);
      }
    }
    const filesAttached = yield attachFiles(rn, "task", id, b.files, warnings);
    yield attachEml(rn, "task", id, b.eml, warnings);
    return json(201, __spreadProps(__spreadValues({ id, url: rn.url("Task", id), handedOver: resolver !== ownerId, filesAttached }, report), { warnings }));
  }));
  var meeting = handler((_0) => __async(void 0, [_0], function* ({ request, context, rn }) {
    var _a, _b;
    const b = yield request.json();
    if (!((_a = b.title) == null ? void 0 : _a.trim())) throw new InputError("Vypl\u0148te n\xE1zev");
    if (!b.scheduledFrom) throw new InputError("Vypl\u0148te za\u010D\xE1tek");
    const ownerId = yield requireOwner(rn);
    const kind = b.kind === "phonecall" ? "phonecall" : "meeting";
    const description = [b.place ? `M\xEDsto: ${b.place}` : null, ((_b = b.attendees) == null ? void 0 : _b.length) ? `\xDA\u010Dastn\xEDci: ${b.attendees.join(", ")}` : null, b.description].filter(Boolean).join("\n\n");
    if (b.raynetId && kind === "meeting") {
      try {
        yield rn.updateMeeting(num(b.raynetId), {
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
    const { companyId, personId, report } = yield resolveParties(rn, b, context);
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
    const id = kind === "meeting" ? yield rn.createMeeting(__spreadProps(__spreadValues({}, data), { meetingPlace: b.place || void 0 })) : yield rn.createPhoneCall(data);
    return json(201, __spreadProps(__spreadValues({ id, kind, url: rn.url(kind === "meeting" ? "Meeting" : "PhoneCall", id), action: "created" }, report), { warnings: [] }));
  }));
  var bcbycode = handler((_0) => __async(void 0, [_0], function* ({ request, rn }) {
    const code = findBcCode(request.query.get("code"));
    if (!code) throw new InputError("Neplatn\xE9 \u010D\xEDslo OP");
    const bc = yield rn.findBusinessCaseByCode(code);
    if (!bc) return json(404, { error: `${code} v Raynetu nenalezen` });
    return json(200, __spreadProps(__spreadValues({}, bc), { url: rn.businessCaseUrl(bc.id) }));
  }));
  var users = handler((_0) => __async(void 0, [_0], function* ({ rn }) {
    const [me, list] = yield Promise.all([rn.findOwnerPersonId(), rn.listUsers()]);
    return json(200, { me, users: list });
  }));
  var overdue = handler((_0) => __async(void 0, [_0], function* ({ request, rn }) {
    const ownerId = yield requireOwner(rn);
    const today = /^\d{4}-\d{2}-\d{2}$/.test(request.query.get("today") || "") ? request.query.get("today") : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    return json(200, yield rn.listOverdueTasks(ownerId, today));
  }));
  var taskupdate = handler((_0) => __async(void 0, [_0], function* ({ request, rn }) {
    const b = yield request.json();
    const id = num(b.id);
    if (!id) throw new InputError("Chyb\xED ID \xFAkolu");
    if (b.action === "complete") {
      yield rn.updateTask(id, { status: "COMPLETED", completed: b.now || void 0 });
      return json(200, { id, status: "COMPLETED" });
    }
    if (b.action === "postpone") {
      if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(b.deadline || "")) throw new InputError("Neplatn\xFD nov\xFD term\xEDn");
      yield rn.updateTask(id, { deadline: b.deadline });
      return json(200, { id, deadline: b.deadline });
    }
    throw new InputError("Nezn\xE1m\xE1 akce");
  }));
  var emaillog = handler((_0) => __async(void 0, [_0], function* ({ request, context, rn }) {
    const b = yield request.json();
    const ownerId = yield requireOwner(rn);
    const { companyId, personId, report } = yield resolveParties(rn, b, context);
    if (!companyId && !personId && !b.businessCaseId) throw new InputError("Vyberte firmu, osobu nebo OP, ke kter\xE9mu e-mail pat\u0159\xED");
    const warnings = [];
    const mail = yield logEmail(rn, { ownerId, companyId, personId, businessCaseId: num(b.businessCaseId), subject: b.emailSubject, body: b.emailBody, html: b.emailHtml, date: b.emailDate }, warnings, { trySynced: !b.compose });
    if (!mail) throw new InputError(warnings.join(" "));
    const id = mail.id;
    let filesAttached = 0;
    if (!mail.linked) {
      if (b.businessCaseId) yield attachEml(rn, "businessCase", num(b.businessCaseId), b.eml, warnings);
      filesAttached = b.businessCaseId ? yield attachFiles(rn, "businessCase", num(b.businessCaseId), b.files, warnings) : yield attachFiles(rn, "email", id, b.files, warnings);
    }
    return json(201, __spreadProps(__spreadValues({ id, url: rn.url("Email", id), filesAttached, emailLinked: mail.linked }, report), { warnings }));
  }));
  var sendlog = handler((_0) => __async(void 0, [_0], function* ({ request, context, rn }) {
    var _a, _b, _c, _d, _e, _f, _g;
    const b = yield request.json();
    const ownerId = yield requireOwner(rn);
    const warnings = [];
    const mail = { subject: b.emailSubject, body: b.emailBody, html: b.emailHtml, date: b.emailDate };
    const code = findBcCode(b.emailSubject, b.emailBody);
    const codeBc = code ? yield rn.findBusinessCaseByCode(code).catch(() => null) : null;
    const followUpDays = num((_a = b.explicit) == null ? void 0 : _a.followUpDays);
    if (b.explicit) {
      const explicit = __spreadValues({}, b.explicit);
      if (!explicit.businessCaseId && codeBc) {
        explicit.businessCaseId = codeBc.id;
        if (!explicit.companyId && !explicit.newCompany && ((_b = codeBc.company) == null ? void 0 : _b.id)) explicit.companyId = codeBc.company.id;
      }
      const { companyId, personId, report } = yield resolveParties(rn, explicit, context);
      const bcId = num(explicit.businessCaseId);
      if (!companyId && !personId && !bcId) return json(200, { logged: false, reason: "bez c\xEDle" });
      const id = (_c = yield logEmail(rn, __spreadValues({ ownerId, companyId, personId, businessCaseId: bcId }, mail), warnings, { trySynced: false })) == null ? void 0 : _c.id;
      const filesAttached = id ? bcId ? yield attachFiles(rn, "businessCase", bcId, b.files, warnings) : yield attachFiles(rn, "email", id, b.files, warnings) : 0;
      const followUp = followUpDays ? yield createFollowUp(rn, { ownerId, companyId, personId, businessCaseId: bcId, subject: b.emailSubject, days: followUpDays, now: b.emailDate }, warnings) : null;
      return json(id ? 201 : 200, __spreadProps(__spreadValues({ logged: !!id, id, mode: "explicit", businessCaseId: bcId || null, followUp, filesAttached }, report), { warnings }));
    }
    if (b.auto && codeBc) {
      const id = (_e = yield logEmail(rn, __spreadValues({ ownerId, companyId: (_d = codeBc.company) == null ? void 0 : _d.id, businessCaseId: codeBc.id }, mail), warnings, { trySynced: false })) == null ? void 0 : _e.id;
      const filesAttached = id ? yield attachFiles(rn, "businessCase", codeBc.id, b.files, warnings) : 0;
      return json(id ? 201 : 200, { logged: !!id, id, mode: "auto-op", businessCaseId: codeBc.id, code, filesAttached, warnings });
    }
    if (!b.auto) return json(200, { logged: false, reason: "vypnuto" });
    for (const r of (b.recipients || []).slice(0, 10)) {
      const email = String(r.email || "").trim().toLowerCase();
      if (!email) continue;
      const personP = rn.findPersonByEmail(email);
      const [person, companies2] = yield Promise.all([personP, rn.findCompaniesForEmail(email, personP)]);
      const companyId = ((_f = person == null ? void 0 : person.company) == null ? void 0 : _f.id) || (companies2.length === 1 ? companies2[0].id : null);
      if (!person && !companyId) continue;
      const id = (_g = yield logEmail(rn, __spreadValues({ ownerId, companyId, personId: person == null ? void 0 : person.id }, mail), warnings, { trySynced: false })) == null ? void 0 : _g.id;
      const filesAttached = id ? yield attachFiles(rn, "email", id, b.files, warnings) : 0;
      return json(id ? 201 : 200, { logged: !!id, id, mode: "auto", recipient: email, companyId, personId: (person == null ? void 0 : person.id) || null, filesAttached, warnings });
    }
    return json(200, { logged: false, reason: "\u017E\xE1dn\xFD zn\xE1m\xFD z\xE1kazn\xEDk mezi adres\xE1ty" });
  }));
  function createFollowUp(_0, _1, _2) {
    return __async(this, arguments, function* (rn, { ownerId, companyId, personId, businessCaseId, subject, days, now }, warnings) {
      try {
        const m = String(now || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
        const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : /* @__PURE__ */ new Date();
        d.setUTCDate(d.getUTCDate() + Math.min(Math.max(days, 1), 90));
        const deadline = d.toISOString().slice(0, 10) + " 09:00";
        const clean2 = String(subject || "").replace(/^\s*((re|fw|fwd|odp|vs|aw|wg)\s*:\s*)+/i, "").trim();
        const id = yield rn.createTask({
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
    });
  }
  var escapeHtmlLite = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function bcCode(rn, id) {
    return __async(this, null, function* () {
      var _a;
      try {
        return ((_a = yield rn.getBusinessCase(id)) == null ? void 0 : _a.code) || null;
      } catch (e) {
        return null;
      }
    });
  }
  function safeFileName(name) {
    const cleaned = String(name).replace(/[\\/:*?"<>|\r\n]+/g, "_").trim().slice(0, 120) || "email";
    return cleaned.toLowerCase().endsWith(".eml") ? cleaned : cleaned + ".eml";
  }

  // lib/launchevent.src.js
  var SETTINGS_KEY = "raynet";
  var TIMEOUT_MS = 2e4;
  var log = { log() {
  }, warn() {
  }, error() {
  } };
  var ok = (r) => r.status === Office.AsyncResultStatus.Succeeded;
  var asyncGet = (prop) => new Promise((resolve) => {
    if (!prop || typeof prop.getAsync !== "function") return resolve(prop);
    prop.getAsync((r) => resolve(ok(r) ? r.value : null));
  });
  var bodyAs = (item, type) => new Promise((resolve) => item.body.getAsync(type, (r) => resolve(ok(r) ? r.value || "" : "")));
  var MAX_SEND_FILES = 10 * 1024 * 1024;
  function attachmentFiles(item) {
    return __async(this, null, function* () {
      if (typeof item.getAttachmentsAsync !== "function" || typeof item.getAttachmentContentAsync !== "function") return [];
      const list = yield new Promise((resolve) => item.getAttachmentsAsync((r) => resolve(ok(r) ? r.value || [] : [])));
      const out = [];
      let total = 0;
      for (const a of list) {
        if (String(a.attachmentType || "file").toLowerCase() !== "file" || a.isInline) continue;
        if ((total += a.size || 0) > MAX_SEND_FILES) break;
        const c = yield new Promise((resolve) => item.getAttachmentContentAsync(a.id, (r) => resolve(ok(r) ? r.value : null)));
        if (c && c.format === "base64") out.push({ name: a.name, contentType: a.contentType, base64: c.content });
      }
      return out;
    });
  }
  var customProps = (item) => new Promise((resolve) => item.loadCustomPropertiesAsync((r) => resolve(ok(r) ? r.value : null)));
  var pad = (n) => String(n).padStart(2, "0");
  var raynetNow = () => {
    const d = /* @__PURE__ */ new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  var withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
  function credentialHeaders(s) {
    const h = {};
    if (s.token) {
      h["X-Raynet-Token"] = s.token;
      if (s.user) h["X-Raynet-User"] = s.user;
    } else {
      h["X-Raynet-User"] = s.user;
      h["X-Raynet-Key"] = s.key;
    }
    if (s.instance) h["X-Raynet-Instance"] = s.instance;
    return h;
  }
  function logOnSend() {
    return __async(this, null, function* () {
      const settings = Office.context.roamingSettings.get(SETTINGS_KEY);
      if (!settings || !(settings.token || settings.user && settings.key)) return null;
      const item = Office.context.mailbox.item;
      const props = yield customProps(item);
      let explicit = null;
      const raw = props && props.get("raynetLog");
      if (raw) {
        try {
          explicit = JSON.parse(raw);
        } catch (e) {
          explicit = null;
        }
      }
      if (explicit && explicit.skip) return null;
      if (!explicit && !settings.autoLogSent) return null;
      const [subject, text, html, to, cc, bcc] = yield Promise.all([
        asyncGet(item.subject),
        bodyAs(item, Office.CoercionType.Text),
        bodyAs(item, Office.CoercionType.Html),
        asyncGet(item.to),
        asyncGet(item.cc),
        asyncGet(item.bcc)
      ]);
      const me = String(Office.context.mailbox.userProfile.emailAddress || "").toLowerCase();
      const myDomain = me.split("@")[1];
      const recipients = [...to || [], ...cc || [], ...bcc || []].map((r) => ({ email: String(r && r.emailAddress || "").toLowerCase(), name: r && r.displayName || "" })).filter((r) => r.email && r.email !== me && r.email.split("@")[1] !== myDomain);
      if (!explicit && !recipients.length) return null;
      const files = yield attachmentFiles(item).catch(() => []);
      const request = {
        headers: new Headers(credentialHeaders(settings)),
        query: new URLSearchParams(),
        json: () => __async(this, null, function* () {
          return {
            recipients,
            explicit,
            auto: !!settings.autoLogSent,
            emailSubject: subject || "",
            emailBody: String(text || "").slice(0, 4e4),
            emailHtml: String(html || "").slice(0, 3e5),
            files,
            emailDate: raynetNow()
          };
        })
      };
      return withTimeout(sendlog(request, log), TIMEOUT_MS);
    });
  }
  function onMessageSendHandler(event) {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      event.completed({ allowEvent: true });
    };
    try {
      logOnSend().then(finish, finish);
    } catch (e) {
      finish();
    }
  }
  if (typeof Office !== "undefined") {
    Office.onReady(() => {
    });
    if (Office.actions && Office.actions.associate) Office.actions.associate("onMessageSendHandler", onMessageSendHandler);
  }
})();
