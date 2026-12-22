
package com.ordynex.inventory.controller;

import com.ordynex.inventory.dto.CreateInventoryRequest;
import com.ordynex.inventory.entity.Inventory;
import com.ordynex.inventory.service.InventoryService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/inventory")
public class InventoryController {

    private final InventoryService service;

    public InventoryController(InventoryService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Inventory createInventory(
            @Valid @RequestBody CreateInventoryRequest request) {

        return service.createInventory(request);
    }

    @GetMapping
    public List<Inventory> getAllInventory() {
        return service.getAllInventory();
    }

    @GetMapping("/{sku}")
    public Inventory getInventoryBySku(
            @PathVariable String sku) {

        return service.getInventoryBySku(sku);
    }
}
