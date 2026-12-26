# Environment matrix

| Environment | Vercel Functions | Supabase PostgreSQL | Status |
| --- | --- | --- | --- |
| Local development | Frankfurt (`fra1`) when deployed for preview | Central EU, Frankfurt (`eu-central-1`) | Region policy |
| Preview / staging | Frankfurt (`fra1`) | Central EU, Frankfurt (`eu-central-1`) | Required for every environment |
| Production | Frankfurt (`fra1`) | Central EU, Frankfurt (`eu-central-1`) | Active on Vercel and Supabase |

Vercel's CDN and static assets remain globally distributed. The entries above
apply to server-side functions and database resources.
