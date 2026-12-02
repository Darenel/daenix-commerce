package dev.darenel.commerce;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
@Service @ConditionalOnProperty(name="app.role",havingValue="notifications")
class Notifications{
 record Notification(UUID id,UUID orderId,Domain.Status status,String message,String createdAt){}
 private final JdbcTemplate db;private final Outbox outbox;
 Notifications(JdbcTemplate db,Outbox outbox){this.db=db;this.outbox=outbox;}
 @KafkaListener(topics="daenix.order-status.v1",groupId="daenix-notifications") @Transactional
 public void consume(String raw){
  var event=outbox.decode(raw,Domain.OrderEvent.class);if(!outbox.claim(event.eventId()))return;
  db.update("insert into notifications(id,order_id,status,message) values(?,?,?,?)",event.eventId(),event.orderId(),event.status().name(),"Order "+event.status().name());
 }
 List<Notification> list(int limit,int offset){return db.query("select * from notifications order by created_at desc,id limit ? offset ?",(r,n)->new Notification(r.getObject("id",UUID.class),r.getObject("order_id",UUID.class),Domain.Status.valueOf(r.getString("status")),r.getString("message"),r.getObject("created_at",java.time.OffsetDateTime.class).toString()),limit,offset);}
}
@RestController @RequestMapping("/api/v1/notifications") @ConditionalOnProperty(name="app.role",havingValue="notifications")
class NotificationsApi{
 private final Notifications service;NotificationsApi(Notifications service){this.service=service;}
 @GetMapping List<Notifications.Notification> list(@RequestParam(defaultValue="50") int limit,@RequestParam(defaultValue="0") int offset){return service.list(Math.clamp(limit,1,100),Math.max(0,offset));}
}
