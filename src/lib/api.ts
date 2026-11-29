import { createHmac, randomBytes } from "node:crypto";

const buckets = new Map<string, { used: number; resetAt: number }>();
const throttleSalt = randomBytes(16);

export function errorResponse(message: string, status: number, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  return Response.json({ error: message }, { status, headers: responseHeaders });
}

const MAX_BUCKETS = 2048;

export function resetRateLimits() {
  buckets.clear();
}

export function limitRequest(request: Request, scope: string, perClient: number, shared: number) {
  const now = Date.now();
  if (buckets.size > 1024) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }
  const forwarded = process.env.VERCEL === "1" ? request.headers.get("x-vercel-forwarded-for") : null;
  const clientAddress = forwarded?.split(",")[0]?.trim().slice(0, 64);
  const client = clientAddress ? createHmac("sha256", throttleSalt).update(clientAddress).digest("base64url") : "shared";
  const rules = [
    { key: `${scope}:all`, limit: shared },
    { key: `${scope}:client:${client}`, limit: perClient },
  ];
  for (const { key, limit } of rules) {
    const bucket = buckets.get(key);
    if (bucket && bucket.resetAt > now && bucket.used >= limit) {
      return errorResponse("Too many requests. Please try again shortly.", 429, {
        "Retry-After": String(Math.ceil((bucket.resetAt - now) / 1000)),
      });
    }
  }
  for (const { key } of rules) {
    const bucket = buckets.get(key);
    if (bucket && bucket.resetAt > now) {
      buckets.delete(key);
      buckets.set(key, { used: bucket.used + 1, resetAt: bucket.resetAt });
    } else {
      if (buckets.size >= MAX_BUCKETS) {
        const oldest = buckets.keys().next().value;
        if (oldest !== undefined) buckets.delete(oldest);
      }
      buckets.set(key, { used: 1, resetAt: now + 60000 });
    }
  }
  return null;
}

const BODY_LIMIT = 4096;
const UPSTREAM_BODY_LIMIT = 128 * 1024;

class BodyLimitError extends Error {}

export function assertJsonPostRequest(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") throw new RequestError(403, "Use the SmogWise planner to generate a plan.");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new RequestError(415, "Send a JSON request.");
  }
  if (Number(request.headers.get("content-length")) > BODY_LIMIT) throw new RequestError(413, "The request is too large.");
}

export async function readJson(request: Request): Promise<unknown> {
  assertJsonPostRequest(request);
  if (!request.body) throw new RequestError(400, "The profile is missing.");
  try {
    return await readBoundedJson(request.body, BODY_LIMIT);
  } catch (error) {
    if (error instanceof BodyLimitError) throw new RequestError(413, "The request is too large.");
    throw new RequestError(400, "The profile contains invalid JSON.");
  }
}

export async function readUpstreamJson(response: Response): Promise<unknown> {
  if (!response.body) throw new Error("The upstream response has no JSON body");
  if (Number(response.headers.get("content-length")) > UPSTREAM_BODY_LIMIT) {
    void response.body.cancel().catch(() => undefined);
    throw new BodyLimitError("The upstream response is too large");
  }
  return readBoundedJson(response.body, UPSTREAM_BODY_LIMIT);
}

async function readBoundedJson(stream: ReadableStream<Uint8Array>, limit: number): Promise<unknown> {
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new BodyLimitError("The JSON body is too large");
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode()) as unknown;
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export class RequestError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}
