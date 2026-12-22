package com.ordynex.inventory.dto;

import com.ordynex.inventory.entity.ReservationStatus;
import java.util.UUID;

public record ReservationResponse(

    UUID reservationId,
    UUID orderId,
    String sku,
    int quantity,
    ReservationStatus status,
    int availableQuantity,
    int reservedQuantity

) {
}