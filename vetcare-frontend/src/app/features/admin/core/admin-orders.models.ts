import { OrderEmailState, OrderStatus } from './order-labels';

export interface AdminOrderListItem {
  id: number;
  orderNumber: string;
  createdAt: string;
  customerName: string;
  city: string;
  total: number;
  lineCount: number;
  pieceCount: number;
  status: OrderStatus;
  ownerEmail: OrderEmailState;
  customerEmail: OrderEmailState;
  hasPrescriptionItems: boolean;
}

export interface AdminOrdersResult {
  items: AdminOrderListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusCounts: Record<string, number>;
  newOrders: number;
}

export interface AdminOrdersQuery {
  q?: string;
  status?: OrderStatus;
  page?: number;
  pageSize?: number;
}

export interface AdminOrderLine {
  id: number;
  productId: number | null;
  name: string;
  packageSize: string | null;
  unitPrice: number;
  isSalePrice: boolean;
  quantity: number;
  lineTotal: number;
  requiresPrescription: boolean;
}

export interface AdminOrderEmails {
  ownerEmailSentAt: string | null;
  ownerEmailError: string | null;
  customerEmailSentAt: string | null;
  customerEmailError: string | null;
  ownerEmailSending: boolean;
  customerEmailSending: boolean;
}

export interface AdminOrderDetail {
  id: number;
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  statusChangedAt: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  address: string;
  city: string;
  note: string | null;
  total: number;
  items: AdminOrderLine[];
  emails: AdminOrderEmails;
  hasPrescriptionItems: boolean;
}

export interface AdminOrderStatusResult {
  id: number;
  status: OrderStatus;
  statusChangedAt: string | null;
  newOrders: number;
}

export interface AdminOrderNewCount {
  newOrders: number;
}

export interface AdminOrderResendResult {
  emails: AdminOrderEmails;
  ownerAttempted: boolean;
  customerAttempted: boolean;
}
