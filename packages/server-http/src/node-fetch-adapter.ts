import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";

/**
 * Converts a Node request to a Web Request without buffering the body, so the
 * route handler's size limit applies before memory is spent. `signal` should
 * abort when the client goes away.
 */
export function incomingMessageToRequest(
  req: IncomingMessage,
  signal?: AbortSignal
): Request {
  const host = req.headers.host ?? "localhost";
  // Throws on a malformed Host header; the caller turns that into a 400.
  const url = new URL(`http://${host}${req.url ?? "/"}`);

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const v of value) {
        headers.append(key, v);
      }
    } else {
      headers.set(key, value);
    }
  }

  const method = req.method ?? "GET";
  const hasBody = method !== "GET" && method !== "HEAD";

  return new Request(url, {
    method,
    headers,
    ...(signal === undefined ? {} : { signal }),
    ...(hasBody
      ? {
          body: Readable.toWeb(req) as ReadableStream<Uint8Array>,
          duplex: "half",
        }
      : {}),
  } as RequestInit);
}

export async function responseToServerResponse(
  res: Response,
  serverRes: ServerResponse
): Promise<void> {
  serverRes.statusCode = res.status;
  // Reason phrases are not forwarded: they can be attacker-influenced and Node
  // throws on invalid characters.

  for (const [key, value] of res.headers.entries()) {
    serverRes.setHeader(key, value);
  }

  if (res.body) {
    const reader = res.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        serverRes.write(value);
      }
    } finally {
      reader.releaseLock();
    }
  }

  serverRes.end();
}
