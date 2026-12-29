import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';

export interface RateLimitStore {
  /** `key` の回数が `limit` 未満なら1増やして true を返す。`expiresAt` はUNIX秒。 */
  hit(key: string, limit: number, expiresAt: number): Promise<boolean>;
}

const hourSeconds = 60 * 60;
const daySeconds = 24 * hourSeconds;

// 固定窓。日の区切りはUTC(日本時間の9時)
export const contactLimits = {
  perClient: { limit: 3, windowSeconds: hourSeconds },
  global: { limit: 20, windowSeconds: daySeconds }
} as const;

// 入力中のドメイン確認。送信の回数とは別に数える
export const domainCheckLimit = { limit: 30, windowSeconds: 10 * 60 } as const;

/** IPv6は端末ごとにアドレスを変えられるため、/64 のプレフィックスでまとめる */
export function clientNetwork(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const zeros = tail === undefined ? [] : Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0');
  return [...left, ...zeros, ...right].slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':');
}

// IPアドレスを復元できない形で保存する。用途を示す接頭辞で、秘密値をほかの用途と分ける
async function hashClient(ip: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(`contact-rate-limit:${clientNetwork(ip)}`));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

type ClientRequest = { clientIP: string; secret: string; now?: Date };

function hitWindow(
  store: RateLimitStore,
  prefix: string,
  { limit, windowSeconds }: { limit: number; windowSeconds: number },
  now: Date
): Promise<boolean> {
  const seconds = Math.floor(now.getTime() / 1000);
  const windowStart = seconds - (seconds % windowSeconds);
  return store.hit(`${prefix}#${windowStart}`, limit, windowStart + windowSeconds);
}

export async function allowContactSubmission(
  store: RateLimitStore,
  { clientIP, secret, now = new Date() }: ClientRequest
): Promise<boolean> {
  // 送信元の上限を先に調べる。超過した送信元が、全体の枠を消費しないようにするため
  const client = `client#${await hashClient(clientIP, secret)}`;
  if (!await hitWindow(store, client, contactLimits.perClient, now)) return false;
  return hitWindow(store, 'global', contactLimits.global, now);
}

export async function allowDomainCheck(
  store: RateLimitStore,
  { clientIP, secret, now = new Date() }: ClientRequest
): Promise<boolean> {
  return hitWindow(store, `check#${await hashClient(clientIP, secret)}`, domainCheckLimit, now);
}

export class DynamoRateLimitStore implements RateLimitStore {
  constructor(
    private readonly table: string,
    private readonly client: DynamoDBDocumentClient = DynamoDBDocumentClient.from(new DynamoDBClient({
      region: process.env.AWS_REGION ?? 'ap-northeast-1'
    }))
  ) {}

  async hit(key: string, limit: number, expiresAt: number): Promise<boolean> {
    try {
      await this.client.send(new UpdateCommand({
        TableName: this.table,
        Key: { key },
        UpdateExpression: 'SET expiresAt = :expiresAt ADD #count :one',
        ConditionExpression: 'attribute_not_exists(#count) OR #count < :limit',
        ExpressionAttributeNames: { '#count': 'count' },
        ExpressionAttributeValues: { ':one': 1, ':limit': limit, ':expiresAt': expiresAt }
      }));
      return true;
    } catch (error) {
      if (error instanceof Error && error.name === 'ConditionalCheckFailedException') return false;
      throw error;
    }
  }
}

export function createDynamoRateLimitStore(): DynamoRateLimitStore {
  const table = process.env.RATE_LIMIT_TABLE;
  if (!table) throw new Error('RATE_LIMIT_TABLE is required');
  return new DynamoRateLimitStore(table);
}

/** ローカル開発とテスト用。プロセス内にだけ保持する */
export class MemoryRateLimitStore implements RateLimitStore {
  private readonly counts = new Map<string, number>();

  async hit(key: string, limit: number): Promise<boolean> {
    const count = this.counts.get(key) ?? 0;
    if (count >= limit) return false;
    this.counts.set(key, count + 1);
    return true;
  }
}
