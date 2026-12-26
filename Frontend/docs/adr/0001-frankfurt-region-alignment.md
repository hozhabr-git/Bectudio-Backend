# ADR 0001: Align server-side infrastructure in Frankfurt

- Status: Accepted
- Date: 2026-07-18

## Context

Bextudio serves customers in Dubai and Iran. The application performs frequent
server-side calls to Supabase for authentication, authorization, roadmap data,
documents, and signed URLs. Splitting Vercel Functions and Supabase across
regions would add network latency to those calls.

## Decision

- Run Vercel Functions in Frankfurt (`fra1`).
- Run Supabase PostgreSQL in Central EU, Frankfurt (`eu-central-1`).
- Keep Vercel's CDN and static assets globally distributed.
- Apply the same region pairing to preview/staging and production environments.
- Do not deploy Vercel Functions in Dubai while the database remains in
  Frankfurt.

## Consequences

Server-side compute and database traffic stay within the same metro region,
giving more predictable latency. Dubai users still receive static content from
Vercel's global edge network, while dynamic requests travel to Frankfurt.
