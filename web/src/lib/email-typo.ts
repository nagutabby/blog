// メールアドレスのドメインの打ち間違いを見つけて、修正候補を出す。
// 打ち間違いのドメインがメールを受け取れることもあるため、DNSでの確認とは別に調べる

/** 打ち間違いを直す候補にするドメイン。候補が複数あるときは、前にあるものを選ぶ */
export const suggestedDomains = [
  'gmail.com',
  'yahoo.co.jp', 'ymail.ne.jp', 'yahoo.com',
  'icloud.com',
  'outlook.com', 'outlook.jp', 'hotmail.com', 'hotmail.co.jp',
  'docomo.ne.jp', 'ezweb.ne.jp', 'softbank.ne.jp', 'i.softbank.jp'
] as const;

/** 正しいと扱うだけのドメイン。短いものが多く、候補にすると無関係なドメインまで指摘してしまう */
export const acceptedDomains = [
  'me.com', 'mac.com', 'au.com', 'aol.com', 'ymail.com', 'mail.com', 'live.com', 'live.jp', 'proton.me', 'protonmail.com'
] as const;

/** 思い込みで書きやすい、存在しない組み合わせ */
const commonMistakes: Record<string, string> = {
  'gmail.co.jp': 'gmail.com',
  'gmail.ne.jp': 'gmail.com',
  'yahoo.ne.jp': 'yahoo.co.jp',
  'icloud.co.jp': 'icloud.com'
};

const knownDomains = new Set<string>([...suggestedDomains, ...acceptedDomains]);

/** 1文字の抜け・余分・置き換え、または隣り合う2文字の入れ替えだけで一致するか */
function differsByOneEdit(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i]) i += 1;
  if (a.length !== b.length) {
    const [longer, shorter] = a.length > b.length ? [a, b] : [b, a];
    return longer.slice(i + 1) === shorter.slice(i);
  }
  if (a.slice(i + 1) === b.slice(i + 1)) return true;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}

/** 打ち間違いと思われるアドレスの修正候補。なければ空文字列 */
export function suggestEmail(email: string): string {
  const match = /^([^\s@]+)@([^\s@]+)$/.exec(email.trim());
  if (!match) return '';
  const local = match[1]!;
  const domain = match[2]!.toLowerCase();
  if (knownDomains.has(domain)) return '';
  const suggestion = commonMistakes[domain] ?? suggestedDomains.find((candidate) => differsByOneEdit(domain, candidate));
  return suggestion ? `${local}@${suggestion}` : '';
}
