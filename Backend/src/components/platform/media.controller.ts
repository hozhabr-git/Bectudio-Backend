import { Controller, Get, Headers, Param, Query, Res, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Public } from '../../common/auth.decorators';
import { PlatformStorageService } from './storage.service';
@Public()
@Controller('media')
export class MediaController {
  constructor(private readonly storage:PlatformStorageService){}
  private async send(bucket:string,path:string,response:Response,range?:string){
    const object=await this.storage.read(bucket,path,range);
    response.status(object.ContentRange?206:200);response.setHeader('Content-Type',object.ContentType??'application/octet-stream');response.setHeader('Cache-Control','private, no-store');response.setHeader('Accept-Ranges','bytes');
    if(object.ContentLength!==undefined)response.setHeader('Content-Length',object.ContentLength);if(object.ContentRange)response.setHeader('Content-Range',object.ContentRange);
    await pipeline(object.Body as Readable,response);
  }
  @Get('private') async privateFile(@Query('token') token:string,@Headers('range') range:string|undefined,@Res() response:Response){const target=this.storage.verify(token);return this.send(target.bucket,target.path,response,range);}
  @Get('public/:bucket/*path') async publicFile(@Param('bucket') bucket:string,@Param('path') path:string|string[],@Headers('range') range:string|undefined,@Res() response:Response){
    if(bucket!=='brand-icons')throw new NotFoundException();return this.send(bucket,Array.isArray(path)?path.join('/'):path,response,range);
  }
}
