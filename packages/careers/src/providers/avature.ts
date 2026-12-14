import { clipDescription, getText, htmlToText } from '../http';
import type { CareerProvider, Firm, RawPosting } from '../types';

const PAGE_SIZE = 10;

export function parseAvatureResults(
  html: string,
  site: { firm: Firm; source: string },
): RawPosting[] {
  const postings: RawPosting[] = [];
  for (const article of html.split('<article class="article--result').slice(1)) {
    const link = article.match(/<a href="([^"]+\/JobDetail\/[^"]*?\/(\d+))"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) continue;
    const subtitle = article.match(/article__header__text__subtitle">([\s\S]*?)<\/div>/)?.[1] ?? '';
    const spans = [...subtitle.matchAll(/<span>([\s\S]*?)<\/span>/g)].map((m) => htmlToText(m[1] ?? ''));
    postings.push({
      firm: site.firm,
      source: site.source,
      externalId: link[2]!,
      title: htmlToText(link[3] ?? ''),
      location: spans[spans.length - 1] ?? '',
      url: link[1]!,
    });
  }
  return postings;
}

/** Avature career sites (Deloitte US - India offices). */
export function avatureProvider(site: {
  firm: Firm;
  source: string;
  /** e.g. "https://usijobs.deloitte.com/en_US/careersUSI/SearchJobs" */
  searchUrl: string;
  /** Appended to locations that carry no country, e.g. "India". */
  country: string;
}): CareerProvider {
  return {
    firm: site.firm,
    source: site.source,
    async search(keyword, maxResults) {
      const postings: RawPosting[] = [];
      for (let offset = 0; offset < maxResults; offset += PAGE_SIZE) {
        // Keyword goes in the query: the path form 404s on keywords containing a dot ("Node.js").
        const url = `${site.searchUrl}/?search=${encodeURIComponent(keyword)}&jobRecordsPerPage=${PAGE_SIZE}&jobOffset=${offset}`;
        const page = parseAvatureResults(await getText(url), site);
        postings.push(...page);
        if (page.length < PAGE_SIZE) break;
      }
      return postings.slice(0, maxResults).map((p) => ({
        ...p,
        location: p.location.includes(site.country) ? p.location : `${p.location}, ${site.country}`,
      }));
    },
    async fetchDetail(posting) {
      const html = await getText(posting.url);
      const start = html.indexOf('class="article__content"');
      if (start < 0) throw new Error(`No description found at ${posting.url}`);
      let fragment = html.slice(html.indexOf('>', start) + 1);
      const end = fragment.search(/<footer\b/);
      if (end > 0) fragment = fragment.slice(0, end);
      return { description: clipDescription(htmlToText(fragment)) };
    },
  };
}
