# Production Deployment Guide

This guide is for team members responsible for deploying and operating this project in production (including Reclaim Cloud).

## 1) Scope and Responsibility

- Use this guide for production deploys, updates, and operational checks.
- Do not use production servers for development experiments.
- Keep this guide updated whenever deployment steps change.

## 2) Prerequisites

- Docker and Docker Compose installed on target host.
- Access to Reclaim Cloud SSH gateway.
- Public SSH key registered for your account.
- Production environment values available and validated.

## 3) Reclaim Cloud Access

### SSH

```bash
ssh 17411-1478@gate.my.reclaim.cloud -p 3022
```

### SFTP (for uploading deployment artifacts)

```bash
sftp -P 3022 17411-1478@gate.my.reclaim.cloud
```

### SSH Key Requirement

- Contact **Dr. Remy** at `eremy@gettysburg.edu` to register your public key.
- Without registered keys, SSH/SFTP access will fail.

## 4) Production Packaging and Upload

1. Prepare production-ready code locally.
2. Zip the deployment folder/artifact.
3. Start SFTP:
   ```bash
   sftp -P 3022 17411-1478@gate.my.reclaim.cloud
   ```
4. Verify local path:
   ```bash
   lpwd
   ```
5. Upload artifact:
   ```bash
   put <zipfile-name>.zip
   ```

## 5) Environment and Security Requirements

- Set production values (`DEBUG=False`).
- Configure `ALLOWED_HOSTS` for production domain(s).
- Configure `CSRF_TRUSTED_ORIGINS` using HTTPS origin(s).
- Configure CORS for the frontend production domain.
- Keep secrets out of git and store them securely.
- Use secure cookie settings in production (`Secure`, appropriate `SameSite`).

## 6) Build and Start in Production (Reclaim Cloud)

1. Build clean images first:
   ```bash
   docker compose up --build --no-cache
   ```
2. Run containers in background:
   ```bash
   docker compose up -d
   ```

## 7) Database Migration Rules (Critical)

- Never run `makemigrations` in production.
- Create migrations in development only.
- Commit migrations to git before deployment.
- In production, run only:

```bash
docker compose exec backend python manage.py migrate
```

If backend is not running:

```bash
docker compose up -d
docker compose exec backend python manage.py migrate
```

## 8) Post-Deploy Validation Checklist

- Services are up:
  ```bash
  docker compose ps
  ```
- No startup errors in logs:
  ```bash
  docker compose logs --tail=200
  ```
- Application checks:
  - Login flow works.
  - Chat endpoint responds.
  - Cost estimator dashboard loads expected data.
- Data checks:
  - Run migrations successfully.
  - Confirm no unexpected DB errors in logs.

## 9) Rollback Procedure (Simple)

If deployment fails:

1. Stop current deployment:
   ```bash
   docker compose down
   ```
2. Re-deploy the previous known-good artifact/image.
3. Start again:
   ```bash
   docker compose up -d
   ```
4. Re-run validation checklist.

## 10) Operational Do/Don't

### Do

- Keep migration history in version control.
- Test deployment steps in staging/local first.
- Record deployment date, operator, and version.

### Don't

- Do not run `makemigrations` on production.
- Do not hardcode secrets in repository files.
- Do not skip post-deploy verification.

## 11) Quick Command Reference

```bash
# SSH
ssh 17411-1478@gate.my.reclaim.cloud -p 3022

# SFTP
sftp -P 3022 17411-1478@gate.my.reclaim.cloud

# Build (clean)
docker compose up --build --no-cache

# Run detached
docker compose up -d

# Migrate
docker compose exec backend python manage.py migrate
```
