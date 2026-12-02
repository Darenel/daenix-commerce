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
@Service @ConditionalOnProperty(name="app.role",havingValue="inventory")
class Inventory {
 record Product(UUID id,String sku,String name,BigDecimal price,int stock){}
 private final JdbcTemplate db;private final Outbox outbox;
 private static final RowMapper<Product> ROW=(r,n)->new Product(r.getObject("id",UUID.class),r.getString("sku"),r.getString("name"),r.getBigDecimal("price"),r.getInt("stock"));
 Inventory(JdbcTemplate db,Outbox outbox){this.db=db;this.outbox=outbox;}
 List<Product> list(int limit,int offset){return db.query("select * from products order by sku limit ? offset ?",ROW,limit,offset);}
 Product get(UUID id) {
  return db.query("select * from products where id=?", ROW, id).stream().findFirst()
      .orElseThrow(() -> new Problem(404, "NOT_FOUND", "Product not found"));
 }
 @Transactional public Product create(String sku,String name,BigDecimal price,int stock){
  UUID id=UUID.randomUUID();db.update("insert into products values(?,?,?,?,?)",id,sku,name,price,stock);return new Product(id,sku,name,price,stock);
 }
 @Transactional public Product restock(UUID id,int quantity){
  if(db.update("update products set stock=stock+? where id=?",quantity,id)==0)throw new Problem(404,"NOT_FOUND","Product not found");
  return db.queryForObject("select * from products where id=?",ROW,id);
 }
 @KafkaListener(topics="daenix.reserve.v1",groupId="daenix-inventory") @Transactional
 public void reserve(String raw){
  var event=outbox.decode(raw,Domain.Request.class);
  if(!outbox.claim(event.eventId()))return;
  var rows=db.query("select * from products where id=? for update",ROW,event.productId());
  BigDecimal total=rows.isEmpty()?null:Domain.reservationTotal(rows.getFirst().price(),rows.getFirst().stock(),event.quantity());
  if(total!=null)db.update("update products set stock=stock-? where id=?",event.quantity(),event.productId());
  UUID id=UUID.randomUUID();
  outbox.enqueue(id,event.orderId(),"daenix.reservation-result.v1",new Domain.Result(id,event.orderId(),event.productId(),event.quantity(),total!=null,total));
 }
}
@RestController @RequestMapping("/api/v1/products") @ConditionalOnProperty(name="app.role",havingValue="inventory")
class InventoryApi{
 private final Inventory service;InventoryApi(Inventory service){this.service=service;}
 record ProductInput(@NotBlank @Size(max=50) String sku,@NotBlank @Size(max=160) String name,@NotNull @DecimalMin("0.01") @Digits(integer=10,fraction=2) BigDecimal price,@Min(0) @Max(1000000) int stock){}
 record Restock(@Min(1) @Max(100000) int quantity){}
 @GetMapping List<Inventory.Product> list(@RequestParam(defaultValue="50") int limit,@RequestParam(defaultValue="0") int offset){return service.list(Math.clamp(limit,1,100),Math.max(0,offset));}
 @GetMapping("/{id}") Inventory.Product get(@PathVariable UUID id) { return service.get(id); }
 @PostMapping @ResponseStatus(org.springframework.http.HttpStatus.CREATED) Inventory.Product create(@Valid @RequestBody ProductInput r){return service.create(r.sku(),r.name(),r.price(),r.stock());}
 @PostMapping("/{id}/restocks") Inventory.Product restock(@PathVariable UUID id,@Valid @RequestBody Restock r){return service.restock(id,r.quantity());}
}
