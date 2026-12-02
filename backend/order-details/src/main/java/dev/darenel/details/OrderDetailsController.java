package dev.darenel.details;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.concurrent.TimeoutException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientException;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;

@RestController
class OrderDetailsController {
    record Order(UUID id, String customer, UUID productId, int quantity, String status,
                 BigDecimal total, OffsetDateTime createdAt) {}
    record Product(UUID id, String sku, String name, BigDecimal price, int stock) {}
    enum ProductState { AVAILABLE, MISSING, UNAVAILABLE }
    record Detail(Order order, Product product, ProductState productState) {}

    private final WebClient orders;
    private final WebClient inventory;
    private final Duration timeout;

    OrderDetailsController(WebClient.Builder builder,
                           @Value("${orders.base-url}") String ordersUrl,
                           @Value("${inventory.base-url}") String inventoryUrl,
                           @Value("${upstream.timeout:2s}") Duration timeout) {
        this.orders = builder.clone().baseUrl(ordersUrl).build();
        this.inventory = builder.clone().baseUrl(inventoryUrl).build();
        this.timeout = timeout;
    }

    @GetMapping("/api/v1/orders/{id}/detail")
    Mono<Detail> detail(@PathVariable UUID id) {
        return orders.get().uri("/api/v1/orders/{id}", id).retrieve()
                .bodyToMono(Order.class)
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.BAD_GATEWAY)))
                .timeout(timeout)
                .onErrorMap(WebClientResponseException.NotFound.class,
                        error -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found", error))
                .onErrorMap(WebClientException.class,
                        error -> new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Orders unavailable", error))
                .onErrorMap(TimeoutException.class,
                        error -> new ResponseStatusException(HttpStatus.GATEWAY_TIMEOUT, "Orders timed out", error))
                .flatMap(this::addProduct);
    }

    record ApiError(String code, String message) {}

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<ApiError> readError(ResponseStatusException error) {
        String code = switch (error.getStatusCode().value()) {
            case 400 -> "INVALID_REQUEST";
            case 404 -> "NOT_FOUND";
            case 504 -> "UPSTREAM_TIMEOUT";
            default -> "UPSTREAM_ERROR";
        };
        return ResponseEntity.status(error.getStatusCode()).body(new ApiError(code, error.getReason()));
    }

    private Mono<Detail> addProduct(Order order) {
        Detail unavailable = new Detail(order, null, ProductState.UNAVAILABLE);
        return inventory.get().uri("/api/v1/products/{id}", order.productId()).retrieve()
                .bodyToMono(Product.class)
                .map(product -> new Detail(order, product, ProductState.AVAILABLE))
                .defaultIfEmpty(unavailable)
                .timeout(timeout)
                .onErrorReturn(WebClientResponseException.NotFound.class, new Detail(order, null, ProductState.MISSING))
                .onErrorReturn(WebClientException.class, unavailable)
                .onErrorReturn(TimeoutException.class, unavailable);
    }
}
