package dev.darenel.commerce;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;
@Configuration
class KafkaRetryConfig {
 // At-least-once processing: a problematic event blocks its partition instead of silently dropping business work.
 @Bean DefaultErrorHandler kafkaErrorHandler(){
  var handler=new DefaultErrorHandler(new FixedBackOff(3000L,FixedBackOff.UNLIMITED_ATTEMPTS));
  handler.setClassifications(java.util.Map.of(),true);
  return handler;
 }
}
