import { exchange } from '../../server/google';

export function POST(request: Request): Promise<Response> {
  return exchange(request);
}
