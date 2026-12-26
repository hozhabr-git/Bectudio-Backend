import dns from "node:dns";
import { Agent, fetch as undiciFetch, setGlobalDispatcher, type Dispatcher } from "undici";

const PUBLIC_DNS_SERVERS = ["1.1.1.1", "8.8.8.8"];
const PUBLIC_DNS_HOSTS = [
  "openai.com",
  "higgsfield.ai",
  "openrouter.ai",
  "anthropic.com",
];

const publicResolver = new dns.Resolver();
publicResolver.setServers(PUBLIC_DNS_SERVERS);

const systemLookup = dns.lookup.bind(dns);

let installed = false;
let dispatcher: Dispatcher | null = null;

function publicDnsDispatcher(): Dispatcher {
  if (!dispatcher) {
    dispatcher = new Agent({
      connect: {
        lookup: publicDnsLookup,
      },
    });
  }
  return dispatcher;
}

export function publicDnsFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  return undiciFetch(input as Parameters<typeof undiciFetch>[0], {
    ...(init ?? {}),
    dispatcher: publicDnsDispatcher(),
  } as Parameters<typeof undiciFetch>[1]) as unknown as Promise<Response>;
}

export function usesPublicDns(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  return PUBLIC_DNS_HOSTS.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

export function publicDnsLookup(
  hostname: string,
  options: dns.LookupOptions,
  callback: (
    error: NodeJS.ErrnoException | null,
    address: string | dns.LookupAddress[],
    family?: number,
  ) => void,
): void {
  if (!usesPublicDns(hostname)) {
    systemLookup(hostname, options, callback);
    return;
  }

  publicResolver.resolve4(hostname, (error, addresses) => {
    if (error || addresses.length === 0) {
      systemLookup(hostname, options, callback);
      return;
    }
    if (options.all) {
      callback(
        null,
        addresses.map((address) => ({ address, family: 4 })),
      );
      return;
    }
    callback(null, addresses[0], 4);
  });
}

export function installPublicDnsDispatcher(): void {
  if (installed || process.env.VITEST) return;
  installed = true;
  dns.lookup = ((
    hostname: string,
    options: dns.LookupOptions | ((
      error: NodeJS.ErrnoException | null,
      address: string,
      family: number,
    ) => void),
    callback?: (
      error: NodeJS.ErrnoException | null,
      address: string | dns.LookupAddress[],
      family?: number,
    ) => void,
  ) => {
    if (typeof options === "function") {
      publicDnsLookup(hostname, {}, (error, address, family) => {
        if (Array.isArray(address)) {
          options(error, address[0]?.address ?? "", address[0]?.family ?? 4);
          return;
        }
        options(error, address, family ?? 4);
      });
      return;
    }
    publicDnsLookup(hostname, options, callback!);
  }) as typeof dns.lookup;
  setGlobalDispatcher(publicDnsDispatcher());
}
