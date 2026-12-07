# Build Visualizer · 3D Offroad

Shows a customer what their vehicle will look like with a real parts list on it, then prints a quote.

1. **Customer & vehicle**, 2. **Photos** (front 3/4, side, rear 3/4), 3. **Parts** from the shop catalog,
4. **Render** in passes (stance → front end → sides & rear → top), pick the best version of each, approve,
5. **Quote**: before/after, parts table, labor, total, fine print. Print or save as PDF.

## How rendering works

- The browser builds a prompt per pass (`shared/pipeline.js`) from the parts' specs and product photos.
- `netlify/functions/render-submit` and `render-status` forward the job to the fal.ai queue. The fal.ai key
  stays on the server, and the server only spends credit when the request carries the shop passcode.
- Models are listed in `shared/models.js`. Switch in Settings; if fal.ai renames an endpoint, override it in
  Settings > Advanced.
- With no key (or locally with `npm run dev`), renders fall back to **demo renders**: stamped copies of the
  photo, so the whole flow can be shown without spending anything.

## Sign-in and data

Staff sign in with Supabase Auth (project "Build Visualizer"). Access is invite-only: the first account ever
created becomes the admin; after that, an admin invites emails under **Staff**, and only those accounts can see
anything. Builds, the catalog and settings live in Supabase tables (`supabase/migrations/`), and photos and renders
in the private `bv-media` bucket under content-hash names, shown through signed links.

`shared/config.js` holds the project URL and publishable key. Build with `VITE_SUPABASE_URL=` and
`VITE_SUPABASE_KEY=` set empty to get the old demo mode, which keeps everything in the browser.

## Turn on real renders

1. Create a fal.ai account, add credit, and create an API key.
2. In Netlify: Site configuration → Environment variables, add `FAL_KEY`. Redeploy.
3. Renders only run for signed-in staff; the render functions check the sign-in with Supabase before spending credit.
   (Demo-mode deployments use a shared `APP_PASSCODE` instead.)

Cost is about $0.03–$0.08 per image depending on the model. A full build (3 photos × 4 passes × 2 versions)
is about 24 images.

## Catalog

The seed catalog (`src/data/seedCatalog.js`) loads the first time an admin opens the app: 9 real parts for a 2018+
Jeep Wrangler JL Unlimited. Prices are retail listings checked Dec 2026 (link on each part) and labor hours are rough
guesses: replace both with the shop's numbers. Product photos are empty on purpose; upload the shop's dealer or
licensed images in Catalog.

## Develop

```
npm install
npm run dev     # app with demo renders
npm test        # prompt builder + render server tests
npx netlify dev # app + render functions locally (needs FAL_KEY in .env)
```
