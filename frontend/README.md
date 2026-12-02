# Commerce dashboard

React 18, TypeScript, Vite, TanStack Query and React Router. The dashboard shows order counts, paid totals and low stock. Inventory, order history and notifications use the local API.

## Run

Start the services using the [backend guide](../backend/README.md). Run `npm ci` and `npm run dev` here, then open [localhost:5173](http://localhost:5173). Vite proxies requests under `/api/v1` to the gateway on port 8085.

Use `npm run typecheck`, `npm test` and `npm run build` to verify the client. With the services running, `npm run api:types` regenerates the reference types in `src/api/generated/`.

## Order handling

A retry uses the original idempotency key while the customer, product and quantity match. Changing any of them starts a new order. The server calculates the total. The detail page checks pending orders every two seconds for up to 60 seconds, then offers a manual refresh.

The dashboard sums paid orders in integer cents. It reads pages of 100, deduplicates by ID and labels totals as partial when it reaches 50 pages. The API does not return a rejection reason, so the detail page uses the catalog to explain likely causes.

Restocking adds units on each request. Automatic retries are disabled. After an uncertain response, check inventory before restocking again.

## Check against the API

1. Find DEMO-BB-01 and DEMO-BB-02 in inventory. Create a product, repeat its SKU and check the conflict message. Restock it and verify the updated quantity.
2. Order one unit. Open the pending order and wait for confirmation and its total in PEN.
3. Confirm a simulated payment and check the paid status.
4. Order more units than are available. Check the rejected status and insufficient-stock message.
5. Refresh notifications. Follow the confirmed, paid and rejected links to their orders.
6. Compare dashboard counts and the paid total with the orders list.
7. With an order form open, stop the gateway using `docker compose stop gateway` in the backend directory. Submit the order, check the connection error, then run `docker compose start gateway`. Retry with the original key and verify a single new order.
