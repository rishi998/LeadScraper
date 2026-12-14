import https from 'node:https';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export interface HttpResponse {
  status: number;
  text: string;
}

/**
 * Minimal HTTPS client. `node:https` is used on purpose: Workday's CDN
 * answers the global `fetch` (undici) with HTTP 429.
 */
export function request(
  url: string,
  options: { method?: 'GET' | 'POST'; json?: unknown; accept?: string; timeoutMs?: number } = {},
  redirects = 0,
): Promise<HttpResponse> {
  const body = options.json === undefined ? undefined : JSON.stringify(options.json);
  const headers: Record<string, string | number> = {
    'User-Agent': USER_AGENT,
    Accept: options.accept ?? '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    headers['Content-Length'] = Buffer.byteLength(body);
  }

  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: options.method ?? 'GET', headers }, (res) => {
      const status = res.statusCode ?? 0;
      const location = res.headers.location;
      if (status >= 300 && status < 400 && location && redirects < 4) {
        res.resume();
        resolve(request(new URL(location, url).toString(), { ...options, method: 'GET', json: undefined }, redirects + 1));
        return;
      }
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => resolve({ status, text: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.setTimeout(options.timeoutMs ?? 30_000, () => req.destroy(new Error(`Timeout: ${url}`)));
    req.on('error', reject);
    req.end(body);
  });
}

export async function getText(url: string): Promise<string> {
  const res = await request(url, { accept: 'text/html,*/*' });
  if (res.status !== 200) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text;
}

export async function getJson<T>(url: string, json?: unknown): Promise<T> {
  const res = await request(url, {
    method: json === undefined ? 'GET' : 'POST',
    json,
    accept: 'application/json',
  });
  if (res.status !== 200) throw new Error(`HTTP ${res.status} for ${url}`);
  return JSON.parse(res.text) as T;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  rsquo: "'",
  lsquo: "'",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
    if (code.startsWith('#')) {
      const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** HTML fragment -> single-spaced plain text. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const MAX_DESCRIPTION_CHARS = 20_000;

export function clipDescription(text: string): string {
  return text.length > MAX_DESCRIPTION_CHARS ? text.slice(0, MAX_DESCRIPTION_CHARS) : text;
}
