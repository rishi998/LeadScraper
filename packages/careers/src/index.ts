import { sleep } from './http';
import { mncProviders } from './employers';
import { DEFAULT_PROFILE } from './profile';
import { scoreJob } from './score';
import type { CandidateProfile, CareerProvider, RawPosting, ScoredJob } from './types';

export * from './types';
export * from './profile';
export * from './score';
export * from './employers';

const INDIA_LOCATION =
  /\bIN\b|india|bengaluru|bangalore|hyderabad|pune|mumbai|chennai|noida|gurugram|gurgaon|kolkata|delhi|ahmedabad|ncr|kochi|jaipur|chandigarh|indore/i;

export interface FindJobsOptions {
  profile?: CandidateProfile;
  providers?: CareerProvider[];
  /** Results requested per keyword per site. */
  maxPerKeyword?: number;
  /** Per site, how many of the best title matches get their full description fetched. */
  detailsPerSite?: number;
  /** Pause between requests to the same site. */
  delayMs?: number;
  onProgress?: (message: string) => void;
  now?: Date;
}

export interface FindJobsResult {
  jobs: ScoredJob[];
  /** One entry per site: how many postings it returned and what went wrong, if anything. */
  sources: Array<{ source: string; found: number; detailed: number; errors: string[] }>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function postingKey(posting: RawPosting): string {
  return `${posting.source}::${posting.externalId}`;
}

async function runProvider(
  provider: CareerProvider,
  options: Required<Pick<FindJobsOptions, 'maxPerKeyword' | 'detailsPerSite' | 'delayMs'>> & {
    profile: CandidateProfile;
    now: Date;
    onProgress?: (message: string) => void;
  },
): Promise<{ jobs: ScoredJob[]; source: FindJobsResult['sources'][number] }> {
  const { profile, now } = options;
  const errors: string[] = [];
  const postings = new Map<string, RawPosting>();

  for (const keyword of profile.searchKeywords) {
    try {
      for (const posting of await provider.search(keyword, options.maxPerKeyword)) {
        if (INDIA_LOCATION.test(posting.location)) {
          postings.set(postingKey(posting), posting);
        }
      }
    } catch (error) {
      errors.push(`search "${keyword}": ${errorMessage(error)}`);
    }
    await sleep(options.delayMs);
  }
  options.onProgress?.(`${provider.source}: ${postings.size} postings found`);

  const ranked = [...postings.values()]
    .map((posting) => ({ posting, titleScore: scoreJob(posting, profile, now).score }))
    .sort((a, b) => b.titleScore - a.titleScore);
  let detailed = 0;
  for (const { posting } of ranked.slice(0, options.detailsPerSite)) {
    if (posting.description) {
      detailed += 1;
      continue;
    }
    try {
      const detail = await provider.fetchDetail(posting);
      posting.description = detail.description;
      posting.postedAt ??= detail.postedAt;
      detailed += 1;
    } catch (error) {
      errors.push(`detail ${posting.externalId}: ${errorMessage(error)}`);
    }
    await sleep(options.delayMs);
  }
  options.onProgress?.(`${provider.source}: ${detailed} descriptions read`);

  return {
    jobs: ranked.map(({ posting }) => scoreJob(posting, profile, now)),
    source: { source: provider.source, found: postings.size, detailed, errors },
  };
}

/** Search all configured MNC India career sites and rank postings against the profile. */
export async function findMncJobs(options: FindJobsOptions = {}): Promise<FindJobsResult> {
  const settings = {
    profile: options.profile ?? DEFAULT_PROFILE,
    maxPerKeyword: options.maxPerKeyword ?? 30,
    detailsPerSite: options.detailsPerSite ?? 45,
    delayMs: options.delayMs ?? 300,
    now: options.now ?? new Date(),
    onProgress: options.onProgress,
  };
  const providers = options.providers ?? mncProviders();
  // Run a few sites at a time to reduce Workday rate limits (HTTP 429).
  const batchSize = 4;
  const results: Awaited<ReturnType<typeof runProvider>>[] = [];
  for (let i = 0; i < providers.length; i += batchSize) {
    const batch = providers.slice(i, i + batchSize);
    results.push(...(await Promise.all(batch.map((p) => runProvider(p, settings)))));
    if (i + batchSize < providers.length) await sleep(1500);
  }
  return {
    jobs: results.flatMap((r) => r.jobs).sort((a, b) => b.score - a.score),
    sources: results.map((r) => r.source),
  };
}

/** @deprecated Use {@link findMncJobs}. */
export const findBig4Jobs = findMncJobs;