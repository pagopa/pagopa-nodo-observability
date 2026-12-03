# Header logo update design

This design supersedes `2026-10-19-header-logo-design.md`.

Create an optimized derivative of the JPEG-encoded
`public/assets/Gemini_Generated_Image_ty6itkty6itkty6i.jpeg` at
`public/assets/payment-observability-logo.jpeg`, resized to 192px wide. The
source is 2752×1536; preserve its aspect ratio (the resized image is 192×107)
and keep the optimized asset below 50KB, giving a 2x asset for its 96px CSS
width. Preserve the supplied artwork's composition and lettering while
allowing resizing and compression to alter pixels. Make it the header's sole
brand mark, inside the existing dashboard link, removing the separate textual
“Osservabili PA” wordmark from the HTML and the separate product-image slot.
Give the image an empty `alt` attribute and preserve the link's existing
`aria-label="Osservabilità pagamenti, dashboard"` so the link keeps its
accessible name without duplicating it.

Preserve the image's aspect ratio and keep the logo visible at all widths,
including mobile, with `width: 96px`, `height: auto`, and `max-width: 100%` so
it fits without clipping or distortion. Update the app-shell test to assert the
asset source, empty `alt`, dashboard link and its accessible name, and absence
of separate visible HTML wordmark text.
After confirming no references remain, remove
`public/assets/payment-observability-logo.png` and its now-unused `.product`
styles. Verify the header at 375px and 1280px viewport widths.

The change is limited to the header asset, `src/app/app.html`,
`src/app/app.spec.ts`, and `src/styles.scss`. Keep the organization label,
timezone selector, operator, remaining navigation, live status, page title, and
footer unchanged.
