import type { CustomerOrderHistory, Order, OrderStatus } from "@kiranabar/types";
import { apiClient } from "../lib/api-client";

export function fetchOrder(id: string): Promise<Order> {
  return apiClient.get<Order>(`/orders/${id}`);
}

/** How the other orders to this order's mobile number went. */
export function fetchCustomerHistory(id: string): Promise<CustomerOrderHistory> {
  return apiClient.get<CustomerOrderHistory>(`/orders/${id}/customer-history`);
}

/** Admin-only. Only the moves in ORDER_ACTIONS (./status) are allowed. */
export function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  return apiClient.patch<Order>(`/orders/${id}/status`, { status });
}
