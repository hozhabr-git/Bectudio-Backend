import { Body, Controller, Post, UseGuards, Res } from '@nestjs/common';
import { Response } from 'express';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { PlatformProviderService } from './provider.service';
import { PlatformStorageService } from './storage.service';
import { PlatformAccountsService } from './accounts.service';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/auth.decorators';
import { InternalServiceGuard } from './internal.guard';
import { PlatformDatabaseService, QueryRequest } from './database.service';

@Public()
@SkipThrottle()
@UseGuards(InternalServiceGuard)
@Controller('internal/platform')
export class PlatformController {
  constructor(private readonly database:PlatformDatabaseService,private readonly providers:PlatformProviderService,private readonly storage:PlatformStorageService,private readonly accounts:PlatformAccountsService){}
  @Post('query') query(@Body() request:QueryRequest){return this.database.execute(request);}
  @Post('storage') storageOperation(@Body() input:Record<string,any>){return this.storage.execute(input);}
  @Post('accounts') accountOperation(@Body() input:Record<string,any>){return this.accounts.execute(input);}
  @Post('provider/check') async check(@Body() input:{provider:string;brandId:string}){await this.providers.key(input.provider,input.brandId);return {configured:true};}
  @Post('provider/save') save(@Body() input:{brandId:string;provider:string;key:string;actorId:string}){return this.providers.save(input.brandId,input.provider,input.key,input.actorId);}
  @Post('provider/higgsfield') higgsfield(@Body() input:{brandId:string;endpoint:string;input:Record<string,unknown>;options?:Record<string,number>}){return this.providers.higgsfield(input.brandId,input.endpoint,input.input,input.options);}
  @Post('provider/request') async provider(@Body() input:Parameters<PlatformProviderService['request']>[0],@Res() response:Response){
    const upstream=await this.providers.request(input);response.status(upstream.status);
    for(const name of ['content-type','retry-after','x-request-id']){const value=upstream.headers.get(name);if(value)response.setHeader(name,value);}
    if(!upstream.body){response.end();return;}
    await pipeline(Readable.fromWeb(upstream.body as any),response);
  }
}
