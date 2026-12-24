# Gallery update

The previous From Vision to Living Spaces component and its styling and scroll timing are preserved. The new Selected views collection adapts the supplied native sticky-sheet animation into three cards: Architecture, Gardens and Interiors. Scroll down to see each card slide over the previous one. Category filters show only the chosen card, and every photograph opens the existing full-screen viewer. On narrow or short screens and when reduced motion is enabled, the cards follow ordinary document flow.

The repeated garden and interior essays are removed and their photos remain available in Selected views and the design study. The project feature and contact section are shorter. The virtual tour and other pages remain unchanged.

Run npm ci and npm run dev to open the project. Use /#/gallery. The included standalone AvaraStackGallery.html preview starts at Gallery. To rebuild it run node export-preview.mjs.

The supplied imagery and virtual tour are illustrative. Run npm run build before testing. Set BROWSER_PATH to a Chromium executable to run node gallery-test.cjs.
