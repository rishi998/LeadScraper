import type { CandidateProfile } from './types';

/**
 * Candidate profile for Rishi Mehto (SDE-1).
 * Target: TypeScript backend roles at top MNCs (Big 4, Amazon, Accenture, etc.).
 * Edit skills and searchKeywords when the resume or focus changes.
 */
export const DEFAULT_PROFILE: CandidateProfile = {
  name: 'Rishi Mehto',
  headline: 'Backend Engineer — TypeScript, Node.js, NestJS',
  // Newgen Software, Feb 2025 -> Bird Worldwide Flight Services, Nov 2025 - present
  careerStart: '2025-02',
  skills: [
    // Core stack (~30 points): TypeScript-first backend.
    { name: 'TypeScript', points: 12, core: true, pattern: /\btypescript\b/i },
    { name: 'Node.js', points: 10, core: true, pattern: /\bnode(?:\s?\.?\s?js)?\b/i },
    { name: 'NestJS', points: 5, core: true, pattern: /\bnest(?:\s?\.?\s?js)\b/i },
    { name: 'MongoDB', points: 3, core: true, pattern: /\bmongo(?:\s?db)?\b|\bmongoose\b/i },
    // Supporting skills: together they add at most 15 points.
    { name: 'REST APIs', points: 3, pattern: /\brestful\b|\brest\s?(?:apis?|services?)\b|\bAPIs?\b|\bweb services\b/i },
    { name: 'JavaScript', points: 2, pattern: /\bjavascript\b|\bES6\b/i },
    { name: 'SQL', points: 2, pattern: /\bsql\b|\bRDBMS\b/i },
    { name: 'PostgreSQL', points: 2, pattern: /\bpostgres(?:ql)?\b/i },
    { name: 'GraphQL', points: 2, pattern: /\bgraphql\b/i },
    { name: 'System Design', points: 2, pattern: /\bsystem design\b|\bdistributed systems?\b|\bscalable (?:systems?|applications?|back\s?-?end|services|apis?|architectures?)\b/i },
    { name: 'React', points: 1, pattern: /\breact(?:\s?\.?\s?js)?\b/i },
    { name: 'Next.js', points: 1, pattern: /\bnext(?:\s?\.?\s?js)\b/i },
    { name: 'gRPC', points: 1, pattern: /\bgrpc\b/i },
    { name: 'WebSockets', points: 1, pattern: /\bweb\s?sockets?\b|\bsocket\.io\b/i },
    { name: 'Python', points: 1, pattern: /\bpython\b/i },
    { name: 'Java', points: 1, pattern: /\bjava\b/i },
    { name: 'C++', points: 1, pattern: /\bc\+\+/i },
    { name: 'Git', points: 1, pattern: /\bgit(?:hub|lab)?\b/i },
    { name: 'DSA', points: 1, pattern: /\bdata structures?\b|\balgorithms?\b/i },
  ],
  // Backend-heavy keywords only — avoids pulling UI / marketing / audit noise.
  searchKeywords: [
    'TypeScript',
    'Node.js',
    'NestJS',
    'Backend Developer',
    'Backend Engineer',
    'Software Engineer',
    'API Developer',
  ],
  homeLocation: /\b(?:delhi|gurugram|gurgaon|noida|ncr|faridabad|ghaziabad)\b/i,
};

/** Years of full-time experience as of `now`, rounded to one decimal. */
export function experienceYears(profile: CandidateProfile, now: Date = new Date()): number {
  const [y, m] = profile.careerStart.split('-').map(Number);
  if (!y || !m) return 0;
  const months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  return Math.max(0, Math.round((months / 12) * 10) / 10);
}
