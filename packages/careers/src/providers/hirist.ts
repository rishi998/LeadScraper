import { getText } from '../http';
import type { CareerProvider, RawPosting } from '../types';

/**
 * Hirist search pages do not include job cards in the HTML; the list is filled
 * in by the browser after load. There is no public search JSON without a login.
 */
export function hiristIndiaProvider(): CareerProvider {
  let reported = false;
  return {
    firm: 'Hirist',
    source: 'Hirist (India)',
    async search(keyword) {
      const slug = keyword.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const html = await getText(`https://www.hirist.com/search/${slug}-jobs`);
      const raw = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
      const feed = raw
        ? (
            JSON.parse(raw) as {
              props?: { pageProps?: { initialState?: { job?: { jobfeed?: unknown[] } } } };
            }
          ).props?.pageProps?.initialState?.job?.jobfeed
        : undefined;
      if (Array.isArray(feed) && feed.length > 0) {
        return feed.flatMap((item) => {
          const job = item as { id?: number; title?: string; companyName?: string; location?: string };
          if (!job.id || !job.title || !job.companyName) return [];
          const place = job.location?.trim() || 'India';
          return [
            {
              firm: job.companyName,
              source: 'Hirist (India)',
              externalId: String(job.id),
              title: job.title,
              location: /india/i.test(place) ? place : `${place}, India`,
              url: `https://www.hirist.com/j/${job.id}`,
            },
          ];
        });
      }
      if (!reported) {
        reported = true;
        throw new Error(
          'Hirist only renders listings in the browser, so they could not be read from the search page',
        );
      }
      return [];
    },
    async fetchDetail(posting) {
      return { description: '', postedAt: posting.postedAt };
    },
  };
}