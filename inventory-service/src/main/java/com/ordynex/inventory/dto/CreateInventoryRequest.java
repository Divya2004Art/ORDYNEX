
package com.ordynex.inventory.dto;

import jakarta.validation.constraints.*;

public record CreateInventoryRequest(

    @NotBlank
    @Size(max = 100)
    String sku,

    @NotBlank
    @Size(max = 255)
    String productName,

    @NotNull
    @PositiveOrZero
    Integer availableQuantity

) {}
