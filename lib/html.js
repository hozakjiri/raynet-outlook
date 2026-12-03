// Formátovaný text pro Raynet (popisy aktivit, OP… se v Raynetu ukládají jako HTML).
// Bez DOM – funguje v panelu i v odlehčeném prostředí odesílací události klasického Outlooku.

const MAX_HTML = 100000;

export function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Prostý text → HTML se zachováním odstavců, řádků a odkazů. */
export function textToHtml(text) {
  const t = String(text ?? "").replace(/\r\n?/g, "\n").trim();
  if (!t) return "";
  return t
    .split(/\n{2,}/)
    .map((para) => {
      const html = escapeHtml(para)
        .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')
        .replace(/\n/g, "<br>");
      return `<p>${html}</p>`;
    })
    .join("");
}

// Povolené značky – běžné formátování e-mailů (zbytek se odstraní, text zůstane)
const ALLOWED = new Set([
  "p", "br", "div", "span", "b", "strong", "i", "em", "u", "s", "strike", "sub", "sup", "small", "font",
  "ul", "ol", "li", "blockquote", "pre", "code", "hr",
  "h1", "h2", "h3", "h4", "h5", "h6",
  "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption",
  "a",
]);
const KEEP_ATTR = { a: ["href"], table: ["border", "cellpadding"], td: ["colspan", "rowspan"], th: ["colspan", "rowspan"], font: ["color"] };

/** HTML e-mailu z Outlooku → bezpečné, čisté HTML pro Raynet. */
export function sanitizeHtml(html) {
  let s = String(html ?? "");
  // jen obsah <body>, pokud je
  const body = s.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (body) s = body[1];
  s = s
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|head|title|meta|link|xml|object|embed|iframe|svg|math|form|noscript)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(script|style|meta|link|object|embed|iframe|input|button|textarea|select|base|img)\b[^>]*\/?>/gi, "") // obrázky (cid:) v Raynetu nefungují
    .replace(/<\/?o:p[^>]*>/gi, "");

  // projít všechny značky a ponechat jen povolené s povolenými atributy
  s = s.replace(/<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g, (m, slash, tag, attrs) => {
    const t = tag.toLowerCase();
    if (!ALLOWED.has(t)) return t === "br" ? "<br>" : "";
    if (slash) return `</${t}>`;
    const keep = KEEP_ATTR[t] || [];
    const out = [];
    for (const name of keep) {
      const am = attrs.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
      if (!am) continue;
      let v = am[2] ?? am[3] ?? am[4] ?? "";
      if (name === "href" && !/^(https?:|mailto:|tel:)/i.test(v.trim())) continue; // žádné javascript: apod.
      out.push(`${name}="${escapeHtml(v)}"`);
    }
    return `<${t}${out.length ? " " + out.join(" ") : ""}>`;
  });

  // zbytečné prázdné odstavce z Outlooku (&nbsp;)
  s = s
    .replace(/(<p>\s*(&nbsp;| |\s)*<\/p>\s*){2,}/gi, "<p>&nbsp;</p>")
    .replace(/(<br>\s*){3,}/gi, "<br><br>")
    .trim();

  if (s.length > MAX_HTML) return null; // příliš dlouhé → volající použije prostý text
  return s;
}

/** Preferuj HTML, jinak prostý text převeď na HTML. */
export function toRaynetHtml({ html, text }, maxTextLen = 10000) {
  const clean = html ? sanitizeHtml(html) : null;
  if (clean && clean.replace(/<[^>]+>|&nbsp;|\s/g, "").length) return clean;
  return textToHtml(String(text ?? "").slice(0, maxTextLen));
}
