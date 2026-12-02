# Commerce services

Inventory, orders and notifications run the same Java 21 application with different service roles. Each owns a separate PostgreSQL database. The stack uses Spring Boot, Spring Kafka, JDBC, Flyway and an Nginx gateway.

## Run

```sh
docker compose up --build -d
python smoke.py
```

The gateway listens on port 8085. Browse the API docs for [inventory](http://localhost:8082/docs), [orders](http://localhost:8083/docs) and [notifications](http://localhost:8084/docs). Run `mvn -B test` for Java tests. To stop the services and keep local data, run `docker compose down`.

## Order lifecycle

1. The orders service stores a pending order and an outbox entry in one transaction.
2. The outbox publisher sends the reservation request to Kafka, keyed by order ID. Delivery is at least once.
3. Inventory deduplicates the event through its inbox, locks the product row and reserves stock if available. It records the result in its outbox.
4. Orders applies the result, marks the order confirmed or rejected and publishes the status change. Notifications stores one notification per event.
5. A simulated payment moves a confirmed order to paid. Repeating the payment returns the paid order.

An order contains one product. The reservation sets the price in PEN. Pending orders do not expire automatically. Consumer retries can block a partition on a bad event. This local sandbox uses demo data and has no authentication.

## API

Use the prefix `/api/v1`. List endpoints return arrays and accept `limit` (1–100, default 50) and `offset` (default 0). Errors contain `code` and `message`.

| Method | Path | Result |
| --- | --- | --- |
| GET | /products/{id} | Product by ID (404 if missing) |
| GET | /products | Inventory, sorted by SKU |
| POST | /products | Create a product with a unique SKU, name, positive price and initial stock. Returns 201. |
| POST | /products/{id}/restocks | Add a positive number of units. Repeating the request adds stock again. |
| GET | /orders | Order list |
| GET | /orders/{id} | Current status and total |
| GET | /orders/{id}/detail | Order and current product, combined by the WebFlux read service |
| POST | /orders | Submit customer, productId and quantity (1–100). Returns 202. |
| POST | /orders/{id}/simulated-payment | Mark a confirmed order as paid |
| GET | /notifications | Persisted order status changes |

Order creation requires an `Idempotency-Key`. Reuse it for the same request. A different payload with the same key returns 409. The total is null while pending or rejected.

## Reactive order detail

Through the gateway, GET `/api/v1/orders/{id}/detail` calls orders and then inventory
over HTTP using Spring WebFlux and WebClient. The response has `order`, `product`
and `productState`. Product price and stock reflect the current catalog; the order
retains its recorded total. Each upstream call has its own timeout (default 2 s).

| Upstream outcome | Detail response |
| --- | --- |
| Both reads succeed | 200, AVAILABLE with the product |
| Inventory returns 404 | 200, MISSING with a null product |
| Inventory times out or is unavailable | 200, UNAVAILABLE with a null product |
| Order does not exist | 404 |
| Orders times out / is unavailable | 504 / 502 |

The read service runs on Reactor Netty and has no database or Kafka dependency.
Run `mvn -B -f order-details/pom.xml verify` from the backend directory for its HTTP tests.
