# Blood report frontend

Run `npm install` and `npm run dev` in this directory. The `/upload` page reads PDF text, photos, and text files in the browser and asks the user to review the results. Confirmed values and blood-model output are saved in browser localStorage; original files are saved in IndexedDB and can be downloaded or deleted from the dashboard. Scanned PDF pages and photos use on-device OCR; the OCR worker and language data are downloaded on first use. The report file itself is not uploaded by this flow.

PDF layouts and OCR vary, so reading is not guaranteed to find all results. If an image page cannot be processed, the page displays a warning. Review all results and enter missing values manually. A value with an unrecognized unit must be confirmed before saving. Results without a verified report range have no range status until a range is entered. Password-protected PDFs must be unlocked first.

Run `npm run test:reader` for the PDF text grouping and parser checks. This is an unvalidated demo and is not medical advice or a clinical decision tool.

The dashboard charts up to five confirmed, comparable results for the selected marker, using the latest report’s printed range when available. Chart points open their source reports. Values remain in browser storage; the chart does not call the research-model API. Run `npm run test:trend` for trend selection and reference-range checks.

To experiment with synthetic reports, select a report on `/dashboard` and choose **Run research models**. The Next.js server forwards supported confirmed values and demographics to the model API when Run is pressed; the report file and name are not sent. The frontend proxy defaults to a local API at `http://127.0.0.1:8000`.

For the hosted demo, set the server-side Vercel environment variables `HEALTHCHAIN_API_URL=https://homolens.onrender.com` and `HEALTHCHAIN_API_TOKEN` to the same token configured in Render, then redeploy. Do not use a `NEXT_PUBLIC_` prefix for the token. The proxy and shared token do not provide user authentication or rate limiting: use synthetic data only. This research prototype is not validated for medical decisions. Model inputs and predictions may pass through the frontend and model hosting providers; the interface displays this before submission.

The X-ray analysis page stores completed analyses, source images, and any retrieved visualization in this browser's IndexedDB. Individual analyses can be reopened or removed there. Browser storage is device- and profile-specific and can be cleared by the browser; it is not a backup. Images sent for inference are processed by the separate Hugging Face Space.
