// Netlify Function (v2) – jediný vstupní bod pro /api/*.
// Převádí standardní Request na tvar, který používají handlery v lib/handlers.js.
import * as h from "../../lib/handlers.js";

const ROUTES = {
  GET: ["config", "lookup", "companies", "ares", "client", "agenda"],
  POST: ["businesscase", "attach", "task", "meeting", "emaillog", "sendlog"],
};

const log = {
  log: (...a) => console.log(...a),
  warn: (...a) => console.warn(...a),
  error: (...a) => console.error(...a),
};

// CORS – odesílací událost v klasickém Outlooku (JS runtime) volá API z jiného původu.
// Žádné cookies se nepoužívají, přihlášení je v hlavičkách, proto stačí „*“.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Raynet-Token, X-Raynet-Instance, X-Raynet-User, X-Raynet-Key",
  "Access-Control-Max-Age": "86400",
};

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  const name = url.pathname.replace(/^\/api\//, "").replace(/\/$/, "");
  if (!ROUTES[req.method]?.includes(name)) {
    return Response.json({ error: "Neznámý požadavek" }, { status: 404, headers: CORS });
  }
  const request = {
    headers: req.headers,
    query: url.searchParams,
    json: async () => {
      try {
        return await req.json();
      } catch {
        return {};
      }
    },
  };
  const res = await h[name](request, log);
  return Response.json(res.jsonBody ?? {}, {
    status: res.status || 200,
    headers: { "Cache-Control": "no-store", ...CORS },
  });
};

export const config = { path: "/api/*" };
