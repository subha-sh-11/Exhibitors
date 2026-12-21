import { NextResponse, type NextRequest } from "next/server";

// The phone app's web preview runs on another port, so its calls are cross-site.
// Any site may call these routes: they only ever answer to a signed-in phone's
// token, never to a cookie, so a page can't borrow someone's sign-in.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

export function middleware(req: NextRequest) {
  if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers: CORS });
  const res = NextResponse.next();
  for (const [name, value] of Object.entries(CORS)) res.headers.set(name, value);
  return res;
}

export const config = { matcher: "/api/app/:path*" };
