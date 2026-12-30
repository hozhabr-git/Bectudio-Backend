import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { decryptSecret, encryptSecret } from '../../helper/provider-key-crypto';

const LABELS:Record<string,string>={OPENROUTER:'OpenRouter',OPENAI:'OpenAI',HIGGSFIELD:'Higgsfield',ANTHROPIC:'Anthropic',COMETAPI:'CometAPI'};
@Injectable()
export class PlatformProviderService {
  constructor(private readonly db:DataSource){}
  async isGuest(brandId:string){const [row]=await this.db.query('SELECT is_guest FROM brand_provider_preferences WHERE brand_id=$1',[brandId]);return row?.is_guest===true;}
  async key(provider:string,brandId:string):Promise<string>{
    if(!/^[a-z0-9-]{36}$/i.test(brandId))throw new BadRequestException('Select an authorized brand before using AI.');
    if(!/^[A-Z_]+$/.test(provider))throw new BadRequestException('Invalid provider');
    const label=LABELS[provider]??provider;
    if(await this.isGuest(brandId)){
      const [stored]=await this.db.query("SELECT encrypted_key FROM brand_api_keys WHERE brand_id IS NULL AND provider=$1 AND is_active=true",[provider]);
      if(stored?.encrypted_key){try{return decryptSecret(stored.encrypted_key);}catch{throw new BadRequestException(`The platform ${label} key cannot be read.`);}}
      let key=process.env[provider+'_API_KEY']?.trim();
      if(provider==='GOOGLE')key=process.env.GEMINI_API_KEY||process.env.GOOGLE_API_KEY;
      if(provider==='HIGGSFIELD')key=process.env.HF_CREDENTIALS||process.env.HF_KEY||(process.env.HF_API_KEY_ID&&process.env.HF_API_KEY_SECRET?`${process.env.HF_API_KEY_ID}:${process.env.HF_API_KEY_SECRET}`:'');
      if(!key)throw new BadRequestException(`The platform ${label} key is not configured.`);
      return key;
    }
    const [setting]=await this.db.query('SELECT enabled FROM provider_settings WHERE provider=$1',[provider]);
    if(!setting?.enabled)throw new BadRequestException(`${label} is disabled for brand API keys.`);
    const [stored]=await this.db.query('SELECT encrypted_key FROM brand_provider_credentials WHERE brand_id=$1 AND provider=$2',[brandId,provider]);
    if(!stored?.encrypted_key)throw new BadRequestException(`This brand needs its own ${label} API key. Add it in the brand’s API key settings.`);
    try {const key=decryptSecret(stored.encrypted_key).trim();if(key)return key;}catch{}
    throw new BadRequestException(`This brand’s ${label} key cannot be read. Replace it in brand settings.`);
  }
  async save(brandId:string,provider:string,key:string,actorId:string){
    if(!LABELS[provider]||key.length<8||key.length>4096||/\s/.test(key))throw new BadRequestException('Invalid provider key');
    await this.db.query('INSERT INTO brand_provider_credentials(brand_id,provider,encrypted_key,updated_by,updated_at) VALUES($1,$2,$3,$4,now()) ON CONFLICT(brand_id,provider) DO UPDATE SET encrypted_key=EXCLUDED.encrypted_key,updated_by=EXCLUDED.updated_by,updated_at=now()',[brandId,provider,encryptSecret(key),actorId]);
    return {configured:true};
  }
  async request(input:{url:string;method?:string;headers?:Record<string,string>;body?:string;brandId?:string}){
    const url=new URL(input.url);
    const providers:Record<string,string>={'openrouter.ai':'OPENROUTER','api.openai.com':'OPENAI','api.anthropic.com':'ANTHROPIC','api.elevenlabs.io':'ELEVENLABS','api.groq.com':'GROQ','api.together.xyz':'TOGETHER','generativelanguage.googleapis.com':'GOOGLE','api.higgsfield.ai':'HIGGSFIELD','api.cometapi.com':'COMETAPI'};
    const provider=providers[url.hostname];
    if(!provider||url.protocol!=='https:'||url.port||url.username||url.password)throw new BadRequestException('Unknown provider endpoint');
    const method=input.method??'GET';if(!['GET','POST','PUT','PATCH','DELETE'].includes(method))throw new BadRequestException('Invalid provider method');
    const headers=new Headers();
    for(const name of ['content-type','accept','anthropic-version','openai-beta','http-referer','x-title']){const value=input.headers?.[name];if(value)headers.set(name,value);}
    const catalog=provider==='OPENROUTER'&&method==='GET'&&url.pathname==='/api/v1/models';
    if(!catalog){
      const key=await this.key(provider,input.brandId??'');
      if(provider==='ANTHROPIC')headers.set('x-api-key',key);
      else if(provider==='ELEVENLABS')headers.set('xi-api-key',key);
      else headers.set('Authorization',`${provider==='HIGGSFIELD'?'Key':'Bearer'} ${key}`);
      if(provider==='HIGGSFIELD'&&await this.isGuest(input.brandId!)){const workspace=process.env.HIGGSFIELD_WORKSPACE_ID||process.env.HF_WORKSPACE_ID;if(workspace)headers.set('HF-Workspace-Id',workspace);}
    }
    return fetch(url,{method,headers,body:input.body?Buffer.from(input.body,'base64'):undefined,redirect:'error',signal:AbortSignal.timeout(180_000)});
  }
  async higgsfield(brandId:string,endpoint:string,input:Record<string,unknown>,options:{pollInterval?:number;maxPollTime?:number}={}){
    const {createHiggsfieldClient}=require('@higgsfield/client/v2') as typeof import('@higgsfield/client/dist/v2');
    const client=createHiggsfieldClient({credentials:await this.key('HIGGSFIELD',brandId),baseURL:'https://api.higgsfield.ai',pollInterval:options.pollInterval,maxPollTime:options.maxPollTime});
    return client.subscribe(endpoint,{input,withPolling:true});
  }
}
