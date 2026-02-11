# Committee Documents Project

This project is a full-stack web application for managing committee documents, built with React (frontend) and Django (backend). Both client and server are containerized using Docker, and orchestrated with Docker Compose for easy local setup. [ToDo]

## Project Structure

- `comittee_documents_client/`: React frontend (Vite)
- `comittee_documents_server/`: Django backend (REST API)
- `docker-compose.yml`: Orchestrates frontend and backend containers

## Prerequisites

- [Docker](https://www.docker.com/get-started) (and Docker Compose)

## Setup Instructions

1. **Clone the repository**

   ```bash
   git clone <repo-url>
   cd Comitte_Documents
   ```

2. **Build and start containers**

   ```bash
   docker-compose up --build
   ```

   - The backend will be available at [http://localhost:8000](http://localhost:8000)
   - The frontend will be available at [http://localhost:5173](http://localhost:5173)

3. **Stopping containers**

   Press `Ctrl+C` in the terminal running Docker Compose, or run:
   ```bash
   docker-compose down
   ```

## Development Notes

- Changes to client or server code will be reflected automatically (hot reload).
- Database is stored in `comittee_documents_server/db.sqlite3`.
- Environment variables for Django can be set in `comittee_documents_server/.env`.

## Troubleshooting

- If you encounter port conflicts, ensure ports 8000 and 5173 are free.
- For dependency issues, rebuild containers:
  ```bash
  docker-compose up --build
  ```
- For database migrations, use Django's migration commands inside the backend container:
  ```bash
  docker-compose exec backend python manage.py migrate
  ```

## Useful Commands

- Run backend shell:
  ```bash
  docker-compose exec backend python manage.py shell
  ```
- Run frontend shell:
  ```bash
  docker-compose exec frontend sh
  ```
- Create a new Django app:
  ```bash
  docker-compose exec backend python manage.py startapp <app_name>
  ```
  Replace `<app_name>` with your desired app name. This will create the new app inside the backend container.

## FAQ

**Q: How do I add new dependencies?**
- For backend: Add to `requirements.txt` and rebuild.
- For frontend: Add to `package.json` and rebuild.

**Q: How do I reset the database?**
- Delete `db.sqlite3` and rerun migrations.

---

For further questions, contact the project maintainer or check the documentation in each subfolder.
