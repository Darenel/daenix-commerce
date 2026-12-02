package dev.darenel.commerce;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
@Component
class Outbox{
 private final JdbcTemplate db;private final ObjectMapper json;private final KafkaTemplate<String,String> kafka;
 Outbox(JdbcTemplate db,ObjectMapper json,KafkaTemplate<String,String> kafka){this.db=db;this.json=json;this.kafka=kafka;}
 void enqueue(UUID eventId,UUID aggregateId,String topic,Object event){
  try{db.update("insert into outbox(id,aggregate_id,topic,payload) values(?,?,?,?)",eventId,aggregateId,topic,json.writeValueAsString(event));}
  catch(com.fasterxml.jackson.core.JsonProcessingException e){throw new IllegalStateException(e);}
 }
 boolean claim(UUID id){return db.update("insert into inbox(id) values(?) on conflict do nothing",id)==1;}
 <T>T decode(String raw,Class<T> type){try{return json.readValue(raw,type);}catch(com.fasterxml.jackson.core.JsonProcessingException e){throw new IllegalArgumentException("Invalid event",e);}}
 @Scheduled(fixedDelay=1000) @Transactional(rollbackFor=Exception.class)
 public void publish() throws Exception{
  var rows=db.query("select * from outbox where published_at is null order by created_at,id limit 20 for update skip locked",(r,n)->new Row(r.getObject("id",UUID.class),r.getString("aggregate_id"),r.getString("topic"),r.getString("payload")));
  for(var row:rows){kafka.send(row.topic,row.aggregate,row.payload).get(8,TimeUnit.SECONDS);db.update("update outbox set published_at=now() where id=?",row.id);}
 }
 private record Row(UUID id,String aggregate,String topic,String payload){}
}
