package dev.darenel.commerce;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
@Service @ConditionalOnProperty(name="app.role",havingValue="orders")
class Orders{
 record Order(UUID id,String customer,UUID productId,int quantity,Domain.Status status,BigDecimal total,String createdAt){}
 private final JdbcTemplate db;private final Outbox outbox;
 private static final RowMapper<Order> ROW=(r,n)->new Order(r.getObject("id",UUID.class),r.getString("customer"),r.getObject("product_id",UUID.class),r.getInt("quantity"),Domain.Status.valueOf(r.getString("status")),r.getBigDecimal("total"),r.getObject("created_at",java.time.OffsetDateTime.class).toString());
 Orders(JdbcTemplate db,Outbox outbox){this.db=db;this.outbox=outbox;}
 List<Order> list(int limit,int offset){return db.query("select * from orders order by created_at desc,id limit ? offset ?",ROW,limit,offset);}
 Order get(UUID id){var rows=db.query("select * from orders where id=?",ROW,id);if(rows.isEmpty())throw new Problem(404,"NOT_FOUND","Order not found");return rows.getFirst();}
 @Transactional public Order create(String key,String customer,UUID product,int quantity){
  if(key.isBlank()||key.length()>128)throw new Problem(400,"INVALID_KEY","Invalid idempotency key");
  UUID id=UUID.randomUUID();
  if(db.update("insert into orders(id,request_key,customer,product_id,quantity,status) values(?,?,?,?,?,'PENDING') on conflict(request_key) do nothing",id,key,customer,product,quantity)==0){
   Order previous=db.queryForObject("select * from orders where request_key=?",ROW,key);
   if(!previous.customer.equals(customer)||!previous.productId.equals(product)||previous.quantity!=quantity)throw new Problem(409,"IDEMPOTENCY_CONFLICT","Key reused with different order");
   return previous;
  }
  UUID eventId=UUID.randomUUID();outbox.enqueue(eventId,id,"daenix.reserve.v1",new Domain.Request(eventId,id,product,quantity));
  return get(id);
 }
 @KafkaListener(topics="daenix.reservation-result.v1",groupId="daenix-orders") @Transactional
 public void reserved(String raw){
  var result=outbox.decode(raw,Domain.Result.class);if(!outbox.claim(result.eventId()))return;
  Order order=get(result.orderId());if(!order.productId.equals(result.productId())||order.quantity!=result.quantity())throw new IllegalArgumentException("Mismatched reservation");
  var status=result.reserved()?Domain.Status.CONFIRMED:Domain.Status.REJECTED;
  if(db.update("update orders set status=?,total=? where id=? and status='PENDING'",status.name(),result.total(),order.id)==1)emit(order.id,status);
 }
 @Transactional public Order pay(UUID id){
  if(db.update("update orders set status='PAID' where id=? and status='CONFIRMED'",id)==1)emit(id,Domain.Status.PAID);
  Order order=get(id);if(order.status!=Domain.Status.PAID)throw new Problem(409,"INVALID_STATUS","Order must be confirmed");
  return order;
 }
 private void emit(UUID order,Domain.Status status){UUID event=UUID.randomUUID();outbox.enqueue(event,order,"daenix.order-status.v1",new Domain.OrderEvent(event,order,status));}
}
@RestController @RequestMapping("/api/v1/orders") @ConditionalOnProperty(name="app.role",havingValue="orders")
class OrdersApi{
 private final Orders service;OrdersApi(Orders service){this.service=service;}
 record Create(@NotBlank @Size(max=120) String customer,@NotNull UUID productId,@Min(1) @Max(100) int quantity){}
 @GetMapping List<Orders.Order> list(@RequestParam(defaultValue="50") int limit,@RequestParam(defaultValue="0") int offset){return service.list(Math.clamp(limit,1,100),Math.max(0,offset));}
 @GetMapping("/{id}") Orders.Order get(@PathVariable UUID id){return service.get(id);}
 @PostMapping @ResponseStatus(org.springframework.http.HttpStatus.ACCEPTED) Orders.Order create(@RequestHeader("Idempotency-Key") String key,@Valid @RequestBody Create request){return service.create(key,request.customer(),request.productId(),request.quantity());}
 @PostMapping("/{id}/simulated-payment") Orders.Order pay(@PathVariable UUID id){return service.pay(id);}
}
