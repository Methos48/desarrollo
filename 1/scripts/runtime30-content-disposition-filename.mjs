/**
 * Parse an HTTP Content-Disposition filename and recover UTF-8 bytes that
 * some legacy servers expose as an ISO-8859-1 header string.
 *
 * Supports RFC 5987 filename*=UTF-8''... and quoted/plain filename=...
 * Returns null for malformed extended values or missing filenames.
 */
export function resolveRuntime30ContentDispositionFilename(value) {
  if (typeof value !== "string" || value.length === 0) return null;

  const extended = /(?:^|;)\s*filename\*\s*=\s*(?:"([^"]*)"|([^;]*))/iu.exec(value);
  if (extended) {
    const encoded = (extended[1] ?? extended[2] ?? "").trim();
    const charsetPrefix = /^([^']*)'[^']*'(.*)$/u.exec(encoded);
    if (charsetPrefix && charsetPrefix[1].toLowerCase() !== "utf-8") return null;
    const payload = charsetPrefix ? charsetPrefix[2] : encoded;
    try {
      return decodeURIComponent(payload);
    } catch {
      return null;
    }
  }

  const plain = /(?:^|;)\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/iu.exec(value);
  const filename = (plain?.[1] ?? plain?.[2] ?? "").trim();
  if (!filename) return null;
  // A JS Headers implementation may expose UTF-8 octets as Latin-1 codepoints.
  // Re-decode only the Latin-1 range; already-decoded Unicode remains untouched.
  if (/[^\u0000-\u00FF]/u.test(filename)) return filename;
  const recovered = Buffer.from(filename, "latin1").toString("utf8");
  if (recovered.includes("\uFFFD") || /[\u0000-\u001F\u007F]/u.test(recovered)) return filename;
  return recovered;
}
