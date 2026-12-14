import { describe, expect, it } from 'vitest';
import { cutshortSlug, parseCutshortJobs } from './cutshort.js';
import { parseNaukriHtml } from './naukri.js';
import { parseWellfoundState, wellfoundRole } from './wellfound.js';

describe('job board parsers', () => {
  it('maps keywords onto Cutshort slugs', () => {
    expect(cutshortSlug('Node.js')).toBe('nodejs-jobs');
    expect(cutshortSlug('Backend Developer')).toBe('backend-developer-jobs');
  });

  it('reads a Cutshort job', () => {
    const [job] = parseCutshortJobs([
      {
        _id: 'abc',
        headline: 'Backend Engineer',
        publicUrl: 'https://cutshort.io/job/abc',
        locations: ['Pune'],
        companyDetails: { name: 'Razorpay' },
        sanitizedComment: '<p>TypeScript and Node.js</p>',
      },
    ]);
    expect(job).toMatchObject({
      firm: 'Razorpay',
      source: 'Cutshort (India)',
      title: 'Backend Engineer',
      location: 'Pune, India',
      url: 'https://cutshort.io/job/abc',
    });
    expect(job?.description).toContain('TypeScript');
  });

  it('keeps Wellfound jobs located in India and drops other countries', () => {
    expect(wellfoundRole('API Developer')).toBe('backend-engineer');
    const jobs = parseWellfoundState({
      'StartupResult:1': {
        __typename: 'StartupResult',
        name: 'Razorpay',
        highlightedJobListings: [{ __ref: 'JobListingSearchResult:9' }, { __ref: 'JobListingSearchResult:8' }],
      },
      'JobListingSearchResult:9': {
        __typename: 'JobListingSearchResult',
        id: '9',
        title: 'Backend Engineer',
        slug: 'backend-engineer',
        locationNames: ['Bengaluru'],
      },
      'JobListingSearchResult:8': {
        __typename: 'JobListingSearchResult',
        id: '8',
        title: 'US Engineer',
        slug: 'us-engineer',
        locationNames: ['United States'],
      },
    });
    expect(jobs.map((job) => job.externalId)).toEqual(['9']);
    expect(jobs[0]).toMatchObject({ firm: 'Razorpay', location: 'Bengaluru, India' });
  });

  it('reads a Naukri job card when the HTML includes one', () => {
    const html = `<div class="cust-job-tuple">
      <a class="title" href="https://www.naukri.com/job-listings-backend-1234567">Backend Engineer</a>
      <span class="comp-name">Infosys</span>
      <span class="locWdth">Bengaluru</span>
    </div>`;
    expect(parseNaukriHtml(html)[0]).toMatchObject({
      firm: 'Infosys',
      externalId: '1234567',
      title: 'Backend Engineer',
      url: 'https://www.naukri.com/job-listings-backend-1234567',
    });
  });
});