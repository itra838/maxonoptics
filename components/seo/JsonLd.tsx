/** Structured data for search engines. Build it in lib/seo/schema.ts. */
export function JsonLd({ data }: { data: object | null }) {
  return data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}
