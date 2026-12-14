import { describe, expect, it } from 'vitest';
import { companyCore, matchTopCompany, topCompanyCount } from './companies.js';
import { parseLinkedInSearchHtml } from './providers/linkedin.js';

describe('top companies', () => {
  it('loads the Nifty 500 plus extra India employers', () => {
    expect(topCompanyCount()).toBeGreaterThanOrEqual(500);
  });

  it('matches a listed name with or without Ltd', () => {
    expect(companyCore('Tata Consultancy Services Ltd.')).toBe('tata consultancy services');
    expect(matchTopCompany('Tata Consultancy Services')).toBeTruthy();
    expect(matchTopCompany('Newton School')).toBeNull();
  });

  it('includes large India employers that are not on the NSE', () => {
    expect(matchTopCompany('Amazon')).toBe('Amazon');
    expect(matchTopCompany('Google')).toBe('Google');
  });
});

describe('parseLinkedInSearchHtml', () => {
  it('reads title, company, location and job id', () => {
    const html = `<li>
      <div data-entity-urn="urn:li:jobPosting:123">
        <h3 class="base-search-card__title"> Backend Engineer </h3>
        <h4 class="base-search-card__subtitle">
          <a href="https://in.linkedin.com/company/infosys"> Infosys </a>
        </h4>
        <span class="job-search-card__location"> Bengaluru, Karnataka, India </span>
        <time datetime="2026-11-02"></time>
      </div></li>`;
    expect(parseLinkedInSearchHtml(html)).toEqual([
      {
        externalId: '123',
        title: 'Backend Engineer',
        company: 'Infosys',
        location: 'Bengaluru, Karnataka, India',
        url: 'https://www.linkedin.com/jobs/view/123',
        postedAt: '2026-11-02',
      },
    ]);
  });
});