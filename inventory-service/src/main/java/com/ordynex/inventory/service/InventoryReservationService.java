package com.ordynex.inventory.service;

import com.ordynex.inventory.dto.ReserveInventoryRequest;
import com.ordynex.inventory.dto.ReservationResponse;
import com.ordynex.inventory.entity.Inventory;
import com.ordynex.inventory.entity.InventoryReservation;
import com.ordynex.inventory.entity.ReservationStatus;
import com.ordynex.inventory.repository.InventoryRepository;
import com.ordynex.inventory.repository.InventoryReservationRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;
import java.util.Optional;

@Service
public class InventoryReservationService {

    private final InventoryRepository inventoryRepository;

    private final InventoryReservationRepository
        reservationRepository;

    public InventoryReservationService(
            InventoryRepository inventoryRepository,
            InventoryReservationRepository reservationRepository) {

        this.inventoryRepository = inventoryRepository;
        this.reservationRepository = reservationRepository;
    }

    @Transactional
    public ReservationResponse reserveInventory(
            ReserveInventoryRequest request) {

        if (request.orderId() == null ||
            request.sku() == null ||
            request.sku().isBlank() ||
            request.quantity() <= 0) {

            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Invalid reservation request"
            );
        }

        // Acquire exclusive database row lock
        Inventory inventory = lockInventory(request.sku());

        // Prevent duplicate reservations
        Optional<InventoryReservation> existing =
            reservationRepository.findByOrderIdAndInventory_Id(
                request.orderId(),
                inventory.getId()
            );

        if (existing.isPresent()) {

            InventoryReservation reservation = existing.get();

            if (reservation.getQuantity() != request.quantity()) {
                throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Order already has a different reservation quantity"
                );
            }

            return toResponse(reservation, inventory);
        }

        // Prevent overselling
        if (inventory.getAvailableQuantity() < request.quantity()) {

            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Insufficient available stock"
            );
        }

        inventory.setAvailableQuantity(
            inventory.getAvailableQuantity() - request.quantity()
        );

        inventory.setReservedQuantity(
            inventory.getReservedQuantity() + request.quantity()
        );

        InventoryReservation reservation =
            new InventoryReservation(
                request.orderId(),
                inventory,
                request.quantity()
            );

        inventoryRepository.save(inventory);

        reservation = reservationRepository.saveAndFlush(reservation);

        return toResponse(reservation, inventory);
    }

    @Transactional
    public ReservationResponse confirmReservation(
            UUID orderId, String sku) {

        Inventory inventory = lockInventory(sku);

        InventoryReservation reservation =
            findReservation(orderId, inventory.getId());

        if (reservation.getStatus() == ReservationStatus.CONFIRMED) {
            return toResponse(reservation, inventory);
        }

        if (reservation.getStatus() != ReservationStatus.PENDING) {

            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Only pending reservations can be confirmed"
            );
        }

        inventory.setReservedQuantity(
            inventory.getReservedQuantity()
                - reservation.getQuantity()
        );

        reservation.setStatus(ReservationStatus.CONFIRMED);

        return toResponse(reservation, inventory);
    }

    @Transactional
    public ReservationResponse releaseReservation(
            UUID orderId, String sku) {

        Inventory inventory = lockInventory(sku);

        InventoryReservation reservation =
            findReservation(orderId, inventory.getId());

        if (reservation.getStatus() == ReservationStatus.RELEASED) {
            return toResponse(reservation, inventory);
        }

        if (reservation.getStatus() != ReservationStatus.PENDING) {

            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Only pending reservations can be released"
            );
        }

        inventory.setAvailableQuantity(
            inventory.getAvailableQuantity()
                + reservation.getQuantity()
        );

        inventory.setReservedQuantity(
            inventory.getReservedQuantity()
                - reservation.getQuantity()
        );

        reservation.setStatus(ReservationStatus.RELEASED);

        return toResponse(reservation, inventory);
    }

    private Inventory lockInventory(String sku) {

        return inventoryRepository.findBySkuForUpdate(sku)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Product not found"
            ));
    }

    private InventoryReservation findReservation(
            UUID orderId, Long inventoryId) {

        return reservationRepository
            .findByOrderIdAndInventory_Id(orderId, inventoryId)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Reservation not found"
            ));
    }

    private ReservationResponse toResponse(
            InventoryReservation reservation,
            Inventory inventory) {

        return new ReservationResponse(
            reservation.getId(),
            reservation.getOrderId(),
            inventory.getSku(),
            reservation.getQuantity(),
            reservation.getStatus(),
            inventory.getAvailableQuantity(),
            inventory.getReservedQuantity()
        );
    }
}