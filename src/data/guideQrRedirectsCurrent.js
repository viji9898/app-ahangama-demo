/**
 * guideQrRedirectsCurrent.js
 *
 * Additional navigation QR codes added to the current Physical Guide batch
 * (December 2026). These two codes are printed alongside the existing
 * advertiser and "Five Ways" codes in `ahangama-guide-qr-codes-current/`.
 *
 * Every QR code encodes a permanent URL:
 *   https://ahangama.com/go/{slug}
 *
 * Both destinations are confirmed and verified.
 *
 * To change a destination, edit only `destination`. Never change `slug`,
 * `section` or `codeId` after the artwork has been printed.
 */

/**
 * @typedef {Object} CurrentQrRedirect
 * @property {string} slug
 * @property {string} section
 * @property {string} codeId
 * @property {string} label
 * @property {string} group
 * @property {string} file
 * @property {string} destination
 * @property {string} plannedDestination
 * @property {"confirmed"|"provisional"} status
 * @property {string} cta
 */

/** @type {CurrentQrRedirect[]} */
export const GUIDE_QR_REDIRECTS_CURRENT = [
  { slug: "google-maps-location", section: "google_maps_location", codeId: "qr_google_maps_location", label: "Google Maps Location", group: "Essentials", file: "QR-Google-Maps-Location", destination: "https://maps.app.goo.gl/Q2EBWkeL7B2VQGS26", plannedDestination: "https://maps.app.goo.gl/Q2EBWkeL7B2VQGS26", status: "confirmed", cta: "Open in Google Maps" },
  { slug: "guide-main-page", section: "guide_main_page", codeId: "qr_guide_main_page", label: "Ahangama Guide Main Page", group: "Essentials", file: "QR-Guide-Main-Page", destination: "https://ahangama.com/guide", plannedDestination: "https://ahangama.com/guide", status: "confirmed", cta: "Open the guide" },
];

/**
 * Returns the redirect config for a current-batch /go/ slug, or null if not
 * found.
 * @param {string} slug
 */
export function getCurrentQrRedirect(slug) {
  return (
    GUIDE_QR_REDIRECTS_CURRENT.find((entry) => entry.slug === slug) ?? null
  );
}
