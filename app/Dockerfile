# Build context is the repo root:  docker compose -f app/docker-compose.yml up --build
FROM node:22-slim AS web
WORKDIR /web
COPY app/frontend/package.json app/frontend/package-lock.json ./
RUN npm ci
COPY app/frontend ./
RUN npm run build

FROM python:3.10-slim
WORKDIR /srv
COPY app/backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY src ./src
COPY app/__init__.py ./app/__init__.py
COPY app/backend ./app/backend
COPY --from=web /web/dist ./app/frontend/dist
EXPOSE 8000
CMD ["uvicorn", "app.backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
