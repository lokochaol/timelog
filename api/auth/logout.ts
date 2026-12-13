import { logout } from '../../server/google';

export function POST(request: Request): Promise<Response> {
  return logout(request);
}
