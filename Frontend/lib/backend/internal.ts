import "server-only";
import { serverConfig } from "@/configuration/server";

export function internalHeaders(extra?: HeadersInit) {
  const token=process.env.INTERNAL_BACKEND_TOKEN;
  if(!token || token.length<32) throw new Error("Backend service connection is not configured.");
  const headers=new Headers(extra);headers.set("x-internal-service-token",token);return headers;
}
export async function internalRequest<T=unknown>(path:string,body:unknown):Promise<T> {
  const response=await fetch(`${serverConfig().apiUrl}/internal/platform/${path}`,{
    method:"POST",headers:internalHeaders({"Content-Type":"application/json"}),body:JSON.stringify(body),cache:"no-store",
  });
  const result=await response.json().catch(() => null);
  if(!response.ok||!result?.success)throw new Error(result?.error?.message??`Backend request failed (HTTP ${response.status}).`);
  return result.data as T;
}
