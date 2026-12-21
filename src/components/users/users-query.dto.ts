import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import type { Role } from '../../contracts';
import { ListQueryDto } from '../../common/list-query.dto';

export class UsersQueryDto extends ListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  @ApiPropertyOptional({ enum: ['admin', 'user'] })
  @IsOptional()
  @IsIn(['admin', 'user'])
  role?: Role;

  @ApiPropertyOptional({ enum: ['name', 'email', 'createdAt'], default: 'createdAt' })
  @IsIn(['name', 'email', 'createdAt'])
  sortBy: 'name' | 'email' | 'createdAt' = 'createdAt';
}
