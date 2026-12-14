import { getText } from '../http';
import type { CareerProvider, RawPosting } from '../types';

/**
 * Naukri's job API answers with "recaptcha required", and the public search page
 * does not include the listings in the HTML. This parser is used if a response
 * ever does contain the classic job cards.
 */
export function parseNaukriHtml(html: string): RawPosting[] {
  const postings: RawPosting[] = [];
  for (const block of html.split('cust-job-tuple').slice(1)) {
    const link = block.match(/<a[^>]*class="title"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    const company = block.match(/comp-name[^>]*>([\s\S]*?)<\//)?.[1];
    const location = block.match(/locWdth[^>]*>([\s\S]*?)<\//)?.[1];
    if (!link || !company) continue;
    const url = link[1]!;
    const id = url.match(/(\d{6,})/)?.[1] ?? url;
    postings.push({
      firm: company.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
      source: 'Naukri (India)',
      externalId: id,
      title: link[2]!.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
      location: (location ?? 'India').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
      url,
    });
  }
  return postings;
}

let blocked: Error | undefined;

/** Naukri India search. Reports a clear error when the site demands a browser check. */
export function naukriIndiaProvider(): CareerProvider {
  return {
    firm: 'Naukri',
    source: 'Naukri (India)',
    async search(keyword) {
      if (blocked) throw blocked;
      const slug = keyword.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const pageUrl = `https://www.naukri.com/${slug}-jobs-in-india`;
      const html = await getText(pageUrl);
      const fromHtml = parseNaukriHtml(html);
      if (fromHtml.length) return fromHtml;
      blocked = new Error(
        'Naukri asks for a browser check (recaptcha) and does not include listings in the page, so they could not be read',
      );
      throw blocked;
    },
    async fetchDetail(posting) {
      return { description: '', postedAt: posting.postedAt };
    },
  };
}