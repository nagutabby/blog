import { hc } from 'hono/client';
import type { RpcAppType } from '../../worker/rpc';

const client = hc<RpcAppType>('/rpc');

export function createBackendClient() {
  return {
    /** 判定できないとき(APIの失敗を含む)は null、回数の上限を超えたときは 'rate-limited' */
    checkEmailDomain: async (domain: string): Promise<boolean | null | 'rate-limited'> => {
      try {
        const response = await client.contact['check-domain'].$post({ json: { domain } });
        if (response.status === 429) return 'rate-limited';
        if (!response.ok) return null;
        const body = await response.json();
        return 'deliverable' in body ? body.deliverable : null;
      } catch {
        return null;
      }
    },
    submitContact: async (message: { name: string; email: string; text: string; imRobot: boolean }) => {
      const response = await client.contact.submit.$post({ json: message });
      if (response.status === 429) return 'rate-limited' as const;
      if (!response.ok) throw new Error('Contact submission failed');
      return response.json();
    }
  };
}
