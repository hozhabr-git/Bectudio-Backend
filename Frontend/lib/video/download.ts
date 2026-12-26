import "server-only";

export async function downloadVideoBytes(
  url: string,
  headers: Record<string, string> = {},
  fetchImpl: typeof fetch = fetch,
): Promise<Buffer> {
  const response = await fetchImpl(url, {
    method: "GET",
    headers,
  });
  if (!response.ok) {
    const raw = await response.text();
    throw new Error(
      `Failed to download generated video (status ${response.status})${
        raw.trim() ? `: ${raw.trim().slice(0, 240)}` : "."
      }`,
    );
  }
  return Buffer.from(await response.arrayBuffer());
}
