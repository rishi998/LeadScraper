import { clipDescription, getText, htmlToText, sleep } from '../http';
import type { CareerProvider, RawPosting } from '../types';

const PAGE_SIZE = 10;

/** Public LinkedIn guest search cards. One `<li>` per job. */
export function parseLinkedInSearchHtml(html: string): Array<Omit<RawPosting, 'firm' | 'source'> & { company: string }> {
  const jobs = [];
  for (const card of html.split('<li>').slice(1)) {
    const id = card.match(/urn:li:jobPosting:(\d+)/)?.[1];
    const title = card.match(/base-search-card__title">\s*([^<]+)/)?.[1];
    const company = card.match(/base-search-card__subtitle[\s\S]*?<a[^>]*>\s*([^<]+)/)?.[1];
    if (!id || !title || !company) continue;
    const location = card.match(/job-search-card__location">\s*([^<]+)/)?.[1] ?? '';
    const postedAt = card.match(/datetime="(\d{4}-\d{2}-\d{2})"/)?.[1];
    jobs.push({
      externalId: id,
      title: title.replace(/\s+/g, ' ').trim(),
      company: company.replace(/\s+/g, ' ').trim(),
      location: location.replace(/\s+/g, ' ').trim(),
      url: `https://www.linkedin.com/jobs/view/${id}`,
      postedAt,
    });
  }
  return jobs;
}

/** LinkedIn public job search, limited to India. */
export function linkedInIndiaProvider(): CareerProvider {
  return {
    firm: 'LinkedIn',
    source: 'LinkedIn (India)',
    async search(keyword, maxResults) {
      const postings: RawPosting[] = [];
      const seen = new Set<string>();
      const pages = Math.min(8, Math.ceil(maxResults / PAGE_SIZE));
      for (let page = 0; page < pages && postings.length < maxResults; page += 1) {
        const html = await getText(
          `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(keyword)}&location=India&start=${page * PAGE_SIZE}`,
        );
        const cards = parseLinkedInSearchHtml(html);
        if (!cards.length) break;
        for (const card of cards) {
          if (seen.has(card.externalId)) continue;
          seen.add(card.externalId);
          const location = /india/i.test(card.location) ? card.location : `${card.location}, India`;
          postings.push({
            firm: card.company,
            source: 'LinkedIn (India)',
            externalId: card.externalId,
            title: card.title,
            location,
            url: card.url,
            postedAt: card.postedAt,
          });
          if (postings.length >= maxResults) break;
        }
        await sleep(400);
      }
      return postings;
    },
    async fetchDetail(posting) {
      const html = await getText(
        `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${posting.externalId}`,
      );
      const fragment = html.match(/show-more-less-html__markup[^>]*>([\s\S]*?)<\/div>/)?.[1];
      if (!fragment) throw new Error(`No description found for LinkedIn job ${posting.externalId}`);
      return { description: clipDescription(htmlToText(fragment)), postedAt: posting.postedAt };
    },
  };
}