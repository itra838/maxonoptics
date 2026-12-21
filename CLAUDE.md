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

## Reference Docs
- Read `docs/research/market-research.md` during Phase 1 (seed catalog & `optics.*` metafields), Phase 3 (PDP trust/compatibility modules & stock states), and Phase 5 (10-post MDX SEO roadmap & JSON-LD).

## Plugin & Workflow Discipline
- Keep `typescript-lsp` active across edits.
- Use `superpowers` for specs, plans, and logic/adapter/ephemeris verification.
- Use `impeccable`, `emil`, and `marketing-skills` for UI polish, motion, and CRO.
- Run `playwright`, `web-quality-skills`, and `owasp-security` as checkpoint/pre-launch passes rather than on every small edit.
- Note: `AGENTS.md` exists in the repo root; keep rules aligned and do not introduce conflicting instructions.
