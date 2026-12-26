import "server-only";

import net from "node:net";

const pingTimeoutMs = 2_000;

function redisCommand(parts: string[]) {
  const lines = [`*${parts.length}`];

  for (const part of parts) {
    lines.push(`$${Buffer.byteLength(part)}`);
    lines.push(part);
  }

  return `${lines.join("\r\n")}\r\n`;
}

// RESP PING used by /api/health. The Docker stack is the intended Redis.
export function pingRedis(redisUrl: string, timeoutMs = pingTimeoutMs) {
  const url = new URL(redisUrl);
  const port = url.port ? Number(url.port) : 6379;
  const password = decodeURIComponent(url.password);

  return new Promise<void>((resolve, reject) => {
    const socket = net.connect({ host: url.hostname, port });
    let buffer = "";
    let settled = false;

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (error) reject(error);
      else resolve();
    };

    const timer = setTimeout(() => {
      finish(new Error("Redis ping timed out"));
    }, timeoutMs);

    socket.on("error", (error) => {
      finish(error);
    });

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const replies = buffer.split("\r\n").filter(Boolean);

      if (replies.some((line) => line.startsWith("-"))) {
        finish(new Error("Redis ping was rejected"));
        return;
      }

      if (replies.some((line) => line.startsWith("+PONG"))) {
        finish();
      }
    });

    socket.on("connect", () => {
      const commands = password
        ? [redisCommand(["AUTH", password]), redisCommand(["PING"])]
        : [redisCommand(["PING"])];
      socket.write(commands.join(""));
    });
  });
}
