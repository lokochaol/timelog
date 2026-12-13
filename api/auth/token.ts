import { refresh } from '../../server/google';

export function POST(request: Request): Promise<Response> {
  return refresh(request);
}
