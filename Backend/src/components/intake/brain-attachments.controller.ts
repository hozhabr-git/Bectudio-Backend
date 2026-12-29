import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { BrandOwner, CurrentUser } from "../../common/auth.decorators";
import { BrandAccessGuard } from "../brands/brand-access.guard";
import { BrainAttachmentsService } from "./brain-attachments.service";
import {
  CreateBrainAttachmentDto,
  EditBrainAttachmentDto,
} from "./brain-attachments.dto";
@UseGuards(BrandAccessGuard)
@Controller("brands/:brandId/brain-attachments")
export class BrainAttachmentsController {
  constructor(private readonly service: BrainAttachmentsService) {}
  @Get() list(@Param("brandId", ParseUUIDPipe) brandId: string) {
    return this.service.list(brandId);
  }
  @Get(":id") get(
    @Param("brandId", ParseUUIDPipe) brandId: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.get(brandId, id);
  }
  @Post() @BrandOwner() create(
    @Param("brandId", ParseUUIDPipe) brandId: string,
    @CurrentUser("id") actor: string,
    @Body() dto: CreateBrainAttachmentDto,
  ) {
    return this.service.create(brandId, actor, dto);
  }
  @Patch(":id") @BrandOwner() edit(
    @Param("brandId", ParseUUIDPipe) brandId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser("id") actor: string,
    @Body() dto: EditBrainAttachmentDto,
  ) {
    return this.service.edit(brandId, id, actor, dto);
  }
  @Delete(":id") @BrandOwner() delete(
    @Param("brandId", ParseUUIDPipe) brandId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("revision", ParseIntPipe) revision: number,
  ) {
    return this.service.delete(brandId, id, revision);
  }
}
