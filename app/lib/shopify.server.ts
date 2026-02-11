// Mock Shopify API client for development
// In production, replace with actual @shopify/shopify-api integration

export interface ShopifyProduct {
  id: string;
  title: string;
  status: string;
  variants: ShopifyVariant[];
  images: { src: string }[];
}

export interface ShopifyVariant {
  id: string;
  title: string;
  sku: string;
  inventory_quantity: number;
  price: string;
  product_id: string;
}

export interface InventoryLevel {
  inventory_item_id: string;
  location_id: string;
  available: number;
}

// Mock data for development
const mockProducts: ShopifyProduct[] = [
  {
    id: "gid://shopify/Product/1",
    title: "Classic T-Shirt",
    status: "active",
    images: [{ src: "https://via.placeholder.com/100" }],
    variants: [
      { id: "gid://shopify/ProductVariant/1", title: "Small / Black", sku: "TSHIRT-S-BLK", inventory_quantity: 5, price: "29.99", product_id: "gid://shopify/Product/1" },
      { id: "gid://shopify/ProductVariant/2", title: "Medium / Black", sku: "TSHIRT-M-BLK", inventory_quantity: 12, price: "29.99", product_id: "gid://shopify/Product/1" },
      { id: "gid://shopify/ProductVariant/3", title: "Large / Black", sku: "TSHIRT-L-BLK", inventory_quantity: 0, price: "29.99", product_id: "gid://shopify/Product/1" },
    ],
  },
  {
    id: "gid://shopify/Product/2",
    title: "Premium Hoodie",
    status: "active",
    images: [{ src: "https://via.placeholder.com/100" }],
    variants: [
      { id: "gid://shopify/ProductVariant/4", title: "Small / Navy", sku: "HOODIE-S-NVY", inventory_quantity: 3, price: "59.99", product_id: "gid://shopify/Product/2" },
      { id: "gid://shopify/ProductVariant/5", title: "Medium / Navy", sku: "HOODIE-M-NVY", inventory_quantity: 8, price: "59.99", product_id: "gid://shopify/Product/2" },
      { id: "gid://shopify/ProductVariant/6", title: "Large / Navy", sku: "HOODIE-L-NVY", inventory_quantity: 0, price: "59.99", product_id: "gid://shopify/Product/2" },
    ],
  },
  {
    id: "gid://shopify/Product/3",
    title: "Running Shoes",
    status: "active",
    images: [{ src: "https://via.placeholder.com/100" }],
    variants: [
      { id: "gid://shopify/ProductVariant/7", title: "US 8", sku: "SHOES-8", inventory_quantity: 15, price: "89.99", product_id: "gid://shopify/Product/3" },
      { id: "gid://shopify/ProductVariant/8", title: "US 9", sku: "SHOES-9", inventory_quantity: 7, price: "89.99", product_id: "gid://shopify/Product/3" },
      { id: "gid://shopify/ProductVariant/9", title: "US 10", sku: "SHOES-10", inventory_quantity: 2, price: "89.99", product_id: "gid://shopify/Product/3" },
    ],
  },
  {
    id: "gid://shopify/Product/4",
    title: "Leather Wallet",
    status: "active",
    images: [{ src: "https://via.placeholder.com/100" }],
    variants: [
      { id: "gid://shopify/ProductVariant/10", title: "Brown", sku: "WALLET-BRN", inventory_quantity: 25, price: "49.99", product_id: "gid://shopify/Product/4" },
      { id: "gid://shopify/ProductVariant/11", title: "Black", sku: "WALLET-BLK", inventory_quantity: 0, price: "49.99", product_id: "gid://shopify/Product/4" },
    ],
  },
  {
    id: "gid://shopify/Product/5",
    title: "Wireless Earbuds",
    status: "active",
    images: [{ src: "https://via.placeholder.com/100" }],
    variants: [
      { id: "gid://shopify/ProductVariant/12", title: "White", sku: "EARBUDS-WHT", inventory_quantity: 50, price: "79.99", product_id: "gid://shopify/Product/5" },
      { id: "gid://shopify/ProductVariant/13", title: "Black", sku: "EARBUDS-BLK", inventory_quantity: 4, price: "79.99", product_id: "gid://shopify/Product/5" },
    ],
  },
];

export async function getProducts(_shopDomain: string, _accessToken: string): Promise<ShopifyProduct[]> {
  // Simulate API delay
  await new Promise((resolve) => setTimeout(resolve, 100));
  return mockProducts;
}

export async function getProductById(_shopDomain: string, _accessToken: string, productId: string): Promise<ShopifyProduct | null> {
  await new Promise((resolve) => setTimeout(resolve, 50));
  return mockProducts.find((p) => p.id === productId) || null;
}

export async function getAllVariantsWithInventory(_shopDomain: string, _accessToken: string): Promise<(ShopifyVariant & { product_title: string })[]> {
  await new Promise((resolve) => setTimeout(resolve, 100));
  
  const variants: (ShopifyVariant & { product_title: string })[] = [];
  for (const product of mockProducts) {
    for (const variant of product.variants) {
      variants.push({
        ...variant,
        product_title: product.title,
      });
    }
  }
  return variants;
}

// Helper to extract numeric ID from Shopify GID
export function extractId(gid: string): string {
  const parts = gid.split("/");
  return parts[parts.length - 1];
}
