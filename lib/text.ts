export function fixMojibake(value: string) {
  if (!value || !/[ÃÂâ]/.test(value)) {
    return value;
  }
  try {
    // Re-decode common UTF-8 bytes that were mistakenly read as Latin-1.
    const bytes = new Uint8Array([...value].map((char) => char.charCodeAt(0) & 0xff));
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return decoded.includes("�") ? value : decoded;
  } catch {
    return value;
  }
}
