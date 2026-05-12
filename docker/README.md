# Experiment Platform Docker Setup

## Quick start

```bash
# Start all services
docker compose -f docker/docker-compose.yml up -d

# View logs
docker compose -f docker/docker-compose.yml logs -f

# Stop all services
docker compose -f docker/docker-compose.yml down

# Reset database (delete all data)
docker compose -f docker/docker-compose.yml down -v
```

## Services

| Service  | Port  | Description              |
|----------|-------|--------------------------|
| MySQL    | 3307  | Database (MySQL 8.0)     |
| Backend  | 18080 | FastAPI REST API         |
| Frontend | 5173  | React SPA (dev server)   |

## Environment

Copy `.env.example` to `.env` and adjust as needed:

```bash
cp backend/.env.example backend/.env
```

## Development

For local development without Docker:

```bash
# Backend
cd backend
pip install -e ".[dev]"
uvicorn app.main:app --reload --port 18080

# Frontend
cd frontend
npm install
npm run dev
```
