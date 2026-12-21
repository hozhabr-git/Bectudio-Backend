import { Type } from 'class-transformer';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

// Sample list request. Bind every filter, and escape LIKE wildcards in the service.
// GET /api/v1/admin/users?search=alex&role=user&sortBy=name&sortOrder=ASC&page=1&limit=10
// Success: { success, data: items, error: null, meta: { requestId, timestamp, pagination } }
// Error:   { success: false, data: null, error, meta: { requestId, timestamp, pagination: null } }
export class ListQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;

  @ApiPropertyOptional({ default: 10, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 10;

  @ApiPropertyOptional({ enum: ['ASC', 'DESC'], default: 'DESC' })
  @IsIn(['ASC', 'DESC'])
  sortOrder: 'ASC' | 'DESC' = 'DESC';
}
