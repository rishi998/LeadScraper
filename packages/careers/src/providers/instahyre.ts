import { getJson } from '../http';
import type { CareerProvider, RawPosting } from '../types';

interface InstahyreResponse {
  objects?: Array<{
    id?: number;
    title?: string;
    locations?: string;
    public_url?: string;
    employer?: { company_name?: string };
  }>;
}

/** Instahyre public search. Listings are India-based. */
export function instahyreIndiaProvider(): CareerProvider {
  return {
    firm: 'Instahyre',
    source: 'Instahyre (India)',
    async search(keyword, maxResults) {
      const res = await getJson<InstahyreResponse>(
        `https://www.instahyre.com/api/v1/job_search/?query=${encodeURIComponent(keyword)}`,
      );
      const postings: RawPosting[] = [];
      for (const job of res.objects ?? []) {
        const company = job.employer?.company_name;
        if (!job.id || !job.title || !company || !job.public_url) continue;
        const place = job.locations?.trim() || 'India';
        postings.push({
          firm: company,
          source: 'Instahyre (India)',
          externalId: String(job.id),
          title: job.title,
          location: /india/i.test(place) ? place : `${place}, India`,
          url: job.public_url,
        });
        if (postings.length >= maxResults) break;
      }
      return postings;
    },
    async fetchDetail(posting) {
      // The search API has no description body. Title-only scoring still applies.
      return { description: '', postedAt: posting.postedAt };
    },
  };
}