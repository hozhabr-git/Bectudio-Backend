import "server-only";
import { internalRequest } from "./internal";

type Row=Record<string, any>;
type Result<T>={data:T;error:{message:string;code?:string;details?:string;hint?:string}|null;count:number|null};
type RecordOf<T>=T extends Array<infer R>?R:NonNullable<T>;

/** Server-side query descriptions. SQL and database connections live in NestJS. */
class Query<T=Row[]> implements PromiseLike<Result<T>> {
  private request:Row;
  constructor(request:Row){this.request=request;}
  select(columns="*",options?:Row){this.request.select=columns;this.request.returning=true;Object.assign(this.request,options);return this;}
  insert(values:Row|Row[],options?:Row){Object.assign(this.request,{operation:"insert",values},options);return this;}
  upsert(values:Row|Row[],options?:Row){Object.assign(this.request,{operation:"upsert",values},options);return this;}
  update(values:Row,options?:Row){Object.assign(this.request,{operation:"update",values},options);return this;}
  delete(options?:Row){Object.assign(this.request,{operation:"delete"},options);return this;}
  filter(column:string,op:string,value:unknown,negate=false){
    if(op==="is" && value==="null")value=null;(this.request.filters??=[]).push({column,op,value,negate});return this;}
  eq(c:string,v:unknown){return this.filter(c,"eq",v);} neq(c:string,v:unknown){return this.filter(c,"neq",v);}
  gt(c:string,v:unknown){return this.filter(c,"gt",v);} gte(c:string,v:unknown){return this.filter(c,"gte",v);}
  lt(c:string,v:unknown){return this.filter(c,"lt",v);} lte(c:string,v:unknown){return this.filter(c,"lte",v);}
  in(c:string,v:unknown[]){return this.filter(c,"in",v);} is(c:string,v:unknown){return this.filter(c,"is",v);}
  like(c:string,v:string){return this.filter(c,"like",v);} ilike(c:string,v:string){return this.filter(c,"ilike",v);}
  contains(c:string,v:unknown){return this.filter(c,"contains",v);} not(c:string,op:string,v:unknown){return this.filter(c,op,v,true);}
  match(values:Row){for(const [k,v]of Object.entries(values))this.eq(k,v);return this;}
  or(value:string){(this.request.or??=[]).push(value);return this;}
  order(column:string,options?:Row){(this.request.order??=[]).push({column,...options});return this;}
  limit(limit:number){this.request.limit=limit;return this;}
  range(start:number,end:number){this.request.offset=start;this.request.limit=end-start+1;return this;}
  single<R=RecordOf<T>>(){this.request.single="one";return this as unknown as Query<R>;}
  maybeSingle<R=RecordOf<T>>(){this.request.single="maybe";return this as unknown as Query<R|null>;}
  returns<R>(){return this as unknown as Query<R>;}
  then<A=Result<T>,B=never>(resolve?:((value:Result<T>)=>A|PromiseLike<A>)|null,reject?:((reason:unknown)=>B|PromiseLike<B>)|null):PromiseLike<A|B>{
    return internalRequest<Result<T>>("query",this.request).then(resolve,reject);
  }
}

export function createDataClient(){
  return {
    from:(table:string)=>new Query({table,operation:"select"}),
    rpc:(rpc:string,args?:Row)=>new Query<any>({rpc,args}),
    storage:{from:(bucket:string)=>({
      upload:async(path:string,body:Blob|ArrayBuffer|Uint8Array,options?:Row)=>{
        const bytes=body instanceof Blob?Buffer.from(await body.arrayBuffer()):Buffer.from(body as Uint8Array);
        return internalRequest<Result<{path:string}>>("storage",{operation:"upload",bucket,path,bytes:bytes.toString("base64"),...options});
      },
      download:async(path:string)=>{const r=await internalRequest<Result<{bytes:string;contentType:string}>>("storage",{operation:"download",bucket,path});return {...r,data:r.data?new Blob([Buffer.from(r.data.bytes,"base64")],{type:r.data.contentType}):null};},
      remove:(paths:string[])=>internalRequest<Result<Row[]>>("storage",{operation:"remove",bucket,paths}),
      list:(path:string,options?:Row)=>internalRequest<Result<Row[]>>("storage",{operation:"list",bucket,path,...options}),
      createSignedUrl:(path:string,expiresIn:number,options?:Row)=>internalRequest<Result<{signedUrl:string}>>("storage",{operation:"sign",bucket,path,expiresIn,...options}),
      getPublicUrl:(path:string)=>({data:{publicUrl:`${process.env.NEXT_PUBLIC_API_URL??"http://127.0.0.1:4000/api/v1"}/media/public/${encodeURIComponent(bucket)}/${path.split('/').map(encodeURIComponent).join('/')}`}}),
    })},
    auth:{admin:{
      listUsers:(options?:Row)=>internalRequest<{data:{users:Row[]};error:null}>("accounts",{operation:"list",...options}),
      getUserById:(id:string)=>internalRequest<{data:{user:Row|null};error:null}>("accounts",{operation:"get",id}),
      createUser:(input:Row)=>internalRequest<{data:{user:Row|null};error:{message:string}|null}>("accounts",{operation:"create",...input}),
      updateUserById:(id:string,input:Row)=>internalRequest<{data:{user:Row|null};error:{message:string}|null}>("accounts",{operation:"update",id,...input}),
    }},
  };
}
