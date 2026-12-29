import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/api";

afterEach(() => vi.unstubAllGlobals());

describe("tenant reauthentication", () => {
  it("renders the login form for a valid session denied access to this tenant", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 200 })));
    const request = new NextRequest("https://nazari.bextudio.com/login?reason=tenant-access", {
      headers: { cookie: `${ACCESS_COOKIE}=test-session`, host: "nazari.bextudio.com" },
    });
    const response = await updateSession(request);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("still redirects an ordinary signed-in login visit to home", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 200 })));
    const request = new NextRequest("https://nazari.bextudio.com/login", {
      headers: { cookie: `${ACCESS_COOKIE}=test-session` },
    });
    const response = await updateSession(request);
    expect(response.headers.get("location")).toBe("https://nazari.bextudio.com/home");
  });

  it("keeps session validation in the real client's rate-limit bucket", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await updateSession(new NextRequest("https://nazari.bextudio.com/home", {
      headers: { cookie: `${ACCESS_COOKIE}=test-session`, "x-real-ip": "203.0.113.9", "x-forwarded-for": "198.51.100.99" },
    }));
    expect(fetchMock.mock.calls[0][1].headers.get("X-Forwarded-For")).toBe("203.0.113.9");
  });

  it("does not let the reauthentication flag bypass protected service routes", async () => {
    const request = new NextRequest("https://nazari.bextudio.com/services/metaverse?reason=tenant-access");
    const response = await updateSession(request);
    expect(response.headers.get("location")).toContain("/login?next=");
  });
  it.each([true,false])("renews expired/missing access tokens before rendering: %s", async expired => {
    const data = { accessToken: 'fresh-access', refreshToken: 'fresh-refresh', expiresIn: 900, refreshExpiresIn: 86400 };
    const fetchMock = vi.fn();
    if (expired) fetchMock.mockResolvedValueOnce(new Response('{}',{status:401}));
    fetchMock.mockResolvedValueOnce(Response.json({success:true,data}));
    vi.stubGlobal('fetch',fetchMock);
    const request = new NextRequest('https://nazari.bextudio.com/brand-owner-note', {headers:{cookie:`${expired?`${ACCESS_COOKIE}=expired; `:''}${REFRESH_COOKIE}=renewable`}});
    const response = await updateSession(request);
    expect(response.headers.get('location')).toBeNull();
    expect(request.cookies.get(ACCESS_COOKIE)?.value).toBe('fresh-access');
    expect(response.cookies.get(REFRESH_COOKIE)?.value).toBe('fresh-refresh');
    expect(response.headers.get('x-middleware-request-cookie')).toContain('fresh-access');
  });
  it("rejects an invalid renewal without setting any session",async()=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('{}',{status:401})));
    const response=await updateSession(new NextRequest('https://nazari.bextudio.com/home',{headers:{cookie:`${REFRESH_COOKIE}=invalid`}}));
    expect(response.headers.get('location')).toContain('/login?next=');
    expect(response.headers.get('set-cookie')).toBeNull();
  });
  it("coalesces concurrent renewal requests",async()=>{
    let release!: () => void;
    const gate=new Promise<void>(resolve=>{release=resolve;});
    const fetchMock=vi.fn(async()=>{await gate;return Response.json({success:true,data:{accessToken:'fresh',refreshToken:'new',expiresIn:900,refreshExpiresIn:86400}});});
    vi.stubGlobal('fetch',fetchMock);
    const requests=[1,2,3].map(()=>updateSession(new NextRequest('https://nazari.bextudio.com/home',{headers:{cookie:`${REFRESH_COOKIE}=concurrent`}})));
    release();
    const results=await Promise.all(requests);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results.every(result=>result.cookies.get(ACCESS_COOKIE)?.value==='fresh')).toBe(true);
  });

});
