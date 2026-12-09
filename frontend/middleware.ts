import { NextResponse, type NextRequest } from "next/server"
import { resolveApiBaseUrl } from "@/lib/api/baseUrl"
import { buildProxyHeaders } from "@/lib/api/proxyHeaders"

export function middleware(request: NextRequest) {
  const origin = resolveApiBaseUrl(process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL)
  if (!origin.startsWith("http://") && !origin.startsWith("https://")) {
    console.error("API proxy target must be an absolute HTTP(S) URL. Check BACKEND_URL or NEXT_PUBLIC_API_URL.")
    return NextResponse.json(
      { error: { code: "PROXY_MISCONFIGURED", message: "The API proxy is misconfigured." } },
      { status: 502 },
    )
  }

  const destination = origin + request.nextUrl.pathname + request.nextUrl.search
  const headers = buildProxyHeaders(request.headers, process.env.PROXY_SHARED_SECRET)
  return NextResponse.rewrite(destination, { request: { headers } })
}

export const config = { matcher: "/api/v1/:path*" }
