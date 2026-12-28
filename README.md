# Avara Builders • Atelier

This is a static React and Vite project. Use Node 22.12+ or Node 24 and npm. The production site opens at Home. The separate standalone HTML review file opens at The Horizon. Close the tour to explore Properties and use Home to view the full site.

```sh
npm ci
npm run dev
```

To rebuild and review the production package, run these commands in the same folder.

```sh
npm run build
npm run preview
```

## Design

The design uses midnight blue, champagne and warm ivory with locally bundled Cormorant Garamond headings. Edit premium.css for the website and tour/journey.css for the interactive views. Header navigation, property filters, room comparisons and the contact flow use the same local sample data.


Only deploy the contents of dist to a static HTTP host. The site uses hash routing.

## Review

Run npm test after building with Microsoft Edge installed. This exercises the production preview at 11 widths with Playwright. Run node optional-check.cjs for an isolated Vite fixture with temporary plan tabs, contact actions and a sample file download. The WhatsApp navigation is intercepted. No live CRM integration is configured. Use node capture.cjs after for desktop and mobile page captures. Historical review screenshots and reference sheets remain in the original archive. The earlier check.cjs and review.cjs target the superseded interface.

## Publishing checklist

The brand, residential concepts and imagery are provisional. Replace with client-approved copy and images before publication. Built-in image generation prompts are in prompts.txt and studies.txt. public contains sky, room, garden, facade, walk and terrace WebP files and 820px variants with the -sm suffix. Use matching names and update descriptions in inventory.ts. Confirm brand, title, logo, favicon, privacy copy and disclosures.

In inventory.ts set contact.email or contact.whatsapp (international digits only, takes precedence), phone, address, map (directions URL), embed (approved map iframe URL) and socials. Without a recipient the form prepares a local draft. Verify the handoff on the actual sales accounts.

Populate projects with verified records and brochure paths. Add supplements by project ID with specifications (label/value pairs including configurations, areas and amenities), plans (floor or master plan labels mapped to image paths), progress, location and disclosure. Set project image selections in Gallery. Supply approved stats and milestones. Leadership, reviews, approvals and delivery history were not supplied. Keep these claims off the site until verified.


## Properties

Use #/properties and #/properties/:propertySlug. The three demonstration homes illustrate apartment concepts only. Replace inventory in inventory.ts with approved records before publishing. Each project ID resolves to its existing project record. Standalone properties can omit project and supply location, type and status directly. Keep construction status separate from availability. Enter area in square feet and supply only applicable verified specs. The first three featured homes appear on the homepage.

Use at least three distinct photo keys per record, with .webp, -sm.webp and -card.webp variants in public. The dining concept is public/dining.webp, created using the built-in image tool with property-prompt.txt. Floor plans take a label and image src. Add approved amenities, directions, map embed, tour, video, interactivePlan and brochure only when available. Update concept disclosures when replacing demonstration inventory. No enquiry is sent without a configured recipient.

After npm run build, run node property-test.cjs for the current sample data. Run node density-audit.cjs density-review for layout measurements in Edge. For 3D verification see MOTION.md.

## Virtual tour update

Open the site with npm ci and npm run dev, or run npm run preview to serve an existing dist build. Use the localhost URL printed by Vite. Publish the contents of dist on a static HTTP host.

- The homepage opens Properties directly with Find a home. The Horizon has a virtual tour and a photo tour. IndoHouse has a photo tour. The Meadows opens the plot viewer at #/tour/plots.
- Both Horizon cards on Home and Properties start at the tower selector. Choose a tower, floor and home. Shared flat URLs still open the selected plan.
- Start at #/tour/horizon. Click a building, then a floor band, then a home in the 3D plan. The matching buttons support touch and keyboards. The model supports rotation, zoom, camera reset and a 2D fallback. Select the balcony for an illustrative terrace image.
- A sample deep link is #/tour/horizon/B/8/2. Compare holds up to three choices in session storage. Share copies the current route, so share from a deployed website. Local file and localhost URLs only work on the same device.
- Schedule a visit carries the example unit into the existing contact draft. Add verified sales contact details in inventory.ts to enable the existing WhatsApp or email handoff. This form does not reserve a unit.

### Concept content and replacement

All exterior imagery under tour/ is generated for this demonstration. The sample is unrelated to MK One inventory. The tower view uses SVG selection areas over two WebP images. The 3D floor and unit views use a Three.js orthographic camera and instanced geometry. There is no third-party tour embed, live availability API, 360° interior capture or floor-specific view photography.

The three towers, thirteen selectable floors, four homes per floor, orientations, measurements and two mirrored layouts are illustrative and repeat across levels. Before publication obtain approved elevations, the master plan, floor-specific home schedules, dimensions and balcony views. Update tour/data.ts for tower shapes, facade pixel bands, routes and sample homes, tour/geometry.ts and tour/Plans.tsx for the actual layouts and selectable volumes, and tour/Tour.tsx for room dimensions, counts and view images. Update the home mapping in tour/Launch.tsx and inventory.ts together. Keep the concept disclosure until verified.

### Verification

After building, run node tour-test.cjs, node property-test.cjs and npm test. The suites default to Edge or accept BROWSER_PATH pointing to Chromium. The tour test uses local enquiry draft mode and should be run with the supplied sample data and no sales recipient.

## Horizon design update

The illustrated towers are direct selection targets. Click or tap a building, or tab to a tower and press Enter. The overview displays three unlabelled buildings. Floor selection shows only the chosen tower. Use the arrows or the Tower menu to switch, or go back to the overview. The single facade uses one shared concept design for all three towers. The selected tower ID determines the apartment code and enquiry details.

The Horizon tour styles are in tour/tour.css and tour/journey.css. The 3D floor finishes, lighting and furniture are generated locally with Three.js and canvas textures. Edit tour/geometry.ts for room fittings and tour/finishes.ts for materials, rugs and surface detail. The 2D view uses the same geometry with simplified finishes. These are illustrative cutaways with sample dimensions.

## Walkthrough and 360° tower view

Run `npm ci` and `npm run dev` from the extracted folder. Use the URL Vite prints and append `#/tour/horizon` for the tower selector, or `#/tour/horizon/B/8/1` to try a 2 BHK unit directly. The included dist folder is the production build and can be served over HTTP.

- Open **360° tower view** on the tower or floor screen. Drag to orbit, pinch or use the zoom controls, or choose **Auto orbit**. On the overview, select a building in the model to open its floor selector. The selected tower also has a separate orbit view.
- Select an apartment and choose **Walk through this home**. After the front door opens, the guided visit begins automatically. Choose a room or drag to take control. With reduced motion or Skip entry, select Guided walk to begin. Use Pause and Resume as needed.
- Drag to look around. Tap the floor, hold the on-screen walking button, or use W/A/S/D to move. Left and right arrows turn the camera. Close the viewer or press Escape to return.
- The interactive views require WebGL 2. Hardware acceleration is recommended. The original image selectors and 2D plans remain available without WebGL.

The 360° model uses the supplied elevation as a façade texture. Other elevations, the setting and the furnished interiors are illustrative. There are no measured scans or panoramic photographs of the built property. Use verified project assets before presenting these views as actual site conditions.

The viewer lives in tour/Visit.tsx. The exterior, home and movement logic are in tour/estate.ts, tour/home.ts and tour/route.ts. After changing a layout, run `node route-test.cjs` to check clearance and step continuity. After building, run `node tour-test.cjs` and `node visit-test.cjs` to check the tour in a browser. The browser tests use Edge by default or accept BROWSER_PATH.

## Movement and compass

- Choosing a floor animates the elevation towards that level. Choosing a home moves the 3D camera to the corresponding unit or frames the same area in 2D. The N/E/S/W compass rotates as you turn. North is the top of the unrotated plan. Apartment facing describes the direction looking out of the entrance. The visitor faces the opposite direction while walking in.
- The entrance animation starts in the corridor. The lever turns, the numbered apartment door swings inward and the camera moves through. Use Skip entry or the circular arrow beside Guided walk to replay. System reduced motion skips automatic arrival sequences. Drag, tap to walk, select a room, or use keyboard controls.
- The walkthrough uses locally rendered geometry, adaptive resolution and static shadow maps on accelerated graphics. Browser performance varies. Enable hardware acceleration for WebGL 2. The furnished 2D plans remain accessible without 3D support.
- The compass is relative to the sample design. Replace the concept orientation with the survey bearing and verify entrance directions per unit before external use. The interior is a model and the exterior is a visualisation. Neither is evidence of an existing building or view. The sample inventory includes north- and south-facing entrances.
- Run node journey-test.cjs after building for a north-facing apartment, entrance replay, skip, compass rotation and return. Use node route-test.cjs for navigation clearance and node visit-test.cjs for touch controls. The default test browser is Microsoft Edge. Set BROWSER_PATH to a local Chromium executable if needed.

## Continuous arrival

The tour starts with all three buildings and isolates the selected tower. The floor selector prepares the floor view while you look at the elevation. After selecting a level, the view moves directly into the measured band and blends into the rendered plan. Selecting an apartment projects its centre from the current camera and frames it while the destination becomes visible. The new canvas stays mounted after navigation. The exterior is still an illustrated elevation. The transition to the cutaway uses aligned layers and a crossfade.

The first-person tour uses room-to-room navigation with turns, pauses and doors that swing open as you approach. Skip entry or turn on reduced motion for manual exploration. The compass shows design orientation. Dwell and turn timing are in tour/Visit.tsx, the doors are in tour/RoomDoors.ts and material generation is in tour/finishes.ts. Run node continuity-test.cjs after building to check canvas retention and the guided handoff in A–801. The standalone demo opens the gallery. See GALLERY-UPDATE.md for the tour path.
To generate a fresh standalone preview from the project root after npm ci, run node export-preview.mjs. This writes AvaraStackGallery.html in the same folder.

## Satellite map (plot view)

The Aerial view of #/tour/plots is a Leaflet map with free tiles and no API key: Esri World Imagery for satellite (with place labels) and OpenStreetMap for Streets. Plot polygons are georeferenced in plots/geo.ts (reference pin, metres per pixel, rotation, ~100 km zoom-out limit, max zoom). The current placement is illustrative, not surveyed. Keep the on-map tile attributions. Esri imagery and the OSM tile servers have usage policies; for heavy production traffic use a licensed or self-hosted tile provider and change the URLs in plots/SatelliteMap.tsx.

The plot view has four views: Aerial (original plate), 2D plan, 3D orbit and Satellite (the map above). To place the layout accurately on the real land, open the Satellite view in development (or add "align" to the URL), choose Align layout, click the map to set the centre, nudge, rotate and scale it, then copy the printed values into `defaults` in plots/geo.ts.

## CRM (leads, pipeline, inventory, bookings)

An admin CRM lives at `#/crm` with an Express API in `server/` and PostgreSQL storage (Neon).

1. Copy `server/.env.example` to `.env` in the project root and set `DATABASE_URL` (your Neon *pooled* connection string), `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Without `DATABASE_URL`, outside production, an embedded local database in `server/.data` is used so you can try it first.
2. `npm run db:migrate` creates the tables, pipeline stages, the 32-plot inventory (from `plots/data.ts`) and the first admin. It is safe to run again.
3. `npm run server` starts the API on port 4000, and `npm run dev` serves the site; Vite proxies `/api` to the API. Open http://localhost:5173/#/crm and sign in.
4. Optional: `npm run db:demo` adds 25 fake sample leads (it refuses to touch Neon unless `CRM_ALLOW_DEMO=1`).

Roles: admin (everything), manager (all leads, inventory prices, exports, imports, cancellations), sales (only their own leads, tasks and visits). Website enquiries can be sent to `POST /api/public/enquiries` (`name`, `phone` or `email`, optional `message`, `block`, `plot`; rate-limited, with a honeypot field `company` that must stay empty) and become auto-assigned leads. For production run `NODE_ENV=production` with `DATABASE_URL` and `JWT_SECRET` set; put the API behind HTTPS on the same domain as the site, or set `CORS_ORIGIN`.

## Assistant (floating chat, every page)

A WhatsApp / Meta-AI-style assistant sits on every page of the site, the tours and the CRM (`assistant/`).
It needs **no API keys, no paid service and no external AI**: understanding is a built-in rule engine that runs in the browser.

- `assistant/nlp.ts` – normalises text and extracts entities (block, tower, floor, plot code, dates, names, phone).
- `assistant/registry.ts` – the **action registry**. Every capability is one entry: how to recognise it, what it needs (sign-in / permission / owner) and what it does. Navigation actions go through the router; look-ups call the existing API; writes (create lead, add follow-up, complete follow-up) run only after an explicit **Yes** and call the same API the forms use, so server validation and permissions apply. Deleting, booking and changing payments are never done from chat – the assistant offers (after confirmation) to open the proper module.
- `assistant/Assistant.tsx` + `assistant.css` – the chat surface (full screen on phones, keyboard accessible: `Alt+/` toggles, `Esc` closes).
- `assistant/speech.ts` – voice input through the browser's built-in Speech Recognition (hidden where unsupported).
- `assistant/llm.ts` – **optional** local LLM via Ollama. Off by default. In the chat type `use ollama http://localhost:11434 llama3.2` to enable (stored in `localStorage`) and `disable local ai` to turn it off. It is asked only when the rules don't understand a sentence, and it can only choose a registered action, which still passes the permission and confirmation checks.

To add a capability, add one `add({...})` entry to `registry.ts`.
