package com.ordynex.inventory.controller;

import com.ordynex.inventory.dto.ReserveInventoryRequest;
import com.ordynex.inventory.dto.ReservationResponse;
import com.ordynex.inventory.service.InventoryReservationService;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/reservations")
public class InventoryReservationController {

    private final InventoryReservationService service;

    public InventoryReservationController(
            InventoryReservationService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<ReservationResponse> reserve(
            @Valid @RequestBody ReserveInventoryRequest request) {

        return ResponseEntity.ok(
            service.reserveInventory(request)
        );
    }

    @PostMapping("/confirm")
    public ResponseEntity<ReservationResponse> confirm(
            @RequestParam("orderId") UUID orderId,
            @RequestParam("sku") String sku) {

        return ResponseEntity.ok(
            service.confirmReservation(orderId, sku)
        );
    }

    @PostMapping("/release")
    public ResponseEntity<ReservationResponse> release(
            @RequestParam("orderId") UUID orderId,
            @RequestParam("sku") String sku) {

        return ResponseEntity.ok(
            service.releaseReservation(orderId, sku)
        );
    }
}