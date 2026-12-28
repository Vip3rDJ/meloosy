# Meloosy — D1 connection update

This update connects the Cloudflare Worker to the existing D1 database using the `DB` binding and adds the first database migration.

## Files to upload
- `wrangler.jsonc` (replace the existing file)
- `src/index.js` (replace the existing file)
- `migrations/0001_initial_schema.sql` (new file)

After committing the files to GitHub, apply the migration once with:

```bash
npx wrangler d1 migrations apply meloosy-db --remote
```

Then deploy the Worker from the Cloudflare dashboard. The `/api/health` endpoint will report whether D1 is connected.

Do not put API tokens or passwords in this repository.
