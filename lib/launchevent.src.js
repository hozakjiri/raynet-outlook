/* global Office */
// Zalogování e-mailu při odeslání (OnMessageSend) – volá Raynet přímo, bez serveru.
// Sestavuje se do web/src/launchevent.js (npm run build) – musí běžet i v klasickém Outlooku (JS runtime bez DOM).
import "./runtime-polyfills.js";
import { sendlog } from "./handlers.js";

const SETTINGS_KEY = "raynet";
const TIMEOUT_MS = 20000;
const log = { log() {}, warn() {}, error() {} };

const ok = (r) => r.status === Office.AsyncResultStatus.Succeeded;
const asyncGet = (prop) =>
  new Promise((resolve) => {
    if (!prop || typeof prop.getAsync !== "function") return resolve(prop);
    prop.getAsync((r) => resolve(ok(r) ? r.value : null));
  });
const bodyAs = (item, type) =>
  new Promise((resolve) => item.body.getAsync(type, (r) => resolve(ok(r) ? r.value || "" : "")));
const MAX_SEND_FILES = 10 * 1024 * 1024; // při odeslání max. 10 MB příloh, ať odeslání nezdržuje

/** Přílohy psaného e-mailu → [{ name, contentType, base64 }] (jen soubory, ne vložené obrázky). */
async function attachmentFiles(item) {
  if (typeof item.getAttachmentsAsync !== "function" || typeof item.getAttachmentContentAsync !== "function") return [];
  const list = await new Promise((resolve) => item.getAttachmentsAsync((r) => resolve(ok(r) ? r.value || [] : [])));
  const out = [];
  let total = 0;
  for (const a of list) {
    if (String(a.attachmentType || "file").toLowerCase() !== "file" || a.isInline) continue;
    if ((total += a.size || 0) > MAX_SEND_FILES) break;
    const c = await new Promise((resolve) => item.getAttachmentContentAsync(a.id, (r) => resolve(ok(r) ? r.value : null)));
    if (c && c.format === "base64") out.push({ name: a.name, contentType: a.contentType, base64: c.content });
  }
  return out;
}
const customProps = (item) => new Promise((resolve) => item.loadCustomPropertiesAsync((r) => resolve(ok(r) ? r.value : null)));
const pad = (n) => String(n).padStart(2, "0");
const raynetNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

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

export async function logOnSend() {
  const settings = Office.context.roamingSettings.get(SETTINGS_KEY);
  if (!settings || !(settings.token || (settings.user && settings.key))) return null;
  const item = Office.context.mailbox.item;

  const props = await customProps(item);
  let explicit = null;
  const raw = props && props.get("raynetLog");
  if (raw) {
    try {
      explicit = JSON.parse(raw);
    } catch {
      explicit = null;
    }
  }
  if (explicit && explicit.skip) return null; // už zalogováno ručně z panelu
  if (!explicit && !settings.autoLogSent) return null;

  const [subject, text, html, to, cc, bcc] = await Promise.all([
    asyncGet(item.subject),
    bodyAs(item, Office.CoercionType.Text),
    bodyAs(item, Office.CoercionType.Html),
    asyncGet(item.to),
    asyncGet(item.cc),
    asyncGet(item.bcc),
  ]);
  const me = String(Office.context.mailbox.userProfile.emailAddress || "").toLowerCase();
  const myDomain = me.split("@")[1];
  const recipients = [...(to || []), ...(cc || []), ...(bcc || [])]
    .map((r) => ({ email: String((r && r.emailAddress) || "").toLowerCase(), name: (r && r.displayName) || "" }))
    .filter((r) => r.email && r.email !== me && r.email.split("@")[1] !== myDomain);
  if (!explicit && !recipients.length) return null; // interní e-mail
  const files = await attachmentFiles(item).catch(() => []);

  const request = {
    headers: new Headers(credentialHeaders(settings)),
    query: new URLSearchParams(),
    json: async () => ({
      recipients,
      explicit,
      auto: !!settings.autoLogSent,
      emailSubject: subject || "",
      emailBody: String(text || "").slice(0, 10000),
      emailHtml: String(html || "").slice(0, 300000),
      files,
      emailDate: raynetNow(),
    }),
  };
  return withTimeout(sendlog(request, log), TIMEOUT_MS);
}

function onMessageSendHandler(event) {
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    event.completed({ allowEvent: true }); // odeslání nikdy neblokovat
  };
  try {
    logOnSend().then(finish, finish);
  } catch {
    finish();
  }
}

if (typeof Office !== "undefined") {
  Office.onReady(() => {});
  if (Office.actions && Office.actions.associate) Office.actions.associate("onMessageSendHandler", onMessageSendHandler);
}
