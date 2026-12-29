import { Type } from "class-transformer";
import {
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
class BrainFileDto {
  @IsUUID() id!: string;
  @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @IsString() @MaxLength(100) mimeType!: string;
  @IsInt() @Min(1) @Max(10 * 1024 * 1024) size!: number;
}
export class EditBrainAttachmentDto {
  @IsString() @MinLength(1) @MaxLength(200) title!: string;
  @IsIn([
    "character",
    "logo",
    "product",
    "pattern",
    "scale",
    "reference",
    "document",
  ])
  kind!: string;
  @IsOptional() @IsUUID() questionId?: string | null;
  @IsString() @MaxLength(8000) description!: string;
  @IsInt() @Min(1) revision!: number;
}
export class CreateBrainAttachmentDto extends EditBrainAttachmentDto {
  @IsUUID() id!: string;
  @IsString() @MinLength(1) @MaxLength(60000) extractedText!: string;
  @IsDefined() @ValidateNested() @Type(() => BrainFileDto) file!: BrainFileDto;
}
