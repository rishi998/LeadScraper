import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_PROFILE,
  experienceYears,
  findMncJobs,
  type FindJobsResult,
} from '@leadintel/careers';
import {
  CAREER_JOB_STATUSES,
  CareerJobModel,
  idString,
  type CareerJobStatus,
} from '@leadintel/database';
import { Types } from 'mongoose';

interface RefreshState {
  running: boolean;
  startedAt: Date | null;
  finishedAt: Date | null;
  message: string | null;
  error: string | null;
  sources: FindJobsResult['sources'];
}

const FITS = ['EXCELLENT', 'GOOD', 'STRETCH', 'LOW'];

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class CareerJobsService {
  private state: RefreshState = {
    running: false,
    startedAt: null,
    finishedAt: null,
    message: null,
    error: null,
    sources: [],
  };

  status() {
    return this.state;
  }

  profile() {
    return {
      name: DEFAULT_PROFILE.name,
      headline: DEFAULT_PROFILE.headline,
      experienceYears: experienceYears(DEFAULT_PROFILE),
      skills: DEFAULT_PROFILE.skills.map((s) => ({ name: s.name, core: Boolean(s.core) })),
      searchKeywords: DEFAULT_PROFILE.searchKeywords,
    };
  }

  /** Starts a scan of the career sites in the background; poll `status()` for progress. */
  refresh() {
    if (!this.state.running) {
      this.state = {
        running: true,
        startedAt: new Date(),
        finishedAt: null,
        message: 'Searching career sites…',
        error: null,
        sources: [],
      };
      void this.runRefresh(this.state.startedAt!);
    }
    return this.state;
  }

  private async runRefresh(startedAt: Date) {
    try {
      const { jobs, sources } = await findMncJobs({
        onProgress: (message) => {
          this.state.message = message;
        },
      });

      if (jobs.length) {
        await CareerJobModel.bulkWrite(
          jobs.map((job) => ({
            updateOne: {
              filter: { source: job.source, externalId: job.externalId },
              update: {
                $set: { ...job, active: true, lastSeenAt: startedAt },
                $setOnInsert: { status: 'NEW' },
              },
              upsert: true,
            },
          })),
          { ordered: false },
        );
      }

      // Retire postings that disappeared, but only for sites whose search fully succeeded.
      const healthy = sources
        .filter((s) => s.found > 0 && !s.errors.some((e) => e.startsWith('search')))
        .map((s) => s.source);
      await CareerJobModel.updateMany(
        { source: { $in: healthy }, lastSeenAt: { $lt: startedAt } },
        { $set: { active: false } },
      );

      const failed = sources.filter((s) => s.errors.length).map((s) => s.source);
      this.state = {
        ...this.state,
        running: false,
        finishedAt: new Date(),
        sources,
        message: `${jobs.length} postings scored${failed.length ? `; problems with ${failed.join(', ')}` : ''}`,
      };
    } catch (error) {
      this.state = {
        ...this.state,
        running: false,
        finishedAt: new Date(),
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async list(params: {
    page: number;
    pageSize: number;
    firm?: string;
    fit?: string;
    status?: string;
    q?: string;
    minScore?: number;
  }) {
    const filter: Record<string, unknown> = { active: true };
    if (params.firm) filter.firm = params.firm;
    if (params.fit) filter.fit = params.fit;
    // Dismissed postings stay hidden unless asked for explicitly.
    filter.status = params.status ? params.status : { $ne: 'DISMISSED' };
    if (params.minScore != null) filter.score = { $gte: params.minScore };
    if (params.q) {
      const pattern = new RegExp(escapeRegex(params.q), 'i');
      filter.$or = [{ title: pattern }, { location: pattern }, { matchedSkills: pattern }];
    }

    const [docs, total, fitCounts, lastSeen] = await Promise.all([
      CareerJobModel.find(filter)
        .sort({ score: -1, postedAt: -1, _id: 1 })
        .skip((params.page - 1) * params.pageSize)
        .limit(params.pageSize)
        .lean(),
      CareerJobModel.countDocuments(filter),
      CareerJobModel.aggregate<{ _id: string; count: number }>([
        { $match: { active: true, status: { $ne: 'DISMISSED' } } },
        { $group: { _id: '$fit', count: { $sum: 1 } } },
      ]),
      CareerJobModel.findOne({ active: true }).sort({ lastSeenAt: -1 }).select('lastSeenAt').lean(),
    ]);

    return {
      items: docs.map(({ _id, ...job }) => ({ id: idString(_id), ...job })),
      total,
      page: params.page,
      pageSize: params.pageSize,
      pageCount: Math.ceil(total / params.pageSize),
      fitCounts: Object.fromEntries(
        FITS.map((fit) => [fit, fitCounts.find((c) => c._id === fit)?.count ?? 0]),
      ),
      lastRefreshedAt: lastSeen?.lastSeenAt ?? null,
    };
  }

  async setStatus(id: string, status: unknown) {
    if (!CAREER_JOB_STATUSES.includes(status as CareerJobStatus)) {
      throw new BadRequestException(`status must be one of ${CAREER_JOB_STATUSES.join(', ')}`);
    }
    const job = Types.ObjectId.isValid(id)
      ? await CareerJobModel.findByIdAndUpdate(id, { $set: { status } }, { new: true }).lean()
      : null;
    if (!job) throw new NotFoundException('Job not found');
    return { id: idString(job._id), status: job.status };
  }
}
