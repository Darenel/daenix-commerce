package dev.darenel.commerce;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class DomainTest{
 @Test void inventoryReservation(){assertEquals(new BigDecimal("158.00"),Domain.reservationTotal(new BigDecimal("79.00"),2,2));assertNull(Domain.reservationTotal(new BigDecimal("79.00"),1,2));assertThrows(IllegalArgumentException.class,()->Domain.reservationTotal(BigDecimal.ONE,10,0));}
}
