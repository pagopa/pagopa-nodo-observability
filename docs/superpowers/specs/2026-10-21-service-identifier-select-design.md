# Service identifier filter select

## Goal

Replace the free-text `serviceIdentifier` filter with a select on both the
overview and payments pages. The options must come from
`GET /api/serviceIdentifiers`.

## Data flow

The API layer fetches the existing `GET /api/catalog` response and the JSON
string array from `GET /api/serviceIdentifiers`, then composes one typed
catalog value whose `serviceIdentifiers` property is the endpoint array. Other
catalog properties remain unchanged. Both pages use the composed
`serviceIdentifiers` list; the existing empty value continues to mean “Tutti”
and filter changes continue to update the URL query parameter.

Each page manages its own loading and error state. The page shows an explicit
loading state while the catalog is loading. If either request fails, the select
stays disabled and the page shows an accessible error with a retry action. Retry
reissues both GET requests and preserves the current URL filter; failure must
not be silently treated as an empty list. While a retry is in flight, disable
the retry action. A successful empty array leaves the select enabled with only
the “Tutti” option when no URL filter is active. If the current URL filter is
absent from the returned array, including when that array is empty, keep it
selected and add it as an option marked “non presente nell’elenco” so the active
filter remains visible and can be cleared normally. Treat the two requests as
one load and start them in parallel: publish the composed catalog only after
both succeed, and discard a partial success if either fails, unsubscribing the
other request. Retry is available only after a failed load, before options are
available; another failure leaves the select disabled and the error visible.

## Integration

Add typed API models and a method to compose the two GET responses. Update the
mock server and its tests to serve the string array from `/api/serviceIdentifiers`
under the same authentication and error behavior as `/api/catalog`. Add the new
endpoint to the OpenAPI contract with a `200` response of `application/json`
whose schema is an array of strings. Apply the document's `demoBearer` security
requirement and reference the same `400`, `401`, `403`, and `500` response
schemas as the catalog operation. Keep the existing catalog endpoint and its
other fields unchanged.

## Verification

Cover the response composition and endpoint URL in API tests. On both pages,
test populated options, an empty response with no active filter and only
“Tutti”, a URL selection missing from a non-empty response, and an active URL
selection retained as an obsolete option when the response is empty. Test
loading and error states, and retry (including disabling retry while requests
are in flight and preserving the URL filter). Test catalog-request failure and
service-identifiers-request failure independently, including successful retry
after each. Assert in mock tests that the endpoint enforces authentication and
returns the catalog-equivalent error responses. Run focused frontend tests and
mock contract tests, then lint/build as appropriate.
