# Architectural motion

The approved baseline captures are in approved/. Compare motion-desktop.jpg and motion-mobile.jpg. render.jpg shows the four stages of the separate study. Run npm run build before npm test and node motion-check.cjs. The latter checks forward and reverse travel, WebGL loss, mobile and reduced motion in Edge using a software-capable context. It does not measure physical phone frame rates.

## Hero

The tower image is a demonstration generated with the built-in image tool. See hero-prompt.txt and public/tower.webp plus public/tower-sm.webp. The active hero uses this image, GSAP settling, pointer parallax and the existing scroll expansion. No surveyed building model was supplied.

To enable a real model, put a self-contained, approved GLB in public and set VITE_HERO_MODEL=./development.glb in .env.local. Rebuild and check the camera on desktop. The viewer is lazy and desktop only. Keep the poster aligned to that model and confirm correct orientation before publishing. Use metres, Y up, centred origin, applied transforms, facade toward +Z, PBR surfaces, baked occlusion and shadow detail, shared materials, repeated meshes and embedded WebP, JPEG or PNG textures up to 2048px. Target 5–10 MB and test on integrated graphics. Use plain GLB without external decoder requirements. No mobile model is requested. Keep building names, demonstration captions and disclosures accurate.

## Middle study

model.ts defines an independent illustrative massing study. It is not project documentation. Scene.tsx uses React Three Fiber on demand, shared geometry, clipping planes, a generated reflection environment and bounded pixel density. Motion.tsx drives it from native scroll. Desktop downloads an additional lazy JavaScript chunk of about 263 KB gzipped as the viewer approaches. Mobile and fallback use four WebP stills. Reduced motion shows the completed study.

To regenerate the stills after geometry changes, in PowerShell run $env:VITE_BAKE='1', then npm run build and node render.cjs. Remove-Item Env:VITE_BAKE and rerun npm run build for publication. Only the bake build preserves the drawing buffer. Serve dist over HTTP. Do not deploy a bake build.
