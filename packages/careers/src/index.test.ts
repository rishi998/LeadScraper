import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE, experienceYears } from '../src/profile.js';
import { parseAvatureResults } from '../src/providers/avature.js';
import { parseSiteDate, parseSuccessFactorsResults } from '../src/providers/successfactors.js';
import { parseRequiredYears, scoreJob, titleLevelYears } from '../src/score.js';
import type { RawPosting } from '../src/types.js';

const NOW = new Date('2026-11-30T00:00:00Z');

function posting(overrides: Partial<RawPosting>): RawPosting {
  return {
    firm: 'Deloitte',
    source: 'Deloitte India',
    externalId: '1',
    title: 'Software Engineer',
    location: 'Pune, IN',
    url: 'https://example.com/job/1',
    ...overrides,
  };
}

const score = (overrides: Partial<RawPosting>) => scoreJob(posting(overrides), DEFAULT_PROFILE, NOW);

describe('experienceYears', () => {
  it('counts from the first full-time month', () => {
    expect(experienceYears(DEFAULT_PROFILE, NOW)).toBe(1.8);
  });
});

describe('parseRequiredYears', () => {
  it('reads ranges and plus notation', () => {
    expect(parseRequiredYears('2-4 years of experience in Node.js')).toBe(2);
    expect(parseRequiredYears('Minimum 3+ yrs relevant experience')).toBe(3);
  });

  it('takes the highest lower bound when several are stated', () => {
    expect(parseRequiredYears('3 years experience with Node, 5+ years experience overall')).toBe(5);
  });

  it('ignores durations unrelated to experience', () => {
    expect(parseRequiredYears('Our firm was founded 150 years ago. A 4 year degree is required.')).toBeNull();
  });
});

describe('titleLevelYears', () => {
  it('orders overlapping grades correctly', () => {
    expect(titleLevelYears('Senior Associate')).toBe(3);
    expect(titleLevelYears('Associate Consultant')).toBe(1);
    expect(titleLevelYears('Assistant Manager')).toBe(5);
    expect(titleLevelYears('Manager')).toBe(8);
    expect(titleLevelYears('Analyst')).toBe(0);
  });
});

describe('scoreJob', () => {
  const nodeDescription =
    'We need 1-3 years of experience building REST APIs with TypeScript, Node.js, NestJS and MongoDB. PostgreSQL is a plus.';

  it('rates a TypeScript backend role in Delhi NCR at the right level as excellent', () => {
    const job = score({
      title: 'Analyst | Backend Developer - TypeScript | Gurugram',
      location: 'Gurugram, IN',
      description: nodeDescription,
    });
    expect(job.fit).toBe('EXCELLENT');
    expect(job.score).toBeGreaterThanOrEqual(90);
    expect(job.matchedSkills).toEqual(
      expect.arrayContaining(['TypeScript', 'Node.js', 'NestJS', 'MongoDB']),
    );
    expect(job.requiredYears).toBe(1);
  });

  it('caps roles that need far more experience', () => {
    const job = score({
      title: 'Manager | Node.js Backend',
      description: nodeDescription.replace('1-3 years', '8+ years'),
    });
    expect(job.score).toBeLessThanOrEqual(40);
    expect(job.fit).toBe('LOW');
  });

  it('ranks the candidate stack above a different stack with the same shape', () => {
    const node = score({ title: 'Consultant | Full Stack - Node.js + React', description: nodeDescription });
    const java = score({
      title: 'Consultant | Full Stack - Java + Angular',
      description: '1-3 years of experience with Java, Spring Boot, Angular, SQL and REST APIs.',
    });
    expect(node.score).toBeGreaterThan(java.score + 25);
    expect(java.gapSkills).toEqual(expect.arrayContaining(['Spring Boot', 'Angular']));
  });

  it('scores unrelated specialisms low', () => {
    expect(score({ title: 'Senior Associate - Statutory Audit' }).fit).toBe('LOW');
  });

  it('does not leak the description into the result', () => {
    const job = score({ description: nodeDescription });
    expect(job.hasDescription).toBe(true);
    expect(job).not.toHaveProperty('description');
  });
});

describe('career site parsers', () => {
  it('parses SuccessFactors result rows', () => {
    const html = `<table><tr class="data-row">
      <td class="colTitle"><span class="jobTitle hidden-phone">
        <a href="/job/Pune-Consultant-NodeJS-Backend-&amp;-Integration/61094144/" class="jobTitle-link">Consultant | NodeJS Backend &amp; Integration</a>
      </span></td>
      <td class="colLocation"><span class="jobLocation">
            Pune, IN
      </span></td>
      <td class="colDate"><span class="jobDate">Nov 27, 2026
      </span></td></tr></table>`;
    expect(
      parseSuccessFactorsResults(html, {
        firm: 'Deloitte',
        source: 'Deloitte India',
        origin: 'https://southasiacareers.deloitte.com',
      }),
    ).toEqual([
      {
        firm: 'Deloitte',
        source: 'Deloitte India',
        externalId: '61094144',
        title: 'Consultant | NodeJS Backend & Integration',
        location: 'Pune, IN',
        url: 'https://southasiacareers.deloitte.com/job/Pune-Consultant-NodeJS-Backend-&-Integration/61094144/',
        postedAt: '2026-11-27',
      },
    ]);
  });

  it('parses both date formats used by SuccessFactors', () => {
    expect(parseSiteDate('Nov 7, 2026')).toBe('2026-11-07');
    expect(parseSiteDate('Fri Nov 20 00:00:00 UTC 2026')).toBe('2026-11-20');
    expect(parseSiteDate('yesterday')).toBeUndefined();
  });

  it('parses Avature result cards', () => {
    const html = `<article class="article--result " data-total="51">
      <h3><a href="https://usijobs.deloitte.com/en_US/careersUSI/JobDetail/USI-Node-JS/350332" class="link">
        Microservices JAVA with Node JS-Software Engineer II
      </a></h3>
      <div class="article__header__text__subtitle">
        <span>Deloitte US – India Offices</span> | <span>Multiple Locations</span>
      </div></article>`;
    expect(parseAvatureResults(html, { firm: 'Deloitte', source: 'Deloitte USI' })).toEqual([
      {
        firm: 'Deloitte',
        source: 'Deloitte USI',
        externalId: '350332',
        title: 'Microservices JAVA with Node JS-Software Engineer II',
        location: 'Multiple Locations',
        url: 'https://usijobs.deloitte.com/en_US/careersUSI/JobDetail/USI-Node-JS/350332',
      },
    ]);
  });
});
