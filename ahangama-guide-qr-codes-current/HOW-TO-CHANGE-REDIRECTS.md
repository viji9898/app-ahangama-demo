# How to change a QR code redirect

This folder is the **current** Physical Guide QR batch. It contains 12 QR
codes: the five advertiser codes, the five “Five Ways to Continue Your Sri
Lankan Story” routes, and two navigation codes.

The printed QR codes encode permanent URLs:

```
https://ahangama.com/go/<slug>
```

The printed URL never changes. To move a QR code to a new page, change only its
`destination`.

## Where the mappings live

| QR codes | Redirect mapping file |
|---|---|
| 5 advertiser codes + 5 route codes | `src/data/guideQrRedirectsTasklist.js` |
| Google Maps Location + Ahangama Guide Main Page | `src/data/guideQrRedirectsCurrent.js` |

Both files are looked up by the shared `getQrRedirect()` function in
`src/data/guideQrRedirects.js`. The original seven codes and the earlier 39
codes are in separate files and are not edited by this batch.

## The 12 codes in this folder

| QR name | Permanent URL | Current destination |
|---|---|---|
| Spice Trails – Official Booking Page | `https://ahangama.com/go/spice-trails-booking` | `https://bookdirect.prenohq.com/inst/#home?propertyId=323IjU7IqGlE7WYcTCbyDywODczMiI=&JDRN=Y` |
| Sawan – Petals Ahangama (Official Instagram) | `https://ahangama.com/go/sawan-petals-instagram` | `https://www.instagram.com/petals.ahangama/` |
| Villa Alba – Founder Story | `https://ahangama.com/go/villa-alba-founder-story` | `https://ahangama.com/villa-alba-a-boutique-hotel-with-a-commitment-to-those-who-built-it` |
| Spa Therapy – Official Instagram | `https://ahangama.com/go/spa-therapy-instagram` | `https://www.instagram.com/thespicetrail.ahangama/` |
| Transport – Enquiry / Booking Form | `https://ahangama.com/go/transport-google-form` | `/transport-rates` (provisional) |
| Route 1 | `https://ahangama.com/go/continue-route-1` | `https://ahangama.com/guide` (provisional) |
| Route 2 | `https://ahangama.com/go/continue-route-2` | `https://ahangama.com/guide` (provisional) |
| Route 3 | `https://ahangama.com/go/continue-route-3` | `https://ahangama.com/guide` (provisional) |
| Route 4 | `https://ahangama.com/go/continue-route-4` | `https://ahangama.com/guide` (provisional) |
| Route 5 | `https://ahangama.com/go/continue-route-5` | `https://ahangama.com/guide` (provisional) |
| Google Maps Location | `https://ahangama.com/go/google-maps-location` | `https://maps.app.goo.gl/Q2EBWkeL7B2VQGS26` |
| Ahangama Guide Main Page | `https://ahangama.com/go/guide-main-page` | `https://ahangama.com/guide` |

## Change an existing destination

1. Open the mapping file shown in the table above.
2. Find the entry by its `slug`.
3. Edit only the `destination` value.
4. Keep `slug`, `section`, `codeId` and `file` exactly as they are.
5. Run the checks below and rebuild.

For example, to move the Google Maps QR:

```js
destination: "https://maps.app.goo.gl/Q2EBWkeL7B2VQGS26",
```

## Provisional destinations

Six entries are provisional: `transport-google-form` and
`continue-route-1` … `continue-route-5`. They use safe, working fallbacks so no
printed QR code can 404. See `MISSING-DESTINATIONS.md` for what is still
needed.

## Artwork

- Every QR is black on white, error correction level H, with a four-module
  quiet zone.
- PNGs are 1200 × 1200 px; matching SVGs are included.
- The generator refuses to overwrite existing artwork:
  `node scripts/generate-guide-qr-codes-current.mjs`
- Decode check: `node scripts/verify-guide-qr-codes-current.mjs`
- Reference sheets: `node scripts/generate-qr-reference-sheet-current.mjs`

## Important

- Do not change a `slug`, `section` or `codeId` after the artwork is printed.
- Do not edit the original seven codes or the earlier 39 codes.
- Do not delete an entry that has been printed. Point its `destination`
  somewhere valid instead.
