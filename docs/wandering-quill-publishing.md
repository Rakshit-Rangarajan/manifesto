# The Wandering Quill: daily publishing

The public `/blogs` reader and archive use the same published index. Publishing an issue does not trigger a portfolio redeployment.

## Storage contract

- Store the issue JSON as a raw public Cloudinary object at `wandering-quill/YYYY-MM-DD.json`. Use Asia/Kolkata to select the date. New issues use the ISO date string in the document; the two original human-readable dates are also accepted.
- The edition is `{"date":"YYYY-MM-DD","pages":[["Desk","Headline","First paragraph","Second paragraph",[["Source label","https://example.org/"]]]]}`. Desk names must be distinct. Source URLs must be HTTPS. Avoid sparse content, inaccurate publication dates, or unrelated imagery.
- Optional `media` can map a desk name to `{src,width,height,alt,caption,credit,source,license,licenseUrl}`; use a genuinely moving, relevant GIF/WebP from Wikimedia Commons or the existing Cloudinary account, and verify reuse rights and links before including it. If none is suitable, omit it.
- The index lives at `https://res.cloudinary.com/qib9rawb/raw/upload/v1/wandering-quill/index.json`. Its shape is `{"version":1,"editions":[{"date":"YYYY-MM-DD","url":"https://res.cloudinary.com/qib9rawb/raw/upload/v1234567890/wandering-quill/YYYY-MM-DD.json"}]}`. Include every previously published date. The reader derives its archive calendar from these dates.

## State-changing order

1. If the date is already present in the published archive, confirm the public issue loads, then stop. Do not overwrite a completed issue during routine daily runs.
2. Upload the dated issue and verify the returned versioned delivery URL is publicly readable and contains the expected date and complete source-attributed content.
3. Add exactly one entry for that date to the preceding complete index. Upload the index with overwrite and cache invalidation, then verify the returned versioned index and the stable delivery URL. Allow for CDN propagation. If verification fails, do not replace the archive with a partial list or label the public publication verified.
4. Back up the index plus the issue objects separately where practical. No bucket or CDN credentials belong in the site.

An invalid or unavailable index falls back to the browser's last readable index or the original Nov 26–27 records. A missing or invalid latest issue does not prevent the reader from attempting older editions. The public URLs, archive, and latest issue should all be checked together on release day.

Unit verification: `node --test tests/quill-editions.test.mjs`.
