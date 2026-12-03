// Převody base64 ↔ bajty fungující v prohlížeči, v Outlooku i v Node (bez Node Bufferu).

/** base64 / base64url → Uint8Array */
export function base64ToBytes(b64) {
  let s = String(b64 || "").replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** text (UTF-8) → base64 */
export function textToBase64(text) {
  const bytes = new TextEncoder().encode(String(text));
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
