import { getText } from '../http';
import type { CareerProvider, RawPosting } from '../types';

const INDIA =
  /india|bengaluru|bangalore|delhi|noida|gurgaon|gurugram|mumbai|hyderabad|pune|chennai|ahmedabad|kolkata|ncr/i;

interface WfJob {
  __typename?: string;
  id?: string;
  title?: string;
  slug?: string;
  locationNames?: string[];
  remote?: boolean;
  acceptedRemoteLocationNames?: string[] | null;
}

interface WfStartup {
  __typename?: string;
  id?: string;
  name?: string;
  slug?: string;
  highlightedJobListings?: Array<{ __ref?: string }>;
}

/** Keyword -> Wellfound role landing page. */
export function wellfoundRole(keyword: string): string {
  if (/back\s?-?end|\bapi\b/i.test(keyword)) return 'backend-engineer';
  if (/full\s?-?stack/i.test(keyword)) return 'full-stack-engineer';
  return 'software-engineer';
}

export function parseWellfoundState(state: Record<string, WfJob | WfStartup>): RawPosting[] {
  const postings: RawPosting[] = [];
  for (const node of Object.values(state)) {
    if (node?.__typename !== 'StartupResult') continue;
    const startup = node as WfStartup;
    if (!startup.name) continue;
    for (const ref of startup.highlightedJobListings ?? []) {
      const id = ref.__ref?.split(':')[1];
      const job = id ? (state[`JobListingSearchResult:${id}`] as WfJob | undefined) : undefined;
      if (!job?.id || !job.title) continue;
      const places = [...(job.locationNames ?? []), ...(job.acceptedRemoteLocationNames ?? [])];
      if (!places.some((place) => INDIA.test(place))) continue;
      const location = (job.locationNames ?? []).filter((place) => INDIA.test(place)).join(', ') || 'India';
      postings.push({
        firm: startup.name,
        source: 'Wellfound (India)',
        externalId: job.id,
        title: job.title,
        location: /india/i.test(location) ? location : `${location}, India`,
        url: `https://wellfound.com/jobs/${job.id}${job.slug ? `-${job.slug}` : ''}`,
      });
    }
  }
  return postings;
}

function stateFromHtml(html: string): Record<string, WfJob | WfStartup> {
  const raw = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!raw) return {};
  const data = JSON.parse(raw) as {
    props?: { pageProps?: { apolloState?: { data?: Record<string, WfJob | WfStartup> } } };
  };
  return data.props?.pageProps?.apolloState?.data ?? {};
}

const cache = new Map<string, RawPosting[]>();

/** Wellfound (AngelList) India role pages. */
export function wellfoundIndiaProvider(): CareerProvider {
  return {
    firm: 'Wellfound',
    source: 'Wellfound (India)',
    async search(keyword, maxResults) {
      const role = wellfoundRole(keyword);
      if (!cache.has(role)) {
        const found: RawPosting[] = [];
        const seen = new Set<string>();
        for (let page = 1; page <= 3 && found.length < maxResults; page += 1) {
          const html = await getText(
            `https://wellfound.com/role/l/${role}/india${page > 1 ? `?page=${page}` : ''}`,
          );
          let added = 0;
          for (const job of parseWellfoundState(stateFromHtml(html))) {
            if (seen.has(job.externalId)) continue;
            seen.add(job.externalId);
            found.push(job);
            added += 1;
          }
          if (added === 0) break;
        }
        cache.set(role, found);
      }
      return (cache.get(role) ?? []).slice(0, maxResults);
    },
    async fetchDetail(posting) {
      return { description: '', postedAt: posting.postedAt };
    },
  };
}