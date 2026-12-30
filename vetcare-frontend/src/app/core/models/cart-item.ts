export interface CartItem {
  productId: number;
  name: string;
  slug: string;
  price: number;
  oldPrice?: number | null;
  packageSize?: string | null;
  imageUrl: string | null;
  requiresPrescription?: boolean;
  quantity: number;
}
