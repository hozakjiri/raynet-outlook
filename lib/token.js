// Raynet Bearer token (v2…) = base64url(CBOR mapa { i: id instance, u: login, k: API klíč }).
// Rozbalíme ho jen kvůli zjištění loginu uživatele (pro dohledání vlastníka záznamů).

function b64urlDecode(s) {
  return Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

// Minimální CBOR dekodér (mapy, texty, bajty, čísla, pole) – stačí pro Raynet token.
function decode(buf, pos = 0, depth = 0) {
  if (pos >= buf.length) throw new Error("Neúplný CBOR");
  if (depth > 8) throw new Error("Příliš vnořený CBOR");
  const ib = buf[pos++];
  const major = ib >> 5;
  const info = ib & 31;
  let len;
  if (info < 24) len = info;
  else if (info === 24) len = buf[pos++];
  else if (info === 25) (len = buf.readUInt16BE(pos)), (pos += 2);
  else if (info === 26) (len = buf.readUInt32BE(pos)), (pos += 4);
  else if (info === 31) len = null; // indefinite
  else throw new Error("Nepodporovaný CBOR");

  switch (major) {
    case 0:
      return [len, pos];
    case 2:
    case 3:
      if (len === null || pos + len > buf.length) throw new Error("Neúplný CBOR");
      if (major === 2) return [buf.subarray(pos, pos + len), pos + len];
      return [buf.toString("utf8", pos, pos + len), pos + len];
    case 4: {
      const arr = [];
      while (len === null ? pos < buf.length && buf[pos] !== 0xff : arr.length < len) {
        let v;
        [v, pos] = decode(buf, pos, depth + 1);
        arr.push(v);
      }
      return [arr, len === null ? pos + 1 : pos];
    }
    case 5: {
      const obj = {};
      let n = 0;
      while (len === null ? pos < buf.length && buf[pos] !== 0xff : n < len) {
        let k, v;
        [k, pos] = decode(buf, pos, depth + 1);
        [v, pos] = decode(buf, pos, depth + 1);
        obj[k] = v;
        n++;
      }
      return [obj, len === null ? pos + 1 : pos];
    }
    default:
      throw new Error("Nepodporovaný CBOR typ");
  }
}

/** Vrátí { instanceId, user } z Raynet API tokenu, nebo null, pokud token nejde přečíst. */
export function parseRaynetToken(token) {
  try {
    const [obj] = decode(b64urlDecode(token));
    if (obj && typeof obj.u === "string") return { instanceId: obj.i || null, user: obj.u };
  } catch {
    /* neznámý formát */
  }
  return null;
}
