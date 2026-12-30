import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectsCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { createHmac, timingSafeEqual } from 'node:crypto';

@Injectable()
export class PlatformStorageService {
  private client(){
    const endpoint=process.env.S3_ENDPOINT,accessKeyId=process.env.S3_ACCESS_KEY,secretAccessKey=process.env.S3_SECRET_KEY;
    if(!endpoint||!accessKeyId||!secretAccessKey)throw new BadRequestException('Object storage is not configured');
    return new S3Client({endpoint,region:process.env.S3_REGION??'us-east-1',forcePathStyle:true,credentials:{accessKeyId,secretAccessKey}});
  }
  private bucket(){return process.env.S3_BUCKET??'bextudio-objects';}
  private key(bucket:string,path:string){
    if(!/^[a-z0-9][a-z0-9-]*$/.test(bucket)||!path||path.startsWith('/')||path.split('/').some(v=>v==='..'||v==='.')||path.includes('\0'))throw new BadRequestException('Invalid object path');
    return `${bucket}/${path}`;
  }
  async read(bucket:string,path:string,range?:string){
    return this.client().send(new GetObjectCommand({Bucket:this.bucket(),Key:this.key(bucket,path),Range:range}));
  }
  private signature(payload:string){const key=process.env.STORAGE_SIGNING_KEY;if(!key||key.length<32)throw new BadRequestException('Storage signing is not configured');return createHmac('sha256',key).update(payload).digest('base64url');}
  verify(token:string){
    const [payload,mac]=token.split('.');const expected=this.signature(payload??'');
    if(!mac||mac.length!==expected.length||!timingSafeEqual(Buffer.from(mac),Buffer.from(expected)))throw new NotFoundException();
    const data=JSON.parse(Buffer.from(payload,'base64url').toString());if(!data.exp||data.exp<Date.now())throw new NotFoundException();return data as {bucket:string;path:string;download?:string};
  }
  async execute(input:Record<string,any>){
    const {operation,bucket,path}=input;const client=this.client();let data:unknown;
    if(operation==='upload'){
      await client.send(new PutObjectCommand({Bucket:this.bucket(),Key:this.key(bucket,path),Body:Buffer.from(input.bytes,'base64'),ContentType:input.contentType??'application/octet-stream',...(!input.upsert?{IfNoneMatch:'*'}:{})}));data={path};
    }else if(operation==='download'){
      const object=await this.read(bucket,path);data={bytes:Buffer.from(await object.Body!.transformToByteArray()).toString('base64'),contentType:object.ContentType??'application/octet-stream'};
    }else if(operation==='remove'){
      if(!Array.isArray(input.paths)||input.paths.length>1000)throw new BadRequestException('Invalid object list');
      const result=await client.send(new DeleteObjectsCommand({Bucket:this.bucket(),Delete:{Objects:input.paths.map((p:string)=>({Key:this.key(bucket,p)}))}}));if(result.Errors?.length)throw new BadRequestException('Some objects could not be removed');data=input.paths.map((p:string)=>({name:p}));
    }else if(operation==='list'){
      const prefix=this.key(bucket,path?path.replace(/\/$/,'')+'/':'_').replace(/_$/,'');const result=await client.send(new ListObjectsV2Command({Bucket:this.bucket(),Prefix:prefix,MaxKeys:Math.min(input.limit??1000,1000)}));data=(result.Contents??[]).slice(input.offset??0).map(o=>({name:o.Key!.slice(prefix.length),id:o.ETag,metadata:{size:o.Size},created_at:o.LastModified?.toISOString()}));
    }else if(operation==='sign'){
      this.key(bucket,path);const payload=Buffer.from(JSON.stringify({bucket,path,download:typeof input.download==='string'?input.download:undefined,exp:Date.now()+Math.min(Math.max(input.expiresIn??60,1),86400)*1000})).toString('base64url');
      data={signedUrl:`${process.env.PUBLIC_BACKEND_URL??'http://127.0.0.1:4000/api/v1'}/media/private?token=${payload}.${this.signature(payload)}`};
    }else throw new BadRequestException('Unknown storage operation');
    return {data,error:null,count:null};
  }
}
