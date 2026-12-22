
package com.ordynex.inventory.service;

import com.ordynex.inventory.dto.CreateInventoryRequest;
import com.ordynex.inventory.entity.Inventory;
import com.ordynex.inventory.repository.InventoryRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.dao.DataIntegrityViolationException;

import java.util.List;

@Service
public class InventoryService {

    private final InventoryRepository repository;

    public InventoryService(InventoryRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public Inventory createInventory(CreateInventoryRequest request) {

        if (repository.existsBySku(request.sku())) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT, "SKU already exists"
            );
        }

        Inventory inventory = new Inventory();

        inventory.setSku(request.sku());
        inventory.setProductName(request.productName());
        inventory.setAvailableQuantity(request.availableQuantity());
        inventory.setReservedQuantity(0);

        try {
            return repository.saveAndFlush(inventory);
        } catch (DataIntegrityViolationException ex) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT, "Inventory constraint violation", ex
            );
        }
    }

    @Transactional(readOnly = true)
    public List<Inventory> getAllInventory() {
        return repository.findAll();
    }

    @Transactional(readOnly = true)
    public Inventory getInventoryBySku(String sku) {

        return repository.findBySku(sku)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND, "Product not found"
            ));
    }
}
