import "server-only";
import { serverConfig } from "@/configuration/server";
import { internalHeaders } from "./internal";
import { resolveExecutionBrandId } from "@/features/provider-settings/runtime";

/** All authenticated provider traffic terminates at NestJS; no provider secrets live here. */
export function createBackendProviderFetch(brandId?:string):typeof fetch {
  return async(input,init)=>{
    const request=new Request(input,init);
    const headers=Object.fromEntries(request.headers.entries());
    const marker=headers.authorization??headers['xi-api-key']??headers['x-api-key']??'';
    const explicit=/brand:([a-f0-9-]{36})/i.exec(marker)?.[1];
    const isCatalog=request.url==='https://openrouter.ai/api/v1/models';
    const id=isCatalog?undefined:await resolveExecutionBrandId(brandId??explicit);
    delete headers.authorization;delete headers['xi-api-key'];delete headers['x-api-key'];
    const bytes=request.method==='GET'||request.method==='HEAD'?undefined:Buffer.from(await request.arrayBuffer()).toString('base64');
    return fetch(`${serverConfig().apiUrl}/internal/platform/provider/request`,{method:'POST',headers:internalHeaders({'Content-Type':'application/json'}),body:JSON.stringify({url:request.url,method:request.method,headers,body:bytes,brandId:id}),signal:request.signal,cache:'no-store'});
  };
}
export const backendProviderFetch=createBackendProviderFetch();
