// @vitest-environment node

// HTTPの外形的な振る舞いを固定する回帰テスト。Honoやzodの更新で、ステータスや応答本文が変わらないことを確かめる。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from './index';
import { articleNotificationApp } from './article-notification';
import { toLambdaResponse, toRequest } from './lambda';
import { makeWorkerEnv, siteBaseURL } from './test-utils';

const sendEmail = vi.fn(async () => new Response(null, { status: 202 }));

beforeEach(() => {
  sendEmail.mockClear();
  vi.stubGlobal('fetch', sendEmail);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const submit = (body: string, contentType = 'application/json') =>
  app.fetch(new Request(`${siteBaseURL}/rpc/contact/submit`, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body
  }), makeWorkerEnv());

const validContact = { name: 'Alice', email: 'alice@example.com', text: 'Hello' };

describe('contact submission', () => {
  it('accepts a body that omits the optional imRobot flag', async () => {
    const response = await submit(JSON.stringify(validContact));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ errors: {} });
    expect(sendEmail).toHaveBeenCalledOnce();
  });

  it('rejects a body that does not match the schema with 400 and the failing field', async () => {
    const response = await submit(JSON.stringify({ name: 'Alice', email: 'alice@example.com' }));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ success: false, error: expect.anything() });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each([
    ['malformed JSON', '{', 'application/json'],
    ['a non-JSON content type', JSON.stringify(validContact), 'text/plain']
  ])('does not send email for %s', async (_label, body, contentType) => {
    const response = await submit(body, contentType);
    expect(response.ok).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe('routing', () => {
  it.each([
    ['GET', '/unknown'],
    ['GET', '/rpc/contact/submit'],
    ['PUT', '/healthz'],
    ['GET', '/healthz/extra']
  ])('returns 404 for %s %s', async (method, path) => {
    const response = await app.fetch(new Request(`${siteBaseURL}${path}`, { method }), makeWorkerEnv());
    expect(response.status).toBe(404);
  });

  it('keeps federation admin routes behind authentication before validating the body', async () => {
    const response = await articleNotificationApp.fetch(new Request(`${siteBaseURL}/rpc/federation-admin/publish-article-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    }), makeWorkerEnv());
    expect(response.status).toBe(401);
  });
});

describe('API Gateway round trip through Hono', () => {
  const event = (method: string, rawPath: string, body?: string) => ({
    rawPath,
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: Buffer.from(body).toString('base64'), isBase64Encoded: true }),
    requestContext: { domainName: 'blog.app.nagutabby.uk', http: { method } }
  });

  it('delivers a base64 encoded JSON body to the validator', async () => {
    const request = toRequest(event('POST', '/rpc/contact/submit', JSON.stringify(validContact)));
    const response = await toLambdaResponse(await app.fetch(request, makeWorkerEnv()));
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(JSON.parse(response.body)).toEqual({ errors: {} });
  });

  it('answers HEAD with the status and no body', async () => {
    const response = await toLambdaResponse(await app.fetch(toRequest(event('HEAD', '/healthz')), makeWorkerEnv()));
    expect(response.statusCode).toBe(200);
    expect(response.body).toBe('');
  });
});
