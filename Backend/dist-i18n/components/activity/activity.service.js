"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var ActivityService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActivityService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const response_1 = require("../../common/response");
const activity_log_entity_1 = require("../../database/activity-log.entity");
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
let ActivityService = ActivityService_1 = class ActivityService {
    events;
    logger = new common_1.Logger(ActivityService_1.name);
    constructor(events) {
        this.events = events;
    }
    async onModuleInit() {
        await this.events.manager.query(SCHEMA);
    }
    async record(input) {
        try {
            const saved = await this.events.save(this.events.create({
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
            }));
            return this.present(saved);
        }
        catch (error) {
            this.logger.error('Activity log write failed', error instanceof Error ? error.stack : String(error));
            return null;
        }
    }
    recordForUser(userId, email, dto) {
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
    async list(query, brandId) {
        const builder = this.events.createQueryBuilder('event');
        // Example: GET /api/v1/admin/activity?search=alex&area=login&sortBy=createdAt&sortOrder=DESC&page=1&limit=25
        if (brandId)
            builder.andWhere('event.brandId = :brandId', { brandId });
        if (query.area)
            builder.andWhere('event.area = :area', { area: query.area });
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
            pagination: (0, response_1.paginationMeta)(query.page, query.limit, total),
        };
    }
    present(event) {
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
};
exports.ActivityService = ActivityService;
exports.ActivityService = ActivityService = ActivityService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(activity_log_entity_1.ActivityEventEntity, 'activity')),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], ActivityService);
//# sourceMappingURL=activity.service.js.map