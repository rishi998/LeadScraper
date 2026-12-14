import { clipDescription, decodeEntities, getText, htmlToText } from '../http';
import type { CareerProvider, Firm, RawPosting } from '../types';

const PAGE_SIZE = 25;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Nov 27, 2026" or "Fri Nov 20 00:00:00 UTC 2026" -> "2026-11-27". */
export function parseSiteDate(text: string | undefined): string | undefined {
  const m = text?.match(/([A-Za-z]{3})[a-z]*\s+(\d{1,2})(?:,|\s[\d:]+\s+UTC)?\s+(\d{4})/);
  if (!m) return undefined;
  const month = MONTHS.indexOf(m[1]!.toLowerCase());
  if (month < 0) return undefined;
  return `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[2]!.padStart(2, '0')}`;
}

export function parseSuccessFactorsResults(
  html: string,
  site: { firm: Firm; source: string; origin: string },
): RawPosting[] {
  const postings: RawPosting[] = [];
  for (const row of html.split('<tr class="data-row">').slice(1)) {
    const link = row.match(/<a\b[^>]*class="jobTitle-link"[^>]*>([\s\S]*?)<\/a>/);
    const href = link?.[0].match(/href="([^"]+)"/)?.[1];
    if (!link || !href) continue;
    const path = decodeEntities(href);
    const externalId = path.match(/\/(\d+)\/?$/)?.[1];
    if (!externalId) continue;
    const location = row.match(/<span class="jobLocation">\s*([^<]+)/)?.[1];
    postings.push({
      firm: site.firm,
      source: site.source,
      externalId,
      title: htmlToText(link[1] ?? ''),
      location: htmlToText(location ?? ''),
      url: new URL(path, site.origin).toString(),
      postedAt: parseSiteDate(row.match(/<span class="jobDate">\s*([^<]+)/)?.[1]),
    });
  }
  return postings;
}

/** SAP SuccessFactors career sites (EY, Deloitte India). */
export function successFactorsProvider(site: {
  firm: Firm;
  source: string;
  origin: string;
  /** Path of the search page, e.g. "/ey/search/". */
  searchPath: string;
  /** Extra query params, e.g. a location filter. */
  extraQuery?: Record<string, string>;
}): CareerProvider {
  return {
    firm: site.firm,
    source: site.source,
    async search(keyword, maxResults) {
      const postings: RawPosting[] = [];
      for (let start = 0; start < maxResults; start += PAGE_SIZE) {
        const params = new URLSearchParams({ q: keyword, ...site.extraQuery });
        if (start > 0) params.set('startrow', String(start));
        const page = parseSuccessFactorsResults(
          await getText(`${site.origin}${site.searchPath}?${params}`),
          site,
        );
        postings.push(...page);
        if (page.length < PAGE_SIZE) break;
      }
      return postings.slice(0, maxResults);
    },
    async fetchDetail(posting) {
      const html = await getText(posting.url);
      const start = html.indexOf('class="jobdescription"');
      if (start < 0) throw new Error(`No description found at ${posting.url}`);
      let fragment = html.slice(html.indexOf('>', start) + 1);
      const end = fragment.indexOf('class="customPlugin');
      if (end > 0) fragment = fragment.slice(0, end);
      return {
        description: clipDescription(htmlToText(fragment)),
        postedAt: parseSiteDate(html.match(/itemprop="datePosted" content="([^"]+)"/)?.[1]),
      };
    },
  };
}
