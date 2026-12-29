import { resolve4, resolve6, resolveMx } from 'node:dns/promises';

export interface MailResolver {
  resolveMx(domain: string): Promise<{ exchange: string }[]>;
  resolve4(domain: string): Promise<string[]>;
  resolve6(domain: string): Promise<string[]>;
}

const nodeResolver: MailResolver = { resolveMx, resolve4, resolve6 };
const timeoutMs = 2000;

const errorCode = (error: unknown) => (error as { code?: string } | null)?.code;
// レコードが無いと分かった場合のコード。それ以外(タイムアウトや障害)は判定できない
const isAbsent = (error: unknown) => ['ENOTFOUND', 'ENODATA'].includes(errorCode(error) ?? '');

async function lookup(domain: string, resolver: MailResolver): Promise<boolean | null> {
  try {
    const records = await resolver.resolveMx(domain);
    // null MX(RFC 7505)は、メールを受け取らないという宣言
    if (records.length) return records.some(({ exchange }) => exchange !== '' && exchange !== '.');
  } catch (error) {
    if (errorCode(error) === 'ENOTFOUND') return false;
    if (errorCode(error) !== 'ENODATA') return null;
  }

  // MXが無いドメインには、A/AAAAのアドレスに配送される(RFC 5321)
  const addresses = await Promise.allSettled([resolver.resolve4(domain), resolver.resolve6(domain)]);
  if (addresses.some((result) => result.status === 'fulfilled' && result.value.length > 0)) return true;
  return addresses.every((result) => result.status === 'fulfilled' || isAbsent(result.reason)) ? false : null;
}

/** ドメインがメールを受け取れるか。DNSの不調などで判定できないときは null */
export async function checkMailDomain(domain: string, resolver: MailResolver = nodeResolver): Promise<boolean | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); });
  try {
    return await Promise.race([lookup(domain, resolver), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
