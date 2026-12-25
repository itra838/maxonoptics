# CLAUDE.md - MaxonOptics

## Project Overview
Headless US telescope and astronomy e-commerce storefront (Next.js App Router, TypeScript, Tailwind, shadcn/ui) with a swappable commerce adapter, a `/tools/sky-planner` observatory web app, and a local MDX SEO blog.

## Brand, Market & Visual System
- Store name: MaxonOptics (USA / USD, free shipping threshold in env)
- Categories: Telescopes, Astrophotography, Mounts, Solar, Accessories
- Colors: Astronomic dark blue-black `#060913` (base), `#0C1324` (elevated), `#1A2540` (borders) paired with crisp light CRO retail surfaces `#FFFFFF` / `#F8FAFC`
- Sky Planner ("Maxon Sky Explorer"): dark observatory layout branded with the MAXON wordmark (public/brand). Night-Vision Red Mode was removed at the owner's request (2026-12-21)
- Typography: Technical sans + monospace (replace any Sera/Playfair Display preset defaults during UI build)

## Hard Architecture Rules
- UI components, `/tools/sky-planner`, and MDX embeds may ONLY import from `@/lib/commerce` - never directly from `data/catalog/*.json` or raw Shopify clients.
- `lib/commerce/types.ts` mirrors Shopify Storefront GraphQL shapes including variants, `optics` metafields, cart attributes, and `checkoutUrl`.
- Any edit to `types.ts` must update `lib/commerce/providers/local.ts`, `lib/commerce/providers/shopify.ts`, and `scripts/export-shopify-csv.ts` in lockstep.
- Default provider is `NEXT_PUBLIC_COMMERCE_PROVIDER=local` (JSON + `localStorage` cart). Launching on Shopify flips the env var to `shopify` and redirects checkout to hosted `checkoutUrl`.
- `_reference/warehouse-theme/` is a CRO/layout reference only - never copy Liquid templates or proprietary assets verbatim.

## Search Engines (keep in step with every feature)
- The site address and the Google verification code live only in `lib/seo/site.ts`. The sitemap, robots.txt, canonical links and share links all follow it.
- Every `page.tsx` exports its head tags through `pageMeta()` (tools: `toolMeta()`), and every route has a line in `PAGE_LISTING` in `lib/seo/meta.ts`. The sitemap then picks it up by itself; `npm test` fails when a page, a rule or a sharing picture is missing.
- After adding or retitling an article or tool, run `npx tsx scripts/build-share-images.tsx`.
- After a change to Sky Explorer, check its spec sheet (`lib/suite/spec-sheet.tsx`) and run `npx tsx scripts/build-spec-sheet.tsx`; if its screens changed, run `scripts/spec-sheet/shots.mjs` first.
- After a real change to an article's text, set `updated: "YYYY-MM-DD"` in its front matter. Not for typos: Google stops trusting dates that move without a reason.
- Store pages stay out of search while `isConceptStore()` is true and open up when the real products are switched on. Never put invented products, sample reviews, ratings or made-up stock in structured data (`lib/seo/schema.ts`).
- `app/sitemap.tsx` and `app/robots.tsx` must stay `.tsx`, or the Cloudflare build drops them.
- Before publishing, run `npx tsx scripts/check-seo.ts` on the finished build (add `out` for the Cloudflare one).

## Reference Docs
- Read `docs/research/market-research.md` during Phase 1 (seed catalog & `optics.*` metafields), Phase 3 (PDP trust/compatibility modules & stock states), and Phase 5 (10-post MDX SEO roadmap & JSON-LD).

## Plugin & Workflow Discipline
- Keep `typescript-lsp` active across edits.
- Use `superpowers` for specs, plans, and logic/adapter/ephemeris verification.
- Use `impeccable`, `emil`, and `marketing-skills` for UI polish, motion, and CRO.
- Run `playwright`, `web-quality-skills`, and `owasp-security` as checkpoint/pre-launch passes rather than on every small edit.
- Note: `AGENTS.md` exists in the repo root; keep rules aligned and do not introduce conflicting instructions.
