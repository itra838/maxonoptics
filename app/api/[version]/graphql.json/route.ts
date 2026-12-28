// POST /api/<version>/graphql.json
// The address Shopify's scripts and the cart use on this site. See lib/commerce/shopify-proxy.ts.
import { storefrontProxy } from '@/lib/commerce'

export async function POST(request: Request, { params }: { params: Promise<{ version: string }> }) {
  return storefrontProxy(request, (await params).version)
}
