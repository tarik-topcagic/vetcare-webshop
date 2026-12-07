import { StockStatus } from '../../../core/models/product';

export interface AdminDashboardCounts {
  activeProducts: number;
  onSale: number;
  unavailable: number;
  priceOnRequest: number;
  needsAttention: number;
}

export interface AdminAttentionItem {
  id: number;
  name: string;
  slug: string;
  problems: string[];
}

export interface AdminRecentProduct {
  id: number;
  name: string;
  slug: string;
  price: number | null;
  priceOnRequest: boolean;
  stockStatus: StockStatus;
  mainImageUrl: string | null;
}

export interface AdminDashboard {
  counts: AdminDashboardCounts;
  attention: AdminAttentionItem[];
  recent: AdminRecentProduct[];
}
