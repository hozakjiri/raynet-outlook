/* global Office */
// Zalogování e-mailu při odeslání (OnMessageSend) – volá Raynet přímo, bez serveru.
// Sestavuje se do web/src/launchevent.js (npm run build) – musí běžet i v klasickém Outlooku (JS runtime bez DOM).
import "./runtime-polyfills.js";
import { sendlog } from "./handlers.js";

const SETTINGS_KEY = "raynet";
// Outlook po 5 s zobrazí hlášku a odeslání podrží – celé zalogování musí stihnout dřív.
// Co nestihne, nevadí: Raynet si odeslanou poštu stejně synchronizuje sám.
const TIMEOUT_MS = 3500;
const log = { log() {}, warn() {}, error() {} };

const ok = (r) => r.status === Office.AsyncResultStatus.Succeeded;
const asyncGet = (prop) =>
  new Promise((resolve) => {
    if (!prop || typeof prop.getAsync !== "function") return resolve(prop);
    prop.getAsync((r) => resolve(ok(r) ? r.value : null));
  });
const bodyAs = (item, type) =>
  new Promise((resolve) => item.body.getAsync(type, (r) => resolve(ok(r) ? r.value || "" : "")));
const customProps = (item) => new Promise((resolve) => item.loadCustomPropertiesAsync((r) => resolve(ok(r) ? r.value : null)));
const pad = (n) => String(n).padStart(2, "0");
const raynetNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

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
  // přílohy se při odeslání nenahrávají (zdržovaly by odeslání; Raynet je má ze synchronizace pošty)
  const files = [];

  const request = {
    headers: new Headers(credentialHeaders(settings)),
    query: new URLSearchParams(),
    json: async () => ({
      recipients,
      explicit,
      auto: !!settings.autoLogSent,
      emailSubject: subject || "",
      emailBody: String(text || "").slice(0, 40000),
      emailHtml: String(html || "").slice(0, 300000),
      files,
      emailDate: raynetNow(),
    }),
  };
  return sendlog(request, log);
}

function onMessageSendHandler(event) {
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    event.completed({ allowEvent: true }); // odeslání nikdy neblokovat
  };
  // pojistka: odeslání pustit nejpozději po TIMEOUT_MS od začátku, ať se děje cokoli
  setTimeout(finish, TIMEOUT_MS);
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
