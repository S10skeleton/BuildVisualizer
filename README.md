# Build Visualizer · 3D Offroad

Shows a customer what their vehicle will look like with a real parts list on it, then prints a quote.

1. **Customer & vehicle**, 2. **Photos** (front 3/4, side, rear 3/4), 3. **Parts** from the shop catalog,
4. **Render** in passes (stance → front end → sides & rear → top), pick the best version of each, approve,
5. **Quote**: before/after, parts table, labor, total, fine print. Print or save as PDF.

## Parts Picker (shop hardware)

Techs log the hardware they used on an RO (butt connectors, Deutsch, wire…) and send it to the advisor.
It used to be its own app (S10skeleton/PartsPicker); it now lives here under the same sign-in.

- **Who sees what:** staff roles are `tech`, `advisor`, `admin`. A tech signs in and gets only the picker
  (full screen, phone-sized). Advisors and admins get builds plus **Shop Parts** (send history; admins also edit
  parts, sets, drawers, tech names and where lists are emailed). Techs can't open builds or spend render credit.
- **Shared tablet:** sign it in as one tech account; "who's working?" lists the names under Shop Parts → Tech names.
- **Data:** `bv_hw_*` tables and `bv_pick_lists` (`supabase/migrations/20261207002000_parts_picker.sql`), seeded from
  `supabase/seed/parts.csv` + `kits.json` by `npm run data` (writes `supabase/seed/hardware.sql` and the offline copy
  in `src/picker/data/catalog.json`). Part photos go in the public `bv-hw-images` bucket.
- **Sending:** `netlify/functions/pick-send` saves the list through the database (which looks up every part itself),
  then emails it with Resend when `RESEND_API_KEY` is set and Shop Parts → Email is filled in. Without those, lists
  still land in Send history.
- **Voice:** `netlify/functions/pick-voice` matches speech to the catalog with Claude when `ANTHROPIC_API_KEY` is set
  (model `claude-opus-5-5`, override with `ANTHROPIC_MODEL`); otherwise the built-in offline matcher runs on the phone.
- The aftermarket catalog for builds (`bv_parts`) is separate on purpose: different data (brands, prices, fitment, photos)
  and it will be fed by vendor data later.

## VIN, fitment and templates

- **VIN:** on Customer & vehicle, type the VIN (or, on Android Chrome, photograph the door-sticker barcode) and press
  Decode. `netlify/functions/vin-decode` asks NHTSA's free vPIC service, fills year/make/model/trim and picks the
  platform (`shared/vehicles.js`), which filters the parts list. The quote prints the VIN.
- **Platforms:** JL/JK 2- and 4-door, Gladiator, Bronco 2/4-door, Tacoma and 4Runner gens, plus "Other". Parts list the
  platforms they fit and can have a model-year range.
- **Fitment check** (`shared/fitment.js`): rules of thumb shown on the Parts step and above the quote, never printed:
  tire size vs lift (trim-aware), tire rim vs wheel size, winch vs winch-ready bumper, parts that need another part
  (e.g. a lift with no shocks), two parts of a one-per-build type, wrong vehicle/year, and re-gear / spare tips.
- **Add a part** (Catalog → + ADD PART) is a guided 7-step flow that won't save without a part number, product photo,
  price, labor, fitment and an install description (`shared/partRules.js`). The catalog shows what older parts are missing.
- **Templates:** saved packages (`bv_templates`, `supabase/migrations/20261207010000_templates_fitment.sql`). Start a new
  build from one on the Builds page, add one to a build or save the current build as one on the Parts step, and
  rename/delete them at the bottom of Catalog.

## How rendering works

- The browser builds a prompt per pass (`shared/pipeline.js`) from the parts' specs and product photos.
- Two render services: **Google Gemini** direct (Nano Banana, key `GEMINI_API_KEY`) and **fal.ai** (key `FAL_KEY`).
  Settings > Render service picks one; the default, Automatic, uses Gemini whenever its key is set.
- `netlify/functions/render-submit` and `render-status` take the job. fal.ai jobs go to the fal.ai queue. Gemini jobs
  are saved in Netlify Blobs and run by `gemini-run-background` (Gemini can take longer than a normal function may
  run), which calls Google's Interactions API and falls back to `generateContent` if that refuses the request shape.
  Keys stay on the server, and the server only spends credit for signed-in advisors and admins.
- Models are listed in `shared/models.js`. Switch in Settings; if a provider renames a model, override it in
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

1. Google (default): in Google AI Studio (aistudio.google.com) create an API key, then set up billing for its
   Google Cloud project (the image models have no free tier). In Netlify: Site configuration → Environment
   variables, add `GEMINI_API_KEY`. Redeploy.
2. Or fal.ai: create an account, add credit, create an API key, and add it in Netlify as `FAL_KEY`. Redeploy.
3. Renders only run for signed-in staff; the render functions check the sign-in with Supabase before spending credit.
   (Demo-mode deployments use a shared `APP_PASSCODE` instead.)

Cost is about $0.03–$0.13 per image depending on the model (Nano Banana 2.1 on Google: about $0.05 at 2K). A full build (3 photos × 4 passes × 2 versions)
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
npx netlify dev # app + render functions locally (needs GEMINI_API_KEY or FAL_KEY in .env)
```
