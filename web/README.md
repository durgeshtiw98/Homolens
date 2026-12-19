# Blood report frontend

Run `npm install` and `npm run dev` in this directory. The `/upload` page reads PDF text, photos, and text files in the browser and asks the user to review the results before saving them to browser local storage. Scanned PDF pages and photos use on-device OCR; the OCR worker and language data are downloaded on first use. The report file itself is not uploaded by this flow.

PDF layouts and OCR vary, so reading is not guaranteed to find all results. If an image page cannot be processed, the page displays a warning. Review all results and enter missing values manually. A value with an unrecognized unit must be confirmed before saving. Results without a verified report range have no range status until a range is entered. Password-protected PDFs must be unlocked first.

Run `npm run test:reader` for the PDF text grouping and parser checks. This is an unvalidated demo and is not medical advice or a clinical decision tool.

The dashboard charts up to five confirmed, comparable results for the selected marker, using the latest report’s printed range when available. Chart points open their source reports. Values remain in browser storage; the chart does not call the research-model API. Run `npm run test:trend` for trend selection and reference-range checks.

To experiment with the model on a reviewed report, start the local FastAPI API as described in the project README, select a report on `/dashboard`, and choose **Run research models**. After demographic fields are supplied and Run is pressed, supported confirmed values (without the PDF or patient name) are sent to the loopback API. This is a local research prototype without production security and is not validated for medical decisions. The button refuses a non-loopback API URL. The model does not use every report marker, and tests already on the report are skipped.
