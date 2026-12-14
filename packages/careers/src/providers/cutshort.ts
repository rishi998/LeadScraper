import { clipDescription, getText, htmlToText } from '../http';
import type { CareerProvider, RawPosting } from '../types';

interface CutshortJob {
  _id?: string;
  publicUrl?: string;
  headline?: string;
  locations?: string[];
  locationsText?: string;
  sanitizedComment?: string;
  companyDetails?: { name?: string };
}

/** "Node.js" -> nodejs-jobs. Other keywords become kebab-case slugs. */
export function cutshortSlug(keyword: string): string {
  const compact = keyword.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (compact === 'nodejs' || compact === 'node') return 'nodejs-jobs';
  if (compact === 'nestjs') return 'nestjs-jobs';
  const slug = keyword
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug.endsWith('-jobs') ? slug : `${slug}-jobs`;
}

export function parseCutshortJobs(jobs: CutshortJob[]): RawPosting[] {
  const postings: RawPosting[] = [];
  for (const job of jobs) {
    const company = job.companyDetails?.name?.trim();
    if (!job._id || !job.headline || !job.publicUrl || !company) continue;
    const place = job.locationsText?.trim() || job.locations?.filter(Boolean).join(', ') || 'India';
    postings.push({
      firm: company,
      source: 'Cutshort (India)',
      externalId: job._id,
      title: job.headline.replace(/\s+/g, ' ').trim(),
      location: /india/i.test(place) ? place : `${place}, India`,
      url: job.publicUrl,
      description: job.sanitizedComment
        ? clipDescription(htmlToText(job.sanitizedComment))
        : undefined,
    });
  }
  return postings;
}

function jobsFromHtml(html: string): CutshortJob[] {
  const raw = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!raw) return [];
  const data = JSON.parse(raw) as {
    props?: { pageProps?: { dehydratedState?: { queries?: Array<{ state?: { data?: { data?: { pageData?: { jobs?: CutshortJob[] } } } } }> } } };
  };
  for (const query of data.props?.pageProps?.dehydratedState?.queries ?? []) {
    const jobs = query.state?.data?.data?.pageData?.jobs;
    if (jobs?.length) return jobs;
  }
  return [];
}

/** Cutshort skill pages. The search API itself requires a key; these pages do not. */
export function cutshortIndiaProvider(): CareerProvider {
  return {
    firm: 'Cutshort',
    source: 'Cutshort (India)',
    async search(keyword, maxResults) {
      const slug = cutshortSlug(keyword);
      const postings: RawPosting[] = [];
      const seen = new Set<string>();
      for (let page = 1; page <= 4 && postings.length < maxResults; page += 1) {
        const url = `https://cutshort.io/jobs/${slug}${page > 1 ? `?page=${page}` : ''}`;
        const html = await getText(url);
        const pageJobs = parseCutshortJobs(jobsFromHtml(html));
        if (!pageJobs.length) break;
        let added = 0;
        for (const job of pageJobs) {
          if (seen.has(job.externalId)) continue;
          seen.add(job.externalId);
          postings.push(job);
          added += 1;
          if (postings.length >= maxResults) break;
        }
        if (added === 0 || pageJobs.length < 20) break;
      }
      return postings;
    },
    async fetchDetail(posting) {
      return { description: posting.description ?? '', postedAt: posting.postedAt };
    },
  };
}