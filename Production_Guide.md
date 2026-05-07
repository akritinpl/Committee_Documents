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

### First-Time SSH Key Setup (Required for New Team Members)

Reclaim Cloud access requires an SSH key pair (private + public key).

#### 3.1 Generate SSH key pair

Use this command (recommended):

```bash
ssh-keygen -t ed25519 -C "your_email@example.com"
```

When prompted:
- Press Enter to use default path (`~/.ssh/id_ed25519`), or provide a custom name.
- Enter a passphrase (recommended), then confirm it.

This creates:
- Private key: `~/.ssh/id_ed25519` (keep secret, never share)
- Public key: `~/.ssh/id_ed25519.pub` (safe to share with admin for access)

> Note: Older setups may use RSA keys, but `ed25519` is the modern default and recommended unless your admin explicitly asks for RSA.

#### 3.2 Start SSH agent and add private key

```bash
eval "$(ssh-agent -s)"
ssh-add ~/.ssh/id_ed25519
```

#### 3.3 Copy public key and send for registration

Print your public key:

```bash
cat ~/.ssh/id_ed25519.pub
```

Copy the full output and send it to **Dr. Remy** (`eremy@gettysburg.edu`) for Reclaim Cloud registration.

#### 3.4 Verify your key is loaded

```bash
ssh-add -l
```

You should see your key fingerprint listed.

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
- If connection fails with permission denied, confirm:
  - the correct key is loaded in `ssh-agent`
  - the same public key was shared for registration
  - your local SSH command is using the correct user/host/port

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

## 6) Pre-Deployment Architecture Consistency Check (Critical)

Before every deployment, confirm the release is consistent with the current production architecture.

- Review frontend `nginx.conf` and verify there are no unintended routing/proxy/cache changes.
- Review frontend Dockerfile for base image, build steps, output paths, and runtime command changes.
- Review backend Dockerfile for Python/runtime/dependency/startup command changes.
- Confirm infrastructure-level assumptions still match production (ports, static file paths, API routes, service names).
- If any of the files above changed, validate the impact before deploy and document why the change is required.

### Production Docker Compose File

- Production Docker Compose is different from local development.
- Use the production compose configuration and do not assume local `docker-compose.yml` is sufficient for production.
- Keep production compose values aligned with the deployed architecture (service names, networks, volumes, environment, restart policy).

## 7) Build and Start in Production (Reclaim Cloud)

1. Build clean images first:
   ```bash
   docker compose up --build --no-cache
   ```
2. Run containers in background:
   ```bash
   docker compose up -d
   ```

## 8) Database Migration Rules (Critical)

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

## 9) Post-Deploy Validation Checklist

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

## 10) Rollback Procedure (Simple)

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

## 11) Operational Do/Don't

### Do

- Keep migration history in version control.
- Test deployment steps in staging/local first.
- Record deployment date, operator, and version.

### Don't

- Do not run `makemigrations` on production.
- Do not hardcode secrets in repository files.
- Do not skip post-deploy verification.

## 12) Quick Command Reference

```bash
# Generate SSH key pair (first-time setup)
ssh-keygen -t ed25519 -C "your_email@example.com"

# Load key into SSH agent
eval "$(ssh-agent -s)"
ssh-add ~/.ssh/id_ed25519

# Print public key to share for registration
cat ~/.ssh/id_ed25519.pub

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
