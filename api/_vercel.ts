// Vercel 関数の req / res の型。@vercel/node の型定義と同じ形を手元に置く。
// @vercel/node は型のためだけに入れていたが、開発時の依存に脆弱性が多いので外した（M4）。
import type { IncomingMessage, ServerResponse } from 'node:http';

export type VercelRequest = IncomingMessage & {
  query: Partial<Record<string, string | string[]>>;
  cookies: Partial<Record<string, string>>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
};

export type VercelResponse = ServerResponse & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  send: (body: any) => VercelResponse;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json: (jsonBody: any) => VercelResponse;
  status: (statusCode: number) => VercelResponse;
  redirect: (statusOrUrl: string | number, url?: string) => VercelResponse;
};
