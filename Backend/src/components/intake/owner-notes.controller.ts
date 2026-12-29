import { Body, Controller, DefaultValuePipe, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { BrandOwner, CurrentUser } from '../../common/auth.decorators';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import { ProcessOwnerNoteDto, SaveOwnerNoteDto } from './owner-notes.dto';
import { OwnerNotesService } from './owner-notes.service';

@UseGuards(BrandAccessGuard)
@Controller('brands/:brandId/owner-notes')
export class OwnerNotesController {
  constructor(private readonly notes: OwnerNotesService) {}
  @Get()
  list(@Param('brandId',ParseUUIDPipe) brandId:string,@Query('offset',new DefaultValuePipe(0),ParseIntPipe) offset:number) { return this.notes.list(brandId,offset); }
  @Get('edit-access') @BrandOwner()
  editAccess() { return { allowed: true }; }
  @Get(':id')
  get(@Param('brandId',ParseUUIDPipe) brandId:string,@Param('id',ParseUUIDPipe) id:string) { return this.notes.get(brandId,id); }
  @Post() @BrandOwner()
  save(@Param('brandId',ParseUUIDPipe) brandId:string,@CurrentUser('id') actor:string,@Body() dto:SaveOwnerNoteDto) { return this.notes.save(brandId,actor,dto); }
  @Post(':id/process') @BrandOwner()
  process(@Param('brandId',ParseUUIDPipe) brandId:string,@Param('id',ParseUUIDPipe) id:string,@CurrentUser('id') actor:string,@Body() dto:ProcessOwnerNoteDto) { return this.notes.process(brandId,actor,id,dto); }
  @Delete(':id') @BrandOwner()
  delete(@Param('brandId',ParseUUIDPipe) brandId:string,@Param('id',ParseUUIDPipe) id:string,@CurrentUser('id') actor:string,@Query('revision',ParseIntPipe) revision:number) { return this.notes.delete(brandId,actor,id,revision); }
}
