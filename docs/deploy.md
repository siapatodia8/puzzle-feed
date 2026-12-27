# Hosting

The hosted app is one Vercel project with two services: `web` (Next.js) and `api` (FastAPI). The database is Supabase
Postgres. The site is private to its owner. Local development stays on SQLite and needs none of this.
Plans: docs/superpowers/plans/2026-12-27-vercel.md and 2026-12-27-supabase.md.

## How requests travel
`vercel.json` holds all of it. Vercel Services is in Beta.
- `/api/*` goes to `api`. Everything else goes to `web`. The first matching rewrite wins, so the order matters.
- FastAPI routes have no `/api` prefix. The `request.path` transform in the `api` service removes it.
- The localhost rewrite in `web/next.config.ts` is for local dev only. On Vercel, `/api/*` never reaches `web`.
- Functions run in `iad1`, close to the database in `us-east-1`.

## Settings outside the repo
- **Vercel Authentication: All Deployments.** This keeps the site private. The default, Standard Protection, leaves the
  production address open to anyone.
- **`DATABASE_URL`:** a secret, Production only. It is the transaction pooler URL (port 6543).
- Both database URLs are in `api/.env.supabase` on the owner's laptop. Git ignores that file. Never commit or paste them:
  this repo is public.

## Deploy
Merging to `main` deploys to production. Other branches never deploy (`git.deploymentEnabled`).
**Vercel does not wait for CI**, so check that CI is green before merging.

If the PR has a database migration, migrate **before** merging. The hosted app never migrates on its own.
1. The live code keeps running on the new tables until the merge deploys. Make sure it can.
2. From `api/`, on the PR's branch, use the session pooler URL (port 5432). `read -rs` keeps it off the screen and out
   of shell history:
   ```
   read -rs DATABASE_URL && export DATABASE_URL    # paste the URL, press Enter
   uv run python -m scripts.migrate
   unset DATABASE_URL
   ```
3. Merge. Then open the site and play a card.

## Roll back
1. In the Vercel project, open the production deployment and choose **Instant Rollback**. The Hobby plan can only go back
   to the deployment just before the current one.
2. A rollback does not touch the database. If the bad deploy came with a migration, check that the older code works with
   the new tables.
3. After a rollback, new merges to `main` **do not go live**. Fix `main`, then promote the new deployment to undo this.

A rollback also brings back the old environment variables. Don't roll back past a password change.

## Change the database password
1. Reset it in the Supabase dashboard (database settings). The site stops working until step 3 is done.
2. Update both URLs in `api/.env.supabase`. Special characters in the password must be percent-encoded.
3. Update `DATABASE_URL` in the Vercel project, then redeploy `main`. A changed variable only reaches new deployments.

## Wake a paused database
Free Supabase projects pause after about a week of little activity. The pages still open, but the feed can't load.
Open the project in the Supabase dashboard and restore it. Wait until it is ready, then reload the site.

## Check vercel.json locally
`vercel dev --local` runs both services through `vercel.json`. It needs no login or linked project.
```
DATABASE_URL=sqlite:////tmp/puzzle-check.db vercel dev --local --listen 127.0.0.1:3417
```
Open http://127.0.0.1:3417 and http://127.0.0.1:3417/api/health. Delete the database file afterwards.
This does not test regions, login protection, branch rules or Postgres. Check those on the live site.
