# Lumora Platform (MVP)

The production platform lives alongside the static prototype (repo root, served by GitHub Pages).

```
packages/shared   Domain types, fee + status rules, Cognito auth client, typed API client (used everywhere)
services/api      Hono API → AWS Lambda; DynamoDB single-table repo + in-memory repo for local dev/tests
infra             AWS CDK stack (eu-west-2)
apps/web          Next.js static site → S3 + CloudFront
apps/mobile       Expo (React Native) app for iOS and Android
```

## Architecture

| Concern | AWS service |
|---|---|
| Sign-in | Cognito user pool (email + password, email verification) |
| API | API Gateway HTTP API → one Lambda (Node 22, arm64). Public: `GET /creators`, `/creators/{id}`. Everything else needs a Cognito ID token (JWT authorizer). |
| Data | DynamoDB on-demand single table + `gsi1`, point-in-time recovery |
| Web hosting | S3 (private) + CloudFront (OAC, security headers); runtime `config.json` written at deploy |
| Maps | Amazon Location Service API key (web map); native maps on mobile |

MVP features: creator search (city, role, text), creator profiles, crews of up to 5, booking requests, crew accept/decline,
status lifecycle (Requested → Booked → En route → Shooting → Editing → Delivered, client cancel), live location sharing,
booking chat, two-way ratings, creator profiles you can create yourself, and the 12% / 9% / first-3-free fee calculator.

Not in this release: payments/escrow (Stripe Connect), AI Studio, Brand Lab, gear library, push notifications,
WebSocket real-time (the apps poll every 4–5 s), media galleries.

## Run locally (no AWS needed)

```bash
npm install
npm run dev:api      # in-memory API on :8787, seeded from js/seed-data.js
npm run dev:web      # http://localhost:3000 — "local dev" sign-in accepts any email/password
npm run dev:mobile   # Expo; press i / a for a simulator
npm test             # shared rules + full booking lifecycle API tests
```

Use two emails to try both sides: sign in as one, create a creator profile under **Account**, then sign in as the
other and book that creator. Seeded demo creators with "Instant confirm" accept automatically; the others have no
owner account, so their requests stay *Requested*.

Creator verification is reviewed at `/admin/verifications`. Locally, sign in as `admin@lumora.dev` (override with
`DEV_ADMIN_EMAIL`, comma-separated). In AWS, add the reviewer to the Cognito `admins` group, then have them sign in again:

```bash
aws cognito-idp admin-add-user-to-group --profile lumora-admin --user-pool-id <UserPoolId> --username <email> --group-name admins
```

## Deploy to AWS (eu-west-2)

Prerequisites: AWS CLI v2 signed in to your account (`aws configure sso` or `aws configure`), Node 22+.

```bash
export AWS_REGION=eu-west-2 CDK_DEFAULT_REGION=eu-west-2
npm run bootstrap -w @lumora/infra   # once per account/region
npm run deploy                       # builds web, deploys stack, writes apps/mobile/.env
TABLE_NAME=<TableName output> npm run seed   # optional: load the demo creators
```

`npm run deploy` prints `WebUrl` (CloudFront). Use `-c stage=prod` for a production stack (retains data, deletion protection).

## Mobile builds

After deploying, `apps/mobile/.env` points the app at AWS. Build with EAS (cloud builds, no Xcode needed):

```bash
cd apps/mobile && npx eas-cli build --platform all
```

Android maps need a Google Maps API key in `app.json` (`android.config.googleMaps.apiKey`) before a store build.
