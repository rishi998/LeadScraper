import { experienceYears } from './profile';
import type { CandidateProfile, FitLabel, RawPosting, ScoredJob } from './types';

/** Maximum points per dimension; they sum to 100. */
export const SCORE_WEIGHTS = { skills: 45, role: 25, experience: 20, location: 10 } as const;

/** Most that non-core skills can add to the skills dimension. */
const SUPPORTING_SKILLS_CAP = 15;
/** Core-skill points that mean "this posting is really about my stack" (e.g. TypeScript + Node.js). */
const STRONG_CORE = 17;
const SOME_CORE = 12;

/** Title names the candidate's own stack. */
const OWN_STACK_TITLE =
  /\btypescript|\bnode|\bnest\s?\.?js|\bmern\b|\bmean\b|\bexpress\s?\.?js/i;
/** Pure backend titles (stack not named) — preferred over generic full-stack. */
const BACKEND_TITLE = /\bback\s?-?end|\bapi developer|\bserver[- ]side/i;
/** Title is a general software engineering role without naming a stack. */
const ENGINEERING_TITLE =
  /\bfull\s?-?stack|\bsoftware (?:engineer|developer|development)|\bsde\b|\bapplication developer|\bweb developer/i;
const FRONTEND_TITLE = /\breact|\bfront\s?-?end|\bnext\s?\.?js|\bui developer/i;
const ADJACENT_TITLE = /\bdeveloper|\bengineer|\bprogrammer|\bmicroservices?/i;
/** Title names a stack or specialism the resume does not cover. */
const OTHER_SPECIALISM_TITLE =
  /\baudit|\btax|\bsap\b|\bsalesforce|\bsales force|\boracle|\bservicenow|\bworkday|\btest(?:er|ing)?\b|\bqa\b|\bsdet\b|\bdata (?:engineer|scien|analy)|\bdevops|\.net\b|\bdotnet|\bandroid|\bios\b|\bmainframe|\bpega\b|\bguidewire|\baem\b|\bcyber|\bsecurity|\bpower\s?bi|\bdatabricks|\bsnowflake|\betl\b|\bnetwork|\bsupport\b|\brisk\b|\bfinance|\baccount|\bactuar|\bhr\b|\brecruit|\bmarketing|\blegal\b|\bembedded|\bdynamics\b|\bsharepoint|\bazure\b|\baws\b|\bgcp\b|\bcloud (?:engineer|architect|infra)|\binfra|\bsre\b|\bml\b|\bmachine learning|\bai\b|\bgen\s?ai\b|\bangular|\bjava\b|\bspring\s?boot|\bpython|\bgolang|\bruby|\bphp\b|\bscala\b/i;

/** Seniority implied by a title. Order matters: the first match wins. */
const TITLE_LEVELS: Array<{ pattern: RegExp; years: number }> = [
  { pattern: /\b(?:director|partner|principal|vice president|vp|head|architect)\b/i, years: 10 },
  { pattern: /\b(?:assistant|deputy|associate) manager\b|\bsupervising\b/i, years: 5 },
  { pattern: /\bmanager\b/i, years: 8 },
  { pattern: /\bsenior associate\b/i, years: 3 },
  { pattern: /\b(?:associate|assistant) consultant\b/i, years: 1 },
  { pattern: /\b(?:senior|sr\.?|lead)\b|\b(?:engineer|sde|developer)\s?-?\s?(?:iii|3)\b/i, years: 4.5 },
  { pattern: /\b(?:engineer|sde|developer|associate)\s?-?\s?(?:ii|2)\b/i, years: 2 },
  { pattern: /\bconsultant\b/i, years: 2.5 },
  { pattern: /\b(?:intern|trainee|graduate|fresher|analyst|associate|junior|jr\.?)\b|\b(?:engineer|sde|developer)\s?-?\s?(?:i|1)\b/i, years: 0 },
];

/** Technologies worth flagging when a posting wants them and the resume lacks them. */
const GAP_VOCABULARY: Array<{ name: string; pattern: RegExp }> = [
  { name: 'Express', pattern: /\bexpress(?:\s?\.?\s?js)\b/i },
  { name: 'AWS', pattern: /\baws\b|\bamazon web services\b/i },
  { name: 'Azure', pattern: /\bazure\b/i },
  { name: 'GCP', pattern: /\bgcp\b|\bgoogle cloud\b/i },
  { name: 'Docker', pattern: /\bdocker\b/i },
  { name: 'Kubernetes', pattern: /\bkubernetes\b|\bk8s\b/i },
  { name: 'Microservices', pattern: /\bmicro\s?-?services?\b/i },
  { name: 'Kafka', pattern: /\bkafka\b/i },
  { name: 'Redis', pattern: /\bredis\b/i },
  { name: 'CI/CD', pattern: /\bci\s?\/\s?cd\b|\bjenkins\b/i },
  { name: 'Spring Boot', pattern: /\bspring\s?boot\b/i },
  { name: 'Angular', pattern: /\bangular\b/i },
  { name: '.NET', pattern: /\.net\b|\bdotnet\b|\bc#/i },
];

/**
 * Lowest "N years" requirement stated in a description, taking the largest
 * such lower bound when several are given ("3+ years Node, 5+ years overall").
 */
export function parseRequiredYears(text: string): number | null {
  let required: number | null = null;
  const pattern = /(\d{1,2})(?:\.\d)?\s*\+?\s*(?:(?:-|–|—|to)\s*\d{1,2}\s*\+?\s*)?(?:years?|yrs?)\b/gi;
  for (const match of text.matchAll(pattern)) {
    const years = Number(match[1]);
    if (years > 20) continue;
    // Ignore durations that are not about experience ("founded 30 years ago", "3 year degree").
    const context = text.slice(Math.max(0, match.index - 60), match.index + match[0].length + 60);
    if (!/experience|exp\b|hands-on|working|industry|relevant/i.test(context)) continue;
    if (required === null || years > required) required = years;
  }
  return required;
}

export function titleLevelYears(title: string): number | null {
  for (const level of TITLE_LEVELS) if (level.pattern.test(title)) return level.years;
  return null;
}

function fitLabel(score: number): FitLabel {
  if (score >= 75) return 'EXCELLENT';
  if (score >= 60) return 'GOOD';
  if (score >= 45) return 'STRETCH';
  return 'LOW';
}

export function scoreJob(
  posting: RawPosting,
  profile: CandidateProfile,
  now: Date = new Date(),
): ScoredJob {
  const { description, ...job } = posting;
  const text = `${posting.title.replace(/_/g, ' ')}\n${description ?? ''}`;
  const reasons: string[] = [];

  // Skills: core stack counts in full, supporting skills share a capped pool.
  const matched = profile.skills.filter((s) => s.pattern.test(text));
  const sum = (core: boolean) =>
    matched.filter((s) => Boolean(s.core) === core).reduce((total, s) => total + s.points, 0);
  const corePoints = sum(true);
  const skills = Math.min(
    SCORE_WEIGHTS.skills,
    corePoints + Math.min(SUPPORTING_SKILLS_CAP, sum(false)),
  );
  const matchedSkills = matched.map((s) => s.name);
  const gapSkills = GAP_VOCABULARY.filter(
    (g) => !profile.skills.some((s) => s.name === g.name) && g.pattern.test(text),
  ).map((g) => g.name);
  if (matchedSkills.length) reasons.push(`Matches ${matchedSkills.slice(0, 6).join(', ')}`);

  // Role: what the title says the job is.
  // Workday titles use underscores as separators ("IN_Senior Associate_Node JS"), which defeat \b.
  const title = posting.title.replace(/_/g, ' ');
  let role: number;
  if (OWN_STACK_TITLE.test(title)) {
    role = SCORE_WEIGHTS.role;
    reasons.push('Title names your stack');
  } else if (OTHER_SPECIALISM_TITLE.test(title)) {
    role = corePoints >= STRONG_CORE ? 12 : 3;
    reasons.push('Title points to a different stack or specialism');
  } else if (BACKEND_TITLE.test(title)) {
    role = corePoints >= SOME_CORE || !description ? 23 : 18;
    reasons.push('Backend engineering role');
  } else if (ENGINEERING_TITLE.test(title)) {
    role = corePoints >= SOME_CORE || !description ? 18 : 12;
    reasons.push('Software / full-stack engineering role');
  } else if (FRONTEND_TITLE.test(title)) {
    role = 8;
    reasons.push('Frontend-leaning title — lower priority for backend focus');
  } else if (ADJACENT_TITLE.test(title)) {
    role = 12;
  } else {
    // Grade-only titles ("Senior Associate"): let the description decide.
    role = corePoints >= STRONG_CORE ? 14 : corePoints >= SOME_CORE ? 8 : 3;
  }

  // Experience: years the posting asks for vs. years on the resume.
  const candidateYears = experienceYears(profile, now);
  const statedYears = description ? parseRequiredYears(description) : null;
  const titleYears = titleLevelYears(title);
  // A stated number wins, but a senior grade in the title keeps it honest.
  const requiredYears =
    statedYears === null
      ? titleYears
      : titleYears === null
        ? statedYears
        : Math.max(statedYears, titleYears - 2);
  let experience: number;
  let cap = 100;
  if (requiredYears === null) {
    experience = SCORE_WEIGHTS.experience / 2;
  } else {
    const gap = requiredYears - candidateYears;
    if (gap <= 0.5) {
      experience = SCORE_WEIGHTS.experience;
    } else if (gap <= 1.5) {
      experience = 13;
      cap = 79;
    } else if (gap <= 2.5) {
      experience = 5;
      cap = 59;
    } else {
      experience = 0;
      cap = 40;
    }
    const basis =
      statedYears !== null && statedYears >= requiredYears
        ? `asks for ${requiredYears}+ years`
        : `grade suggests ~${requiredYears}+ years`;
    reasons.push(
      gap <= 0.5
        ? `Experience fits (${basis}, you have ${candidateYears})`
        : `Experience gap: ${basis}, you have ${candidateYears}`,
    );
  }

  // Location
  let location: number;
  if (profile.homeLocation.test(posting.location)) {
    location = SCORE_WEIGHTS.location;
    reasons.push('In your home region');
  } else if (/\bremote\b|multiple locations/i.test(posting.location)) {
    location = 8;
  } else {
    location = 6;
  }

  const breakdown = { skills, role, experience, location };
  const score = Math.min(cap, skills + role + experience + location);

  return {
    ...job,
    score,
    fit: fitLabel(score),
    breakdown,
    matchedSkills,
    gapSkills,
    requiredYears,
    reasons,
    hasDescription: Boolean(description),
  };
}
