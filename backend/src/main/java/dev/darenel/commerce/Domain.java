package dev.darenel.commerce;
import java.math.BigDecimal;
import java.util.UUID;
public final class Domain {
 private Domain(){}
 public enum Status {PENDING,CONFIRMED,REJECTED,PAID}
 public record Request(UUID eventId,UUID orderId,UUID productId,int quantity){}
 public record Result(UUID eventId,UUID orderId,UUID productId,int quantity,boolean reserved,BigDecimal total){}
 public record OrderEvent(UUID eventId,UUID orderId,Status status){}
 public static BigDecimal reservationTotal(BigDecimal price,int stock,int quantity){
  if(quantity<1 || quantity>100 || price==null || price.signum()<0)throw new IllegalArgumentException("Invalid product or quantity");
  return stock<quantity?null:price.multiply(BigDecimal.valueOf(quantity));
 }
}
