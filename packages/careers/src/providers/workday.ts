import { clipDescription, getJson, htmlToText } from '../http';
import type { CareerProvider, Firm, RawPosting } from '../types';

const PAGE_SIZE = 20; // Workday rejects larger pages

interface WorkdayFacet {
  facetParameter?: string;
  descriptor?: string;
  id?: string;
  values?: WorkdayFacet[];
}

interface WorkdaySearchResponse {
  total: number;
  jobPostings?: Array<{
    title?: string;
    externalPath?: string;
    locationsText?: string;
    bulletFields?: string[];
  }>;
  facets?: WorkdayFacet[];
}

interface WorkdayDetailResponse {
  jobPostingInfo?: { jobDescription?: string; startDate?: string; location?: string };
}

function findFacet(facets: WorkdayFacet[], parameter: string): WorkdayFacet | undefined {
  for (const facet of facets) {
    if (facet.facetParameter === parameter) return facet;
    const nested = facet.values ? findFacet(facet.values, parameter) : undefined;
    if (nested) return nested;
  }
  return undefined;
}

/** Workday career sites (PwC). */
export function workdayProvider(site: {
  firm: Firm;
  source: string;
  /** e.g. "https://pwc.wd3.myworkdayjobs.com" */
  host: string;
  tenant: string;
  board: string;
  /** Offices to keep; matched against the "locations" facet names. */
  locationPattern: RegExp;
  /** Appended to the office name so the location reads as a place. */
  country: string;
}): CareerProvider {
  const api = `${site.host}/wday/cxs/${site.tenant}/${site.board}`;
  let locationIds: Promise<string[]> | undefined;

  const resolveLocationIds = () =>
    (locationIds ??= getJson<WorkdaySearchResponse>(`${api}/jobs`, {
      appliedFacets: {},
      limit: 1,
      offset: 0,
      searchText: '',
    }).then((res) => {
      const ids = (findFacet(res.facets ?? [], 'locations')?.values ?? [])
        .filter((v) => v.id && site.locationPattern.test(v.descriptor ?? ''))
        .map((v) => v.id!);
      if (!ids.length) throw new Error(`${site.source}: no offices matched the location filter`);
      return ids;
    }));

  return {
    firm: site.firm,
    source: site.source,
    async search(keyword, maxResults) {
      const locations = await resolveLocationIds();
      const postings: RawPosting[] = [];
      for (let offset = 0; offset < maxResults; offset += PAGE_SIZE) {
        const res = await getJson<WorkdaySearchResponse>(`${api}/jobs`, {
          appliedFacets: { locations },
          limit: PAGE_SIZE,
          offset,
          searchText: keyword,
        });
        const page = res.jobPostings ?? [];
        for (const p of page) {
          if (!p.title || !p.externalPath) continue;
          const office = p.locationsText ?? '';
          postings.push({
            firm: site.firm,
            source: site.source,
            externalId: p.bulletFields?.[0] ?? p.externalPath,
            title: p.title,
            location: office ? `${office}, ${site.country}` : site.country,
            url: `${site.host}/en-US/${site.board}${p.externalPath}`,
          });
        }
        if (page.length < PAGE_SIZE) break;
      }
      return postings.slice(0, maxResults);
    },
    async fetchDetail(posting) {
      const path = new URL(posting.url).pathname.replace(`/en-US/${site.board}`, '');
      const res = await getJson<WorkdayDetailResponse>(`${api}${path}`);
      const info = res.jobPostingInfo;
      if (!info?.jobDescription) throw new Error(`No description found at ${posting.url}`);
      return {
        description: clipDescription(htmlToText(info.jobDescription)),
        postedAt: info.startDate?.slice(0, 10),
      };
    },
  };
}
