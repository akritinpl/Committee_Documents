# Committee Documents Project

## Overview

Committee Documents is a full-stack web application with:
- Frontend: React + Vite (`comittee_documents_client`)
- Backend: Django REST API (`comittee_documents_server`)
- Local orchestration: Docker Compose (`docker-compose.yml`)

## Project Structure

- `comittee_documents_client/`: React frontend
- `comittee_documents_server/`: Django backend
- `db/`: local database volume/files
- `docker-compose.yml`: starts frontend + backend together

## Local Development Setup

### Step 1: Prerequisites

- Docker Desktop (includes Docker Compose)
- Project source code on your machine

### Step 2: Configure environment files

- Root-level `.env` is for Docker Compose/project-level database connection values.
- Backend `.env` is separate and must be configured at `comittee_documents_server/.env`.
- For backend `.env` credentials/access, contact **Dr. Sunghee Kim** at `skim@gettysburg.edu`.

Root-level `.env` (actual values currently used):

```env
POSTGRES_DB=appc_minutes
POSTGRES_USER=appc_admin
POSTGRES_PASSWORD=SuperSecurePassword123!
DB_HOST=db
DB_PORT=5432
```

Backend `.env` example template:

```env
# Django
DEBUG=False
SECRET_KEY=<your_django_secret_key>

# Database (must match root-level DB values/environment)
POSTGRES_DB=<db_name>
POSTGRES_USER=<db_user>
POSTGRES_PASSWORD=<db_password>
DB_HOST=<db_host>
DB_PORT=<db_port>

# AI / OpenRouter
OPENROUTER_API_KEY=<your_openrouter_api_key>
OPEN_ROUTER_URL=https://openrouter.ai/api/v1/chat/completions
OPEN_ROUTER_UTILITY_MODELS=google/gemini-2.5-flash-lite
OPEN_ROUTER_SYNTHESIS_MODELS=google/gemini-2.5-pro
OPENROUTER_DEFAULT_PROMPT_PRICE_PER_TOKEN=<optional_default_prompt_price>
OPENROUTER_DEFAULT_COMPLETION_PRICE_PER_TOKEN=<optional_default_completion_price>

# Email service
EMAIL_SERVICE_API_KEY=<your_email_service_api_key>
```

- Do not commit real backend secrets to git.

### Step 3: Build and start containers

From the project root, run:

```bash
docker compose up --build -d
```

### Step 4: Run database migrations

```bash
docker compose exec backend python manage.py migrate
```

### Step 5: (Optional) Create local Django superuser

Local only. Do not use this in production.

```bash
docker compose exec backend python manage.py createsuperuser
```

### Step 6: Access the application

- Main app: <http://localhost>
- Django admin: <http://localhost/admin>
- Note: backend service is not directly exposed on host port by default in this compose setup.

### Step 7: Useful commands

- Open Django shell:
  ```bash
  docker compose exec backend python manage.py shell
  ```
- Rebuild after dependency changes:
  ```bash
  docker compose up --build -d
  ```
- Stop all services:
  ```bash
  docker compose down
  ```

## Troubleshooting

- Port already in use:
  - Free ports `5173` or `8000`, then restart Compose.

- Containers not reflecting changes:
  - Rebuild with:
  ```bash
  docker-compose up --build
  ```

- Migration errors:
  - Run:
  ```bash
  docker-compose exec backend python manage.py showmigrations
  ```
  - Then apply pending migrations.

## Team Handoff

### Test Accounts (All User Types)

Login is required for this system. Use the following test accounts:

- Django backend admin portal:
  - `/admin` (example local URL: `http://localhost:8000/admin`)
- Create a Django super admin locally (do **not** run in production):
  ```bash
  docker compose exec backend python manage.py createsuperuser
  ```

- Super Admin:
  - Accounts already created for:
    - Prof. Sunghee Kim
    - Dr. Eric Remy
  - Passwords are managed directly by account owners/admin process.
- Admin:
  - All faculty accounts are already created.
  - Passwords are managed directly by account owners/admin process.

### Completed Functionalities and Team Members

The following features are completed in the current version:

- Chat - Members: Project team
- Upload - Members: Project team
- Basic Search - Members: Project team
- Cost Estimator Dashboard - Members: Project team

### Work in Progress (Not Included in Final Product) and Team Members

- N/A

### Future Functionalities

- Optimize the website for all screen sizes and devices.
- Add to the chatbot knowledge base by incorporating documents referenced in meeting minutes and other relevant information.
- Accept and process additional file extensions such as `.docx` and `.txt` in the upload documents portal.
- Improve the development workflow, possibly using `.sh` script files to build a CI/CD pipeline with fewer manual terminal steps.
- Use the Cost Estimator to enforce a budget cap for normal users.
- Improve prompt engineering and context handling so runtime memory load is lighter and responses are more dynamic.

### GitHub Repository Link

- Not available in this package (add Azure DevOps/GitHub repository URL after repo is created).

### Notes for Next Team

- For Reclaim Cloud access and deployment steps, see [Production Guide (Azure DevOps)](https://dev.azure.com/CommitteeDocuments-CS440/_git/CommitteeDocuments?path=/Production_Guide.md&_a=preview).

## Contact

For project-specific questions, check the backend/frontend subfolder docs
or contact the current maintainer.
