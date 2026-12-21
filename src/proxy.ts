import { NextResponse, type NextRequest } from 'next/server';
import { PASSPHRASE_REQUIRED } from '@/lib/access-config.server';
import { checkFrequencyAccess, hasFrequencyAccess } from '@/lib/frequency-access.server';
import { checkRequestSecurity } from '@/lib/request-security';

export function proxy(request: NextRequest) {
  const denied = checkRequestSecurity(request);
  if (denied) return denied;
  const path = request.nextUrl.pathname;
  if (path === '/api/frequency' || path.startsWith('/api/frequency/')) {
    return checkFrequencyAccess(request) ?? NextResponse.next();
  }

  // Keep previously shared URLs, including saved attempts and filter queries.
  // Static assets such as /v1.1/flight.svg retain their original paths.
  if (path === '/v1.1' || /^\/v1\.1\/(?:$|(?:practice|favorites|history|settings|frequency|access)(?:\/|$))/.test(path)) {
    const target = request.nextUrl.clone();
    target.pathname = path.slice('/v1.1'.length) || '/';
    return NextResponse.redirect(target, 308);
  }

  const prefix = path.startsWith('/old/') ? '/old' : '';
  const tool = prefix + '/frequency';
  if (!PASSPHRASE_REQUIRED && path === prefix + '/access') {
    // Only carry filters from a previous frequency link, never a destination
    // supplied by a third party.
    const target = new URL(tool, request.url);
    const saved = request.nextUrl.searchParams.get('returnTo');
    if (saved && /^\/(?:(?:v1\.1|old)\/)?frequency\/?(?:[?#]|$)/.test(saved)) {
      const filters = new URL(saved, request.url);
      target.search = filters.search;
      target.hash = filters.hash;
    }
    return NextResponse.redirect(target);
  }
  if (!(path === tool || path.startsWith(tool + '/')) || hasFrequencyAccess(request)) return NextResponse.next();
  const target = new URL(prefix + '/access', request.url);
  target.searchParams.set('returnTo', path + request.nextUrl.search);
  const response = NextResponse.redirect(target);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
// Static bundles/images remain cacheable and do not spend a Proxy invocation.
export const config = {matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt).*)']};
