// Vstupní bod pro panel doplňku: handlery běží přímo v Outlooku (Raynet i ARES povolují volání z prohlížeče).
// Sestavuje se do web/src/rn-api.js (npm run build).
import * as h from "./handlers.js";

const ROUTES = {
  GET: ["config", "lookup", "companies", "ares", "client", "agenda", "bcbycode", "users", "overdue"],
  POST: ["businesscase", "attach", "task", "meeting", "emaillog", "sendlog", "taskupdate"],
};
const log = { log: console.log, warn: console.warn, error: console.error };

/** Volání „API“ stejně jako dřív přes server – vrací { status, body }. */
async function call(method, path, body, headers) {
  const url = new URL(path, "https://local.invalid/");
  const name = url.pathname.replace(/^\/+/, "").replace(/\/$/, "");
  if (!ROUTES[method]?.includes(name)) return { status: 404, body: { error: "Neznámý požadavek" } };
  const request = {
    headers: new Headers(headers || {}),
    query: url.searchParams,
    json: async () => body || {},
  };
  const res = await h[name](request, log);
  return { status: res.status || 200, body: res.jsonBody ?? {} };
}

globalThis.RNLocal = { call };
