/* global Office */
"use strict";
// Jádro doplňku: nastavení, volání API, čtení položky Outlooku, pomocné funkce.

const RN = (window.RN = {});
RN.SETTINGS_KEY = "raynet";
RN.MAX_EML_BYTES = 20 * 1024 * 1024;

RN.$ = (id) => document.getElementById(id);
RN.el = (tag, attrs = {}, ...children) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined) e.append(c.nodeType ? c : String(c));
  return e;
};

// ---------------- nastavení (roamingSettings = poštovní schránka uživatele) ----------------

RN.loadSettings = () => {
  const s = Office.context.roamingSettings.get(RN.SETTINGS_KEY);
  if (!s) return null;
  return s.token || (s.instance && s.user && s.key) ? s : null;
};

RN.saveSettings = (s) =>
  new Promise((res, rej) => {
    Office.context.roamingSettings.set(RN.SETTINGS_KEY, s);
    Office.context.roamingSettings.saveAsync((r) =>
      r.status === Office.AsyncResultStatus.Succeeded ? res() : rej(new Error("Nastavení se nepodařilo uložit.")),
    );
  });

// ---------------- API ----------------

RN.api = async (method, path, body, creds) => {
  const s = creds || RN.settings;
  const headers = {};
  if (s.token) headers["X-Raynet-Token"] = s.token;
  else {
    headers["X-Raynet-User"] = s.user;
    headers["X-Raynet-Key"] = s.key;
  }
  if (s.instance) headers["X-Raynet-Instance"] = s.instance;
  if (s.token && s.user) headers["X-Raynet-User"] = s.user;
  // HTTP hlavičky smí obsahovat jen ASCII – neplatné hodnoty (např. jméno s diakritikou) vynecháme
  for (const k of Object.keys(headers)) if (/[^\x20-\x7e]/.test(headers[k])) delete headers[k];

  // Logika běží přímo v doplňku (rn-api.js) – Raynet a ARES se volají z Outlooku, bez serveru
  let status, data;
  try {
    ({ status, body: data } = await window.RNLocal.call(method, path.replace(/^\//, ""), body, headers));
  } catch (e) {
    throw new Error(
      typeof navigator !== "undefined" && navigator.onLine === false
        ? "Počítač je offline – zkontrolujte připojení k internetu."
        : "Raynet teď neodpověděl (krátký výpadek spojení nebo přetížení). Zkuste to prosím znovu za pár sekund.",
    );
  }
  if (status === 401) throw new Error((data.error || "Neplatné přihlašovací údaje.") + " Upravte je v Nastavení (⚙).");
  if (status >= 400) throw new Error(data.error || `Chyba (${status})`);
  return data;
};

// ---------------- čtení položky Outlooku ----------------

const call = (fn) =>
  new Promise((resolve, reject) =>
    fn((r) => (r.status === Office.AsyncResultStatus.Succeeded ? resolve(r.value) : reject(r.error))),
  );
const isAsync = (prop) => prop && typeof prop.getAsync === "function";
const getProp = async (prop) => (isAsync(prop) ? call((cb) => prop.getAsync(cb)) : prop);

/** Sjednocený pohled na otevřenou položku: e-mail / schůzka, čtení / psaní. */
/** Číslo OP v textu – např. „OP-26-148“ (stejné pravidlo jako lib/raynet.js findBcCode). */
RN.findBcCode = (...texts) => {
  for (const t of texts) {
    const m = String(t || "").match(/\bOP-\d{2}-\d{1,6}\b/i);
    if (m) return m[0].toUpperCase();
  }
  return null;
};

/** Předmět psaného e-mailu / schůzky – zápis. */
RN.setSubject = (text) =>
  new Promise((resolve, reject) =>
    Office.context.mailbox.item.subject.setAsync(text, (r) => (r.status === Office.AsyncResultStatus.Succeeded ? resolve() : reject(new Error(r.error?.message || "Předmět nejde změnit")))),
  );

RN.readItem = async () => {
  const item = Office.context.mailbox.item;
  const isAppt = item.itemType === Office.MailboxEnums.ItemType.Appointment;
  const compose = isAsync(item.subject);
  const info = {
    mode: isAppt ? "appointment" : compose ? "compose" : "read",
    compose,
    subject: (await getProp(item.subject)) || "",
    body: (await call((cb) => item.body.getAsync(Office.CoercionType.Text, cb))) || "",
    html: await call((cb) => item.body.getAsync(Office.CoercionType.Html, cb)).catch(() => ""),
    people: [], // { email, name, role }
  };
  const add = (list, role) => {
    for (const p of list || []) if (p?.emailAddress) info.people.push({ email: p.emailAddress.toLowerCase(), name: p.displayName || "", role });
  };

  if (isAppt) {
    info.start = new Date(await getProp(item.start));
    info.end = new Date(await getProp(item.end));
    info.location = (await getProp(item.location)) || "";
    add(await getProp(item.requiredAttendees), "účastník");
    add(await getProp(item.optionalAttendees), "volitelný");
    if (!compose && item.organizer) add([item.organizer], "organizátor");
    info.date = info.start;
  } else if (compose) {
    add(await getProp(item.to), "komu");
    add(await getProp(item.cc), "kopie");
    info.date = new Date();
  } else {
    add(item.from ? [item.from] : [], "odesílatel");
    add(item.to, "komu");
    add(item.cc, "kopie");
    info.date = item.dateTimeCreated ? new Date(item.dateTimeCreated) : new Date();
  }

  // přílohy (bez vložených obrázků z podpisu apod.)
  info.attachments = await RN.listAttachments(item, compose);

  // externí lidé = jiná doména než moje
  const me = (Office.context.mailbox.userProfile.emailAddress || "").toLowerCase();
  const myDomain = me.split("@")[1];
  const seen = new Set();
  info.external = info.people.filter((p) => {
    if (p.email === me || seen.has(p.email)) return false;
    seen.add(p.email);
    return p.email.split("@")[1] !== myDomain;
  });
  return info;
};

/** Seznam příloh položky: [{ id, name, contentType, size, isInline }] – jen soubory. */
RN.listAttachments = async (item, compose) => {
  try {
    let list;
    if (compose) {
      if (typeof item.getAttachmentsAsync !== "function") return [];
      list = await call((cb) => item.getAttachmentsAsync(cb));
    } else list = item.attachments || [];
    return (list || [])
      .filter((a) => String(a.attachmentType || "file").toLowerCase() === "file")
      .map((a) => ({ id: a.id, name: a.name, contentType: a.contentType, size: a.size || 0, isInline: !!a.isInline }));
  } catch {
    return [];
  }
};

RN.canReadAttachments = () =>
  typeof Office.context.mailbox.item?.getAttachmentContentAsync === "function" && !RN.isMobile();

/** Obsah vybraných příloh → [{ name, contentType, base64 }] (přeskočí, co nejde načíst). */
RN.getAttachmentFiles = async (attachments, warnings = []) => {
  const item = Office.context.mailbox.item;
  const out = [];
  for (const a of attachments) {
    try {
      const c = await call((cb) => item.getAttachmentContentAsync(a.id, cb));
      if (c.format !== "base64") {
        warnings.push(`Příloha „${a.name}“ má nepodporovaný formát (${c.format}) – nenahrána.`);
        continue;
      }
      out.push({ name: a.name, contentType: a.contentType, base64: c.content });
    } catch (e) {
      warnings.push(`Přílohu „${a.name}“ se nepodařilo načíst z Outlooku.`);
    }
  }
  return out;
};

/**
 * Otevřít odkaz ve výchozím prohlížeči (tam je uživatel do Raynetu přihlášený).
 * Odkaz s target=_blank by Outlook u domén z manifestu otevřel uvnitř doplňku.
 */
RN.openUrl = (url) => {
  if (!url) return;
  try {
    if (Office.context.ui && typeof Office.context.ui.openBrowserWindow === "function") {
      Office.context.ui.openBrowserWindow(url);
      return;
    }
  } catch {
    /* starší Outlook */
  }
  const w = window.open(url, "_blank", "noopener");
  if (!w) location.href = url; // poslední možnost (mobil)
};

/** Zkopírovat text do schránky – v doplňcích spolehlivěji přes execCommand, pak Clipboard API. */
RN.copyText = async (text) => {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  if (ok) return true;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

RN.fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " kB");

RN.getEmlBase64 = () => {
  const item = Office.context.mailbox.item;
  if (!Office.context.requirements.isSetSupported("Mailbox", "1.14") || typeof item.getAsFileAsync !== "function") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) =>
    item.getAsFileAsync((r) => resolve(r.status === Office.AsyncResultStatus.Succeeded ? r.value : null)),
  );
};

// Vazba schůzky v Outlooku na schůzku v Raynetu (custom properties položky)
RN.getCustomProp = async (name) => {
  try {
    const props = await call((cb) => Office.context.mailbox.item.loadCustomPropertiesAsync(cb));
    return props.get(name) || null;
  } catch {
    return null;
  }
};
RN.setCustomProp = async (name, value) => {
  const props = await call((cb) => Office.context.mailbox.item.loadCustomPropertiesAsync(cb));
  props.set(name, value);
  await call((cb) => props.saveAsync(cb));
};

RN.removeCustomProp = async (name) => {
  const props = await call((cb) => Office.context.mailbox.item.loadCustomPropertiesAsync(cb));
  props.remove(name);
  await call((cb) => props.saveAsync(cb));
};

/** Outlook v mobilu (iOS/Android) – některé funkce tam nejsou (nová schůzka v kalendáři, export .eml, připnutí). */
RN.isMobile = () => {
  const p = (Office.context.diagnostics && Office.context.diagnostics.platform) || Office.context.platform || "";
  return /ios|android/i.test(String(p));
};

RN.openOutlookAppointment = ({ subject, start, end, location, body, attendees }) => {
  if (RN.isMobile() || typeof Office.context.mailbox.displayNewAppointmentForm !== "function") return false;
  Office.context.mailbox.displayNewAppointmentForm({
    requiredAttendees: attendees || [],
    start,
    end,
    location: location || "",
    subject: subject || "",
    body: body || "",
  });
  return true;
};

// ---------------- pomocníci ----------------

RN.cleanSubject = (s) => String(s || "").replace(/^\s*((re|fw|fwd|odp|vs|aw|wg)\s*:\s*)+/i, "").trim();

RN.splitName = (displayName, email) => {
  const n = String(displayName || "").replace(/["']/g, "").trim();
  if (!n || n.includes("@")) {
    const parts = String(email || "").split("@")[0].split(/[._-]+/).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1));
    return parts.length > 1 ? { first: parts[0], last: parts.slice(1).join(" ") } : { first: "", last: parts[0] || "" };
  }
  if (n.includes(",")) {
    const [last, first] = n.split(",").map((x) => x.trim());
    return { first: first || "", last };
  }
  const parts = n.split(/\s+/);
  if (parts.length < 2) return { first: "", last: n };
  // Pořadí podle e-mailu: jan.crhonek@ → Jan Crhonek, i když Outlook ukazuje „Crhonek Jan“
  const norm = (x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const local = norm(String(email || "").split("@")[0]).split(/[._-]+/);
  if (local.length >= 2) {
    const iFirst = parts.findIndex((p) => norm(p) === local[0] || (local[0].length === 1 && norm(p)[0] === local[0]));
    const iLast = parts.findIndex((p) => norm(p) === local.at(-1));
    if (iFirst !== -1 && iLast !== -1 && iFirst !== iLast)
      return { first: parts[iFirst], last: parts.filter((_, i) => i !== iFirst).join(" ") };
  }
  return { first: parts.slice(0, -1).join(" "), last: parts.at(-1) };
};

const pad = (n) => String(n).padStart(2, "0");
/** Date → "YYYY-MM-DD HH:mm" (formát Raynet API, místní čas) */
RN.toRaynet = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
/** Date → hodnota pro <input type="datetime-local"> */
RN.toLocalInput = (d) => RN.toRaynet(d).replace(" ", "T");
RN.fromLocalInput = (v) => (v ? new Date(v) : null);
/** "YYYY-MM-DD HH:mm[:ss]" nebo ISO → Date */
RN.fromRaynet = (s) => (s ? new Date(String(s).replace(" ", "T")) : null);
RN.fmtDate = (d) =>
  d ? d.toLocaleString("cs-CZ", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
RN.fmtDay = (d) => d.toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "long" });
RN.fmtMoney = (v) => (v == null ? "" : Number(v).toLocaleString("cs-CZ", { maximumFractionDigits: 0 }) + " Kč");

RN.mailHeader = (info) => {
  const from = info.people.find((p) => p.role === "odesílatel");
  return [
    from ? `E-mail od: ${from.name ? from.name + " <" + from.email + ">" : from.email}` : null,
    `Datum: ${info.date.toLocaleString("cs-CZ")}`,
    `Předmět: ${info.subject}`,
  ]
    .filter(Boolean)
    .join("\n");
};
RN.trimBody = (b, n = 4000) => {
  const t = String(b || "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return t.length > n ? t.slice(0, n) + "\n…" : t;
};

RN.debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};

RN.status = (msg, kind = "info") => {
  const el = RN.$("status");
  el.textContent = msg;
  el.className = "status " + kind;
  el.hidden = !msg;
  if (msg) el.scrollIntoView({ block: "nearest" });
};
