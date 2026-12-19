# Deploy the research API to Render

This configuration is for a **research demo using synthetic data**, not clinical use. The API is not a complete production security or privacy solution. Do not submit real patient information. The frontend's uploaded-report model button is deliberately restricted to a local API and is not connected to this hosted service.

## What runs where

- Render runs FastAPI and loads the four trained LightGBM models in memory.
- GitHub contains the service code and `render.yaml`, but not the NHANES records, models, or model bundle.
- Render receives a compressed model bundle as a secret file at runtime. The bundle contains model text, calibrator JSON, and metrics JSON; it does not contain raw NHANES files or pickle files.

## Before creating the service

1. Train all four models if `models/` is not already populated (see the root README).
2. Run `python tools/create_model_bundle.py`. This creates `.local/healthchain-models.b64`, a local file ignored by Git. Treat the bundle as private; the encoding is not encryption.
3. Generate and retain a random API token of at least 32 characters with your password manager. Do not commit it or put it in browser code.

## Render setup

1. Connect the GitHub repository to Render and create a Blueprint using `render.yaml` from the repository root.
2. When prompted, enter the token as `HEALTHCHAIN_API_TOKEN`. Render supplies `PORT`; the service listens on `0.0.0.0`.
3. In the service's **Environment → Secret Files**, create a file named `healthchain-models.b64` and paste in the full contents of the locally generated `.local/healthchain-models.b64`. Apply changes and deploy. Render mounts it at `/etc/secrets/healthchain-models.b64`.
4. The first deployment may fail its readiness check until the secret file has been added and the service redeployed. `/ready` returns 200 only once all four models load; `/health` shows which models are available.
5. Use the resulting HTTPS service URL. Calls to `POST /v1/predict` need `Authorization: Bearer <your-token>`. Keep the token out of frontend JavaScript and Git. The existing loopback-only frontend model action remains local until a user-authenticated integration is designed.

Set `HEALTHCHAIN_ALLOWED_ORIGINS` only to trusted frontend origins if browser access is later implemented. CORS is not authentication. A shared API token is sufficient only for a restricted demonstration; production requires proper per-user authentication, authorization, privacy protections, clinical validation, and regulatory assessment.

Render's free plan is intended for evaluation, not production. It can spin down after inactivity and uses an ephemeral filesystem. The secret bundle is read at startup and does not rely on a persistent disk. Check Render's current service and workspace limits before deploying.
