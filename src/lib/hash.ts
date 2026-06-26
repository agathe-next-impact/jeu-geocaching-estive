export function normalizeInput(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,;:!?'"`()\[\]{}]/g, ' ')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

export async function sha256Hex(value: string): Promise<string> {
  const normalized = normalizeInput(value);
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function matchesHash(value: string, expectedHash: string): Promise<boolean> {
  return (await sha256Hex(value)) === expectedHash;
}
