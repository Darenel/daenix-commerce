package dev.darenel.details;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Mono;
import reactor.netty.DisposableServer;
import reactor.netty.http.server.HttpServer;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class OrderDetailsHttpTest {
    static final String ORDER = "10000000-0000-0000-0000-000000000001";
    static final String PRODUCT = "20000000-0000-0000-0000-000000000002";
    static final String ORDER_JSON = """
            {"id":"%s","customer":"Demo","productId":"%s","quantity":2,"status":"CONFIRMED",
             "total":9.50,"createdAt":"2026-01-01T12:00:00Z"}
            """.formatted(ORDER, PRODUCT);
    static final String PRODUCT_JSON = """
            {"id":"%s","sku":"A-2","name":"Notebook","price":5.00,"stock":3}
            """.formatted(PRODUCT);

    static final AtomicInteger orderStatus = new AtomicInteger(200);
    static final AtomicInteger productStatus = new AtomicInteger(200);
    static final AtomicInteger inventoryCalls = new AtomicInteger();
    static volatile Duration inventoryDelay = Duration.ZERO;
    static volatile Duration ordersDelay = Duration.ZERO;

    static final DisposableServer orders = HttpServer.create().host("127.0.0.1").port(0).route(routes ->
            routes.get("/api/v1/orders/" + ORDER, (req, res) -> res.status(orderStatus.get())
                    .header("Content-Type", "application/json")
                    .sendString(Mono.just(ORDER_JSON).delayElement(ordersDelay)))).bindNow();
    static final DisposableServer inventory = HttpServer.create().host("127.0.0.1").port(0).route(routes ->
            routes.get("/api/v1/products/" + PRODUCT, (req, res) -> {
                inventoryCalls.incrementAndGet();
                return res.status(productStatus.get()).header("Content-Type", "application/json")
                        .sendString(Mono.just(PRODUCT_JSON).delayElement(inventoryDelay));
            })).bindNow();

    @DynamicPropertySource
    static void configure(DynamicPropertyRegistry props) {
        props.add("orders.base-url", () -> "http://127.0.0.1:" + orders.port());
        props.add("inventory.base-url", () -> "http://127.0.0.1:" + inventory.port());
        props.add("upstream.timeout", () -> "2s");
    }

    @AfterAll
    static void shutdown() {
        orders.disposeNow();
        inventory.disposeNow();
    }

    @BeforeEach
    void resetStubs() {
        orderStatus.set(200);
        productStatus.set(200);
        inventoryDelay = Duration.ZERO;
        ordersDelay = Duration.ZERO;
        inventoryCalls.set(0);
    }

    @Autowired WebTestClient http;

    private WebTestClient.ResponseSpec detail() {
        return http.get().uri("/api/v1/orders/{id}/detail", ORDER).exchange();
    }

    @Test
    void combinesCurrentProductWithBookedOrderTotal() {
        detail().expectStatus().isOk().expectBody()
                .jsonPath("$.order.id").isEqualTo(ORDER)
                .jsonPath("$.order.total").isEqualTo(9.50)
                .jsonPath("$.product.id").isEqualTo(PRODUCT)
                .jsonPath("$.product.stock").isEqualTo(3)
                .jsonPath("$.productState").isEqualTo("AVAILABLE");
    }

    @Test
    void slowInventoryStillReturnsTheConfirmedOrder() {
        inventoryDelay = Duration.ofSeconds(8);
        detail().expectStatus().isOk().expectBody()
                .jsonPath("$.order.status").isEqualTo("CONFIRMED")
                .jsonPath("$.product").isEmpty()
                .jsonPath("$.productState").isEqualTo("UNAVAILABLE");
        assertThat(inventoryCalls.get()).isOne();
    }

    @Test
    void missingProductIsDistinctFromAnOutage() {
        productStatus.set(404);
        detail().expectStatus().isOk().expectBody()
                .jsonPath("$.product").isEmpty()
                .jsonPath("$.productState").isEqualTo("MISSING");
    }

    @Test
    void inventoryErrorStillReturnsTheOrder() {
        productStatus.set(503);
        detail().expectStatus().isOk().expectBody()
                .jsonPath("$.productState").isEqualTo("UNAVAILABLE");
    }

    @Test
    void missingOrderSkipsInventory() {
        orderStatus.set(404);
        detail().expectStatus().isNotFound().expectBody().jsonPath("$.code").isEqualTo("NOT_FOUND");
        assertThat(inventoryCalls.get()).isZero();
    }

    @Test
    void ordersFailureIsABadGateway() {
        orderStatus.set(503);
        detail().expectStatus().isEqualTo(502);
        assertThat(inventoryCalls.get()).isZero();
    }

    @Test
    void slowOrdersIsAGatewayTimeout() {
        ordersDelay = Duration.ofSeconds(8);
        detail().expectStatus().isEqualTo(504).expectBody().jsonPath("$.code").isEqualTo("UPSTREAM_TIMEOUT");
        assertThat(inventoryCalls.get()).isZero();
    }
}
