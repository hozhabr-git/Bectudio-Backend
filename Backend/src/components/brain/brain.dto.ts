import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ListQueryDto } from '../../common/list-query.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class BrainSourceQueryDto extends ListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  search?: string;

  @ApiPropertyOptional({ enum: ['title', 'createdAt', 'ragStatus'], default: 'createdAt' })
  @IsIn(['title', 'createdAt', 'ragStatus'])
  sortBy: 'title' | 'createdAt' | 'ragStatus' = 'createdAt';
}

export class CreateBrainSourceDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(6000)
  text!: string;
}

export class AskBrainDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  question!: string;
}

export class SetUserAgentAccessDto {
  @ApiProperty()
  @IsUUID('4')
  userId!: string;

  @ApiProperty()
  @IsUUID('4')
  agentId!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  agentKey!: string;

  @ApiProperty()
  @IsBoolean()
  isEnabled!: boolean;
}

export class SetStudioVisibilityDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  key!: string;

  @IsBoolean()
  visible!: boolean;
}
