import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { paginationMeta } from '../../common/response';
import { ActivityEventEntity } from '../../database/activity-log.entity';
import { ActivityListQueryDto, RecordActivityDto } from './activity.dto';

export type ActivityWrite = {
  event: string;
  area: string;
  userId?: string | null;
  userEmail?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  stepKey?: string | null;
  stepLabel?: string | null;
  detail?: Record<string, unknown> | null;
  success?: boolean;
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS activity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  event varchar(80) NOT NULL,
  area varchar(40) NOT NULL,
  user_id uuid,
  user_email varchar(254),
  brand_id uuid,
  brand_name varchar(200),
  step_key varchar(120),
  step_label varchar(200),
  detail jsonb NOT NULL DEFAULT '{}',
  success boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS activity_events_created_at ON activity_events (created_at DESC);
CREATE INDEX IF NOT EXISTS activity_events_area ON activity_events (area, created_at DESC);
`;

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(
    @InjectRepository(ActivityEventEntity, 'activity')
    private readonly events: Repository<ActivityEventEntity>,
  ) {}

  async onModuleInit() {
    await this.events.manager.query(SCHEMA);
  }

  async record(input: ActivityWrite) {
    try {
      const saved = await this.events.save(
        this.events.create({
          event: input.event.slice(0, 80),
          area: input.area.slice(0, 40),
          userId: input.userId && /^[0-9a-f-]{36}$/i.test(input.userId) ? input.userId : null,
          userEmail: input.userEmail?.slice(0, 254) ?? null,
          brandId: input.brandId && /^[0-9a-f-]{36}$/i.test(input.brandId) ? input.brandId : null,
          brandName: input.brandName?.slice(0, 200) ?? null,
          stepKey: input.stepKey?.slice(0, 120) ?? null,
          stepLabel: input.stepLabel?.slice(0, 200) ?? null,
          detail: input.detail ?? {},
          success: input.success ?? true,
        }),
      );
      return this.present(saved);
    } catch (error) {
      this.logger.error('Activity log write failed', error instanceof Error ? error.stack : String(error));
      return null;
    }
  }

  recordForUser(userId: string, email: string, dto: RecordActivityDto) {
    return this.record({
      event: dto.event,
      area: dto.area,
      userId,
      userEmail: email,
      brandId: dto.brandId,
      brandName: dto.brandName,
      stepKey: dto.stepKey,
      stepLabel: dto.stepLabel,
      detail: dto.detail,
    });
  }

  async list(query: ActivityListQueryDto, brandId?: string) {
    const builder = this.events.createQueryBuilder('event');
    // Example: GET /api/v1/admin/activity?search=alex&area=login&sortBy=createdAt&sortOrder=DESC&page=1&limit=25
    if (brandId) builder.andWhere('event.brandId = :brandId', { brandId });
    if (query.area) builder.andWhere('event.area = :area', { area: query.area });
    if (query.search) {
      const search = `%${query.search.replace(/[\\%_]/g, '\\$&')}%`;
      builder.andWhere("(event.userEmail ILIKE :search OR event.brandName ILIKE :search)", { search });
    }
    builder.orderBy('event.createdAt', query.sortOrder).addOrderBy('event.id', 'DESC');
    const [items, total] = await builder
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return {
      items: items.map((event) => this.present(event)),
      pagination: paginationMeta(query.page, query.limit, total),
    };
  }

  private present(event: ActivityEventEntity) {
    return {
      id: event.id,
      createdAt: event.createdAt.toISOString(),
      event: event.event,
      area: event.area,
      userId: event.userId,
      userEmail: event.userEmail,
      brandId: event.brandId,
      brandName: event.brandName,
      stepKey: event.stepKey,
      stepLabel: event.stepLabel,
      detail: event.detail ?? {},
      success: event.success,
    };
  }
}
