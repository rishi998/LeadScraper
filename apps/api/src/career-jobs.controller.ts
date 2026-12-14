import { Body, Controller, Get, Inject, Param, Post, Query } from '@nestjs/common';
import { CareerJobsService } from './career-jobs.service';

function positiveInt(value: string | undefined, fallback: number, max: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
}

@Controller('career-jobs')
export class CareerJobsController {
  constructor(@Inject(CareerJobsService) private readonly service: CareerJobsService) {}

  @Get()
  list(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('firm') firm?: string,
    @Query('fit') fit?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('minScore') minScore?: string,
  ) {
    const min = Number(minScore);
    return this.service.list({
      page: positiveInt(page, 1, 10_000),
      pageSize: positiveInt(pageSize, 25, 100),
      firm: firm || undefined,
      fit: fit || undefined,
      status: status || undefined,
      q: q || undefined,
      minScore: minScore && Number.isFinite(min) ? min : undefined,
    });
  }

  @Get('status')
  status() {
    return this.service.status();
  }

  @Get('profile')
  profile() {
    return this.service.profile();
  }

  @Post('refresh')
  refresh() {
    return this.service.refresh();
  }

  @Post(':id/status')
  setStatus(@Param('id') id: string, @Body() body: { status?: unknown } | undefined) {
    return this.service.setStatus(id, body?.status);
  }
}
