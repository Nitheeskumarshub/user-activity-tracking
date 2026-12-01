APPPULSE - SEPARATE FRONTEND AND BACKEND DOCKER IMAGES
=====================================================

Files added:
- backend/Dockerfile          Builds the FastAPI backend image.
- dashboard/Dockerfile        Builds the React dashboard image.
- dashboard/nginx.conf        Serves React and proxies /api requests to backend.
- docker-compose.yml          Builds/runs both containers together.
- backend/.dockerignore       Excludes local venv and secrets from backend image.
- dashboard/.dockerignore     Excludes node_modules, dist and local env files.

BEFORE BUILDING
---------------
1. Keep your existing PostgreSQL database and data. This setup does not create
   or delete a database.
2. Open backend/.env. Do not put this file inside the Docker image.
3. If PostgreSQL is installed on the Windows host, change the DATABASE_URL host
   from localhost to host.docker.internal, for example:

   DATABASE_URL=postgresql+psycopg2://postgres:YOUR_PASSWORD@host.docker.internal:5432/employee_activity_tracking

   Keep your actual password locally. Do not share the .env file.
4. Ensure PostgreSQL accepts connections from Docker Desktop. Depending on your
   PostgreSQL configuration, listen_addresses and pg_hba.conf may need adjustment.
5. Make sure the TRACKING_API_KEY, ADMIN_TOKEN_SECRET and other backend settings
   in backend/.env are valid. Use a strong ADMIN_TOKEN_SECRET.
6. VITE_TRACKING_KEY is embedded in the frontend bundle and is visible to browser
   users. It is not a secret and must not be treated as one.

BUILD AND START BOTH CONTAINERS
-------------------------------
Run these commands from the project root (the folder containing backend,
dashboard and docker-compose.yml):

   docker compose build
   docker compose up -d

Open:
   Dashboard: http://localhost:5174
   Backend API docs: http://localhost:8000/docs
   Backend health: http://localhost:8000/api/health

VIEW CONTAINERS AND LOGS
------------------------
   docker compose ps
   docker compose logs -f backend
   docker compose logs -f frontend

STOP CONTAINERS
---------------
   docker compose down

This stops/removes the containers but does not delete your PostgreSQL data.

BUILD EACH IMAGE SEPARATELY
---------------------------
From the project root:

   docker build -t apppulse-backend:1.0 ./backend
   docker build -t apppulse-frontend:1.0 ./dashboard

Note: building images separately does not start them. The frontend nginx config
expects the backend container to be reachable at the Docker network hostname
"backend". For easiest local operation, use docker compose up -d.

IMPORTANT NOTES
---------------
- The frontend uses a same-origin /api URL. Nginx forwards those requests to
  the backend container, so browser code does not need to resolve a Docker
  service hostname.
- If your frontend's VITE_API_URL is set to localhost:8000 at build time, the
  browser calls the host directly instead of using the nginx proxy. The supplied
  compose configuration intentionally sets it to an empty string.
- The backend container does not include your Windows .venv. Dependencies are
  installed from backend/requirements.txt inside the image.
- Never copy backend/.env or dashboard/.env into an image. The .dockerignore
  files exclude them. Compose injects backend/.env at runtime.
- This setup has been prepared from the uploaded source layout, but it has not
  been built or run against your local PostgreSQL instance in this environment.
