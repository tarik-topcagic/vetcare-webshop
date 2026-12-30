import { StockStatus } from '../../../core/models/product';
import { OrderEmailState } from './order-labels';

export interface AdminDashboardCounts {
  activeProducts: number;
  onSale: number;
  upcomingSales: number;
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

export type AdminProductStatus =
  | 'all'
  | 'active'
  | 'hidden'
  | 'onSale'
  | 'unavailable'
  | 'limited'
  | 'priceOnRequest'
  | 'featured'
  | 'noImage'
  | 'noCategory'
  | 'attention';

export type AdminProductSort = 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc' | 'newest' | 'updated';

export type AdminSaleState = 'none' | 'active' | 'upcoming';

export interface AdminProductListItem {
  id: number;
  name: string;
  brand: string | null;
  thumbnailUrl: string | null;
  price: number | null;
  effectivePrice: number | null;
  salePrice: number | null;
  saleState: AdminSaleState;
  discountPercent: number | null;
  saleEndsOn: string | null;
  saleStartsOn: string | null;
  daysUntilStart: number | null;
  priceOnRequest: boolean;
  stockStatus: StockStatus;
  isActive: boolean;
  isFeatured: boolean;
  categories: string[];
  problems: string[];
  requiresPrescription: boolean;
}

export interface AdminProductsResult {
  items: AdminProductListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusCounts: Record<string, number>;
}

export interface AdminCategory {
  id: number;
  name: string;
  slug: string;
  productCount: number;
}

export interface AdminProductsQuery {
  q?: string;
  category?: string;
  status?: AdminProductStatus;
  sort?: AdminProductSort;
  page?: number;
  pageSize?: number;
}

export interface AdminQuickUpdate {
  isActive?: boolean;
  isFeatured?: boolean;
  stockStatus?: StockStatus;
}

export interface AdminProductDetail {
  id: number;
  name: string;
  slug: string;
  brand: string | null;
  packageSize: string | null;
  description: string;
  categoryIds: number[];
  variantGroup: string | null;
  price: number | null;
  priceOnRequest: boolean;
  salePrice: number | null;
  saleStartDate: string | null;
  saleEndDate: string | null;
  stockStatus: StockStatus;
  isActive: boolean;
  isFeatured: boolean;
  requiresPrescription: boolean;
  imageUrl: string | null;
  updatedAt: string;
}

export interface AdminProductSaveRequest {
  name: string;
  brand: string | null;
  packageSize: string | null;
  description: string | null;
  categoryIds: number[];
  variantGroup: string | null;
  price: number | null;
  priceOnRequest: boolean;
  salePrice: number | null;
  saleStartDate: string | null;
  saleEndDate: string | null;
  stockStatus: StockStatus;
  isActive: boolean;
  isFeatured: boolean;
  requiresPrescription: boolean;
  updatedAt: string | null;
}

export interface AdminProductSaveResponse {
  product: AdminProductDetail;
  nameWarning: string | null;
}

export interface AdminFieldErrorsResponse {
  errors: Record<string, string[]>;
}

export interface AdminProductImageResult {
  imageUrl: string | null;
  updatedAt: string;
}

export interface AdminVariantGroup {
  name: string;
  productCount: number;
}

export interface AdminVariantGroupMember {
  id: number;
  name: string;
  packageSize: string | null;
}

export interface AdminPricingPreviewRequest {
  price: number | null;
  priceOnRequest: boolean;
  salePrice: number | null;
  saleStartDate: string | null;
  saleEndDate: string | null;
}

export interface AdminMessageListItem {
  id: number;
  createdAt: string;
  name: string;
  topic: string;
  preview: string;
  isRead: boolean;
  emailSent: boolean;
  emailFailed: boolean;
  emailState: OrderEmailState;
}

export interface AdminMessagesResult {
  items: AdminMessageListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  unreadCount: number;
}

export interface AdminMessagesQuery {
  q?: string;
  unread?: boolean;
  page?: number;
  pageSize?: number;
}

export interface AdminMessageDetail {
  id: number;
  createdAt: string;
  name: string;
  phone: string | null;
  email: string | null;
  topic: string;
  message: string;
  isRead: boolean;
  emailSentAt: string | null;
  emailError: string | null;
  emailState: OrderEmailState;
}

export interface AdminMessageUnreadCount {
  unreadCount: number;
}

export interface AdminMessageReadState {
  id: number;
  isRead: boolean;
  unreadCount: number;
}

export interface AdminPricingPreview {
  state: AdminSaleState;
  currentPrice: number | null;
  regularPrice: number | null;
  salePrice: number | null;
  discountPercent: number | null;
  savings: number | null;
  saleStartDate: string | null;
  saleEndDate: string | null;
  daysUntilStart: number | null;
  priceOnRequest: boolean;
}
