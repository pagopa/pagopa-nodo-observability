# Favicon design

## Goal

Add a recognizable browser favicon derived from the existing
`public/assets/payment-observability-logo.jpeg`. Use only the logo's arrow/arc
symbol so the mark remains distinguishable at small sizes.

## Design

- Add `public/favicon.svg` as a vector reconstruction of the symbol, using the
  blue sampled from the current logo and a transparent background.
- Generate `public/favicon.ico` from the SVG with 16, 32, and 48 px variants
  for browser and platform compatibility.
- Update `src/index.html` to declare the SVG favicon and ICO fallback.
- Do not add a dependency or alter the application UI.

The SVG is a reconstruction from the available raster logo, not an original
vector source. The ICO is generated from that SVG to keep the two favicon
formats visually consistent.

## Verification

- Confirm the SVG and ICO assets are valid and the ICO contains 16, 32, and
  48 px variants.
- Build the Angular app and verify its generated HTML and copied assets include
  both favicon references and files.
