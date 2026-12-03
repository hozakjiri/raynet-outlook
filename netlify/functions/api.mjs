// Netlify Function (v2) – jediný vstupní bod pro /api/*.
// Převádí standardní Request na tvar, který používají handlery v lib/handlers.js.
import * as h from "../../lib/handlers.js";

const ROUTES = {
  GET: ["config", "lookup", "companies", "ares", "client", "agenda"],
  POST: ["businesscase", "attach", "task", "meeting", "emaillog"],
};

const log = {
  log: (...a) => console.log(...a),
  warn: (...a) => console.warn(...a),
  error: (...a) => console.error(...a),
};

export default async (req) => {
  const url = new URL(req.url);
  const name = url.pathname.replace(/^\/api\//, "").replace(/\/$/, "");
  if (!ROUTES[req.method]?.includes(name)) {
    return Response.json({ error: "Neznámý požadavek" }, { status: 404 });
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
    headers: { "Cache-Control": "no-store" },
  });
};

export const config = { path: "/api/*" };
