import { clipDescription, getJson, htmlToText } from '../http';
import type { CareerProvider, RawPosting } from '../types';

interface AmazonSearchResponse {
  hits?: number;
  jobs?: Array<{
    id?: string;
    id_icims?: string;
    title?: string;
    city?: string;
    state?: string;
    country_code?: string;
    location?: string;
    posted_date?: string;
    description?: string;
    job_path?: string;
  }>;
}

const PAGE_SIZE = 10;

/** Amazon Jobs public search API (India filter via normalized_country_code). */
export function amazonIndiaProvider(site: { firm?: string; source?: string } = {}): CareerProvider {
  const firm = site.firm ?? 'Amazon';
  const source = site.source ?? 'Amazon India';
  return {
    firm,
    source,
    async search(keyword, maxResults) {
      const postings: RawPosting[] = [];
      for (let offset = 0; offset < maxResults; offset += PAGE_SIZE) {
        const params = new URLSearchParams({
          base_query: keyword,
          result_limit: String(PAGE_SIZE),
          offset: String(offset),
        });
        params.append('normalized_country_code[]', 'IND');
        const res = await getJson<AmazonSearchResponse>(
          `https://www.amazon.jobs/en/search.json?${params}`,
        );
        const page = res.jobs ?? [];
        for (const job of page) {
          const id = job.id ?? job.id_icims;
          if (!id || !job.title) continue;
          const cc = job.country_code ?? 'IND';
          const place = [job.city, job.state, cc === 'IND' ? 'India' : cc].filter(Boolean).join(', ');
          const path = job.job_path ?? `/en/jobs/${id}`;
          postings.push({
            firm,
            source,
            externalId: String(id),
            title: job.title,
            location: place || 'India',
            url: `https://www.amazon.jobs${path.startsWith('/') ? path : `/${path}`}`,
            postedAt: job.posted_date?.slice(0, 10),
            description: job.description ? clipDescription(htmlToText(job.description)) : undefined,
          });
        }
        if (page.length < PAGE_SIZE) break;
      }
      return postings.slice(0, maxResults);
    },
    async fetchDetail(posting) {
      if (posting.description) return { description: posting.description, postedAt: posting.postedAt };
      throw new Error(`No description on Amazon posting ${posting.externalId}`);
    },
  };
}