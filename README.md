# Daenix Commerce

A local inventory and order dashboard built with React, TypeScript and Vite. Three Spring Boot services handle inventory, orders and notifications. Nginx routes API requests on port 8085. Kafka carries reservation requests and order status changes.

## Run locally

```sh
cd backend
docker compose up --build -d
python smoke.py
cd ../frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). The smoke test creates a demo order and records a simulated payment.

The [backend guide](backend/README.md) describes the API and transactional outbox. The [frontend guide](frontend/README.md) covers order retries and the end-to-end checks.
