package com.ordynex.inventory.exception;

public class InsufficientStockException extends RuntimeException {

    public InsufficientStockException() {
        super("Insufficient available stock");
    }
}
