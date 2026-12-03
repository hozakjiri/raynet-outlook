// Minimální náhrady pro odlehčené JS prostředí klasického Outlooku (OnMessageSend bez DOM).
// Použijí se jen tam, kde daná funkce chybí; v prohlížeči nic nemění.
const g = globalThis;

if (typeof g.atob !== "function" || typeof g.btoa !== "function") {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  g.btoa = (bin) => {
    let out = "";
    for (let i = 0; i < bin.length; i += 3) {
      const a = bin.charCodeAt(i), b = bin.charCodeAt(i + 1), c = bin.charCodeAt(i + 2);
      const n = (a << 16) | ((b || 0) << 8) | (c || 0);
      out += A[(n >> 18) & 63] + A[(n >> 12) & 63] + (isNaN(b) ? "=" : A[(n >> 6) & 63]) + (isNaN(c) ? "=" : A[n & 63]);
    }
    return out;
  };
  g.atob = (s) => {
    s = String(s).replace(/=+$/, "");
    let out = "", buf = 0, bits = 0;
    for (const ch of s) {
      const v = A.indexOf(ch);
      if (v < 0) continue;
      buf = (buf << 6) | v;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        out += String.fromCharCode((buf >> bits) & 255);
      }
    }
    return out;
  };
}

if (typeof g.TextEncoder !== "function") {
  g.TextEncoder = class {
    encode(str) {
      const utf8 = unescape(encodeURIComponent(String(str)));
      const out = new Uint8Array(utf8.length);
      for (let i = 0; i < utf8.length; i++) out[i] = utf8.charCodeAt(i);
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
      } catch {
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
      return v === undefined ? null : v;
    }
  };
}
