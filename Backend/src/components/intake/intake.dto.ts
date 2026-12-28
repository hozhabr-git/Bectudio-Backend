import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SaveIntakeAnswerDto {
  @ApiProperty()
  @IsUUID()
  questionId!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(20000)
  value!: string;
}

export class AppendIntakeNoteDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(95)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  questionIds!: string[];

  @IsString()
  @MinLength(1)
  @MaxLength(8000)
  note!: string;
}
