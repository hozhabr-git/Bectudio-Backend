import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth.decorators';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import { AppendIntakeNoteDto, SaveIntakeAnswerDto } from './intake.dto';
import { IntakeService } from './intake.service';

@ApiTags('Intake')
@ApiBearerAuth()
@UseGuards(BrandAccessGuard)
@Controller('brands/:brandId/intake')
export class IntakeController {
  constructor(private readonly intake: IntakeService) {}

  @Get()
  workspace(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.intake.workspace(brandId);
  }

  @Get('page')
  page(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.intake.page(brandId);
  }

  @Get('sections/:sectionKey')
  section(@Param('brandId', ParseUUIDPipe) brandId: string, @Param('sectionKey') sectionKey: string) {
    return this.intake.section(brandId, sectionKey);
  }

  @Patch('answers')
  save(
    @CurrentUser('id') userId: string,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() dto: SaveIntakeAnswerDto,
  ) {
    return this.intake.save(brandId, userId, dto);
  }

  @Post('submit')
  submit(@CurrentUser('id') userId: string, @Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.intake.submit(brandId, userId);
  }

  @Post('append-note')
  appendNote(
    @CurrentUser('id') userId: string,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() dto: AppendIntakeNoteDto,
  ) {
    return this.intake.appendNote(brandId, userId, dto);
  }
}
