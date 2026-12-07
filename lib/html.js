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

// ---------- E-mailová aktivita („starý“ e-mail v Raynetu) ----------
// Raynet u e-mailu založeného přes API formátování (HTML) nezobrazuje – značky zahodí a text slepí.
// Proto sem jde čistý text se zachovanými řádky a s oddělenými zprávami ve vlákně.

const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };

/** HTML → prostý text s řádky (záloha, když prostý text e-mailu není k dispozici). */
export function htmlToText(html) {
  const clean = sanitizeHtml(html) ?? String(html ?? "");
  return clean
    .replace(/<br>/gi, "\n")
    .replace(/<li>/gi, "\n• ")
    .replace(/<\/(p|div|h[1-6]|li|tr|table|blockquote|pre|ul|ol)>/gi, "\n")
    .replace(/<hr>/gi, "\n")
    .replace(/<\/t[dh]>/gi, "\t")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#\d+|#39|[a-z]+);/gi, (m, e) => (ENTITIES[e.toLowerCase()] ?? (e[0] === "#" ? String.fromCharCode(+e.slice(1)) : m)));
}

const REPLY_HEADER = /^\s*\*?(Od|From|Da|Von|De|Fra|Från)\s*:\s*\*?\s*\S/i;
const SEPARATOR = "────────────────────────────";

/** Text e-mailu pro e-mailovou aktivitu: zachované řádky, bez zbytečných mezer, zprávy ve vlákně oddělené čarou. */
export function emailActivityText({ text, html }, max = 30000, { latestOnly = false } = {}) {
  let t = String(text ?? "").trim() ? String(text) : htmlToText(html);
  t = t
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/^_{10,}$/gm, "") // Outlook: čára před citovanou zprávou
    .replace(/^-{3,}\s*(Original Message|Původní zpráva|Messaggio originale|Ursprüngliche Nachricht)\s*-{3,}$/gim, "");
  const lines = t.split("\n");
  const out = [];
  lines.forEach((line, i) => {
    // začátek citované zprávy („Od: … / Odesláno: …“) → oddělit čarou
    if (i > 0 && REPLY_HEADER.test(line) && out.some((l) => l.trim())) {
      while (out.length && !out[out.length - 1].trim()) out.pop();
      out.push("", SEPARATOR);
    }
    out.push(line.replace(/^\s*\*(\w[^*]{0,30}:)\*/, "$1")); // „*Od:*“ → „Od:“
  });
  t = out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (latestOnly) {
    // jen poslední zpráva; u přeposlaného e-mailu s prázdným úvodem nechat i první citovanou
    const parts = t.split("\n\n" + SEPARATOR + "\n");
    const top = parts[0].trim();
    t = top.replace(/\s+/g, "").length >= 40 || parts.length === 1 ? top : (top + "\n\n" + SEPARATOR + "\n" + parts[1]).trim();
    if (parts.length > (t === top ? 1 : 2)) t += "\n\n(starší zprávy z vlákna jsou v Outlooku)";
  }
  return t.length > max ? t.slice(0, max) + "\n\n… (zkráceno – celý e-mail je v Outlooku)" : t;
}
