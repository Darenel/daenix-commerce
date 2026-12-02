# Daenix Commerce

A local inventory and order dashboard built with React, TypeScript and Vite.

![Order counts by status, recent orders and low-stock products](docs/screenshots/dashboard.png)

Three Spring Boot services handle inventory, orders and notifications. Nginx routes API requests on port 8085. Kafka carries reservation requests and order status changes. The order detail screen uses a Spring WebFlux service with WebClient to combine the order and its product over HTTP; it can still show the order if inventory is slow.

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

## Screenshots

![Confirmed order for two blind boxes with the Record simulated payment button](docs/screenshots/confirmed-order.png)

*Stock is reserved for a PEN 158.00 order before payment is recorded.*

![Inventory table with demo SKUs, PEN prices, stock levels and restock actions](docs/screenshots/inventory.png)

*Each product row shows its available stock and a restock action.*
