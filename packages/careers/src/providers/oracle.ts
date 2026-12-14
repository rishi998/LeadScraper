import { clipDescription, getJson, htmlToText } from '../http';
import type { CareerProvider, Firm, RawPosting } from '../types';

const PAGE_SIZE = 25;

interface OracleSearchResponse {
  items?: Array<{
    requisitionList?: Array<{
      Id?: string;
      Title?: string;
      PostedDate?: string;
      PrimaryLocation?: string;
      PrimaryLocationCountry?: string;
      secondaryLocations?: Array<{ Name?: string }>;
    }>;
  }>;
}

interface OracleDetailResponse {
  items?: Array<{
    ExternalDescriptionStr?: string;
    ExternalQualificationsStr?: string;
    ExternalResponsibilitiesStr?: string;
  }>;
}

/** Oracle Recruiting Cloud career sites (KPMG Global Services, KPMG Delivery Network). */
export function oracleProvider(site: {
  firm: Firm;
  source: string;
  /** e.g. "https://ejgk.fa.em2.oraclecloud.com" */
  host: string;
  siteNumber: string;
  /** ISO country code to keep, e.g. "IN". */
  countryCode: string;
}): CareerProvider {
  const api = `${site.host}/hcmRestApi/resources/latest`;
  return {
    firm: site.firm,
    source: site.source,
    async search(keyword, maxResults) {
      const postings: RawPosting[] = [];
      for (let offset = 0; offset < maxResults; offset += PAGE_SIZE) {
        const finder = [
          `siteNumber=${site.siteNumber}`,
          `limit=${PAGE_SIZE}`,
          `offset=${offset}`,
          `keyword=${encodeURIComponent(`"${keyword}"`)}`,
          'sortBy=RELEVANCY',
        ].join(',');
        const res = await getJson<OracleSearchResponse>(
          `${api}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;${finder}`,
        );
        const page = res.items?.[0]?.requisitionList ?? [];
        for (const r of page) {
          if (!r.Id || !r.Title || r.PrimaryLocationCountry !== site.countryCode) continue;
          const locations = [r.PrimaryLocation, ...(r.secondaryLocations ?? []).map((l) => l.Name)]
            .filter((l): l is string => Boolean(l));
          postings.push({
            firm: site.firm,
            source: site.source,
            externalId: r.Id,
            title: r.Title,
            location: [...new Set(locations)].join(' | '),
            url: `${site.host}/hcmUI/CandidateExperience/en/sites/${site.siteNumber}/job/${r.Id}`,
            postedAt: r.PostedDate?.slice(0, 10),
          });
        }
        if (page.length < PAGE_SIZE) break;
      }
      return postings.slice(0, maxResults);
    },
    async fetchDetail(posting) {
      const finder = `ById;Id=${encodeURIComponent(`"${posting.externalId}"`)},siteNumber=${site.siteNumber}`;
      const res = await getJson<OracleDetailResponse>(
        `${api}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=${finder}`,
      );
      const item = res.items?.[0];
      const html = [
        item?.ExternalDescriptionStr,
        item?.ExternalResponsibilitiesStr,
        item?.ExternalQualificationsStr,
      ]
        .filter(Boolean)
        .join(' ');
      if (!html) throw new Error(`No description found at ${posting.url}`);
      return { description: clipDescription(htmlToText(html)) };
    },
  };
}
