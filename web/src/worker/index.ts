import { Hono } from 'hono';
import { handleActivityPubRequest } from './federation';
import { rpcRoutes } from './rpc';
import type { WorkerEnv } from './bindings';
import { D1BlogDatabase } from './db';
import { MemoryRateLimitStore } from './rate-limit';

const app = new Hono<{ Bindings: WorkerEnv }>();
// ローカル開発(wrangler)用。本番は lambda.ts が DynamoDB を使う
const localRateLimits = new MemoryRateLimitStore();

app.route('/rpc', rpcRoutes);
app.get('/healthz', (context) => context.text('ok'));

app.get('/.well-known/webfinger', (context) => handleActivityPubRequest(context.req.raw, context.env, context.req.path)
  .then((response) => response ?? context.notFound()));
app.get('/.well-known/nodeinfo', (context) => handleActivityPubRequest(context.req.raw, context.env, context.req.path)
  .then((response) => response ?? context.notFound()));
app.get('/nodeinfo/:version', (context) => handleActivityPubRequest(context.req.raw, context.env, context.req.path)
  .then((response) => response ?? context.notFound()));
app.get('/actor', (context) => handleActivityPubRequest(context.req.raw, context.env, context.req.path)
  .then((response) => response ?? context.notFound()));
app.get('/actor/followers', (context) => handleActivityPubRequest(context.req.raw, context.env, context.req.path)
  .then((response) => response ?? context.notFound()));
app.get('/actor/following', (context) => handleActivityPubRequest(context.req.raw, context.env, context.req.path)
  .then((response) => response ?? context.notFound()));
app.get('/actor/outbox', (context) => handleActivityPubRequest(context.req.raw, context.env, context.req.path)
  .then((response) => response ?? context.notFound()));
app.post('/actor/inbox', (context) => handleActivityPubRequest(context.req.raw, context.env, context.req.path)
  .then((response) => response ?? context.notFound()));
app.get('/api/articles/:name', (context) => handleActivityPubRequest(context.req.raw, context.env, context.req.path)
  .then((response) => response ?? context.notFound()));

app.onError((error, context) => {
  console.error(JSON.stringify({
    message: 'unhandled Worker request error',
    path: context.req.path,
    error: error.message
  }));
  return context.json({ error: 'Internal Server Error' }, 500);
});

export type AppType = typeof app;
export { app };

export default {
  async fetch(request: Request, bindings: Env, executionContext: ExecutionContext): Promise<Response> {
    return await app.fetch(request, {
      DB: new D1BlogDatabase(bindings.DB),
      RATE_LIMITS: localRateLimits,
      SITE_BASE_URL: bindings.SITE_BASE_URL,
      ACTOR_PUBLIC_KEY_PEM: bindings.ACTOR_PUBLIC_KEY_PEM,
      ACTOR_PRIVATE_KEY_PEM: bindings.ACTOR_PRIVATE_KEY_PEM,
      FEDERATION_ADMIN_TOKEN: bindings.FEDERATION_ADMIN_TOKEN,
      EMAIL_API_TOKEN: bindings.EMAIL_API_TOKEN,
      FROM_ADDRESS: bindings.FROM_ADDRESS,
      BCC_ADDRESS: bindings.BCC_ADDRESS
    } satisfies WorkerEnv, executionContext);
  }
};
