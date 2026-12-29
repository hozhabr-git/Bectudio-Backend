import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

class NoteAttachmentDto {
  @IsUUID() id!: string;
  @IsString() @MaxLength(200) name!: string;
  @IsString() @MaxLength(100) mimeType!: string;
  @IsInt() @Min(1) @Max(10 * 1024 * 1024) size!: number;
}
export class SaveOwnerNoteDto {
  @IsUUID() id!: string;
  @IsInt() @Min(0) revision!: number;
  @IsString() @MaxLength(8000) text!: string;
  @IsIn(['text', 'voice', 'attachment', 'mixed']) source!: string;
  @IsArray() @ArrayMaxSize(3) @ValidateNested({ each: true }) @Type(() => NoteAttachmentDto)
  attachments!: NoteAttachmentDto[];
}
class NoteMatchDto {
  @IsUUID() questionId!: string;
  @IsString() @MaxLength(20000) text!: string;
  @IsOptional() @IsIn(['append', 'replace', 'clear']) operation?: 'append' | 'replace' | 'clear';
  @IsOptional() @IsString() @MaxLength(8000) evidence?: string;
  @IsOptional() @IsString() @MaxLength(20000) expectedText?: string;
}
export class ProcessOwnerNoteDto {
  @IsInt() @Min(1) revision!: number;
  @IsString() @MaxLength(60000) sourceText!: string;
  @IsArray() @ArrayMaxSize(95) @ValidateNested({ each: true }) @Type(() => NoteMatchDto)
  matches!: NoteMatchDto[];
  @IsOptional() @IsString() @MaxLength(300) error?: string;
  @IsOptional() @IsString() @MaxLength(2000) reply?: string;
}
