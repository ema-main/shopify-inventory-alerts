import {
  getSettings,
  getProductThresholds,
  createAlert,
  calculateSalesVelocity,
  type ShopSettings,
  type ProductThreshold,
} from "./db.server";
import { getAllVariantsWithInventory, type ShopifyVariant } from "./shopify.server";

export interface InventoryItem {
  productId: string;
  variantId: string;
  productTitle: string;
  variantTitle: string;
  sku: string;
  currentQuantity: number;
  threshold: number;
  status: "ok" | "low" | "out_of_stock";
  daysUntilStockout: number | null;
  salesVelocity: number;
}

export interface InventoryHealthScore {
  score: number; // 0-100
  rating: "excellent" | "good" | "fair" | "poor" | "critical";
  totalProducts: number;
  healthyProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  atRiskProducts: number; // Products that will run out within 7 days
}

export async function analyzeInventory(
  shopId: number,
  shopDomain: string,
  accessToken: string
): Promise<InventoryItem[]> {
  const settings = getSettings(shopId) || { global_threshold: 10 } as ShopSettings;
  const productThresholds = getProductThresholds(shopId);
  const thresholdMap = new Map<string, number>();
  
  for (const pt of productThresholds) {
    const key = pt.variant_id ? `${pt.product_id}:${pt.variant_id}` : pt.product_id;
    thresholdMap.set(key, pt.threshold);
  }
  
  const variants = await getAllVariantsWithInventory(shopDomain, accessToken);
  const items: InventoryItem[] = [];
  
  for (const variant of variants) {
    // Get threshold: variant-specific > product-specific > global
    const variantKey = `${variant.product_id}:${variant.id}`;
    const productKey = variant.product_id;
    const threshold = thresholdMap.get(variantKey) ?? thresholdMap.get(productKey) ?? settings.global_threshold;
    
    // Calculate sales velocity and days until stockout
    const salesVelocity = calculateSalesVelocity(shopId, variant.product_id, variant.id);
    const daysUntilStockout = salesVelocity > 0 
      ? Math.round(variant.inventory_quantity / salesVelocity)
      : null;
    
    // Determine status
    let status: "ok" | "low" | "out_of_stock";
    if (variant.inventory_quantity <= 0) {
      status = "out_of_stock";
    } else if (variant.inventory_quantity <= threshold) {
      status = "low";
    } else {
      status = "ok";
    }
    
    items.push({
      productId: variant.product_id,
      variantId: variant.id,
      productTitle: variant.product_title,
      variantTitle: variant.title,
      sku: variant.sku,
      currentQuantity: variant.inventory_quantity,
      threshold,
      status,
      daysUntilStockout,
      salesVelocity: Math.round(salesVelocity * 10) / 10, // Round to 1 decimal
    });
  }
  
  return items;
}

export function calculateHealthScore(items: InventoryItem[]): InventoryHealthScore {
  const totalProducts = items.length;
  if (totalProducts === 0) {
    return {
      score: 100,
      rating: "excellent",
      totalProducts: 0,
      healthyProducts: 0,
      lowStockProducts: 0,
      outOfStockProducts: 0,
      atRiskProducts: 0,
    };
  }
  
  const healthyProducts = items.filter((i) => i.status === "ok").length;
  const lowStockProducts = items.filter((i) => i.status === "low").length;
  const outOfStockProducts = items.filter((i) => i.status === "out_of_stock").length;
  const atRiskProducts = items.filter((i) => i.daysUntilStockout !== null && i.daysUntilStockout <= 7).length;
  
  // Score calculation:
  // - Healthy products contribute 100 points each
  // - Low stock products contribute 50 points each
  // - Out of stock products contribute 0 points
  // - Bonus penalty for at-risk products
  const baseScore = (
    (healthyProducts * 100) +
    (lowStockProducts * 50) +
    (outOfStockProducts * 0)
  ) / totalProducts;
  
  // Apply at-risk penalty (up to 20 points)
  const atRiskPenalty = Math.min(20, (atRiskProducts / totalProducts) * 40);
  const score = Math.max(0, Math.round(baseScore - atRiskPenalty));
  
  // Determine rating
  let rating: InventoryHealthScore["rating"];
  if (score >= 90) rating = "excellent";
  else if (score >= 75) rating = "good";
  else if (score >= 50) rating = "fair";
  else if (score >= 25) rating = "poor";
  else rating = "critical";
  
  return {
    score,
    rating,
    totalProducts,
    healthyProducts,
    lowStockProducts,
    outOfStockProducts,
    atRiskProducts,
  };
}

export function getLowStockItems(items: InventoryItem[]): InventoryItem[] {
  return items.filter((i) => i.status === "low").sort((a, b) => a.currentQuantity - b.currentQuantity);
}

export function getOutOfStockItems(items: InventoryItem[]): InventoryItem[] {
  return items.filter((i) => i.status === "out_of_stock");
}

export function getRestockPredictions(items: InventoryItem[]): InventoryItem[] {
  return items
    .filter((i) => i.daysUntilStockout !== null && i.status !== "out_of_stock")
    .sort((a, b) => (a.daysUntilStockout ?? Infinity) - (b.daysUntilStockout ?? Infinity));
}

// Check inventory and create alerts if needed
export async function checkAndAlert(
  shopId: number,
  shopDomain: string,
  accessToken: string
): Promise<{ lowStock: number; outOfStock: number }> {
  const items = await analyzeInventory(shopId, shopDomain, accessToken);
  const settings = getSettings(shopId);
  
  let lowStock = 0;
  let outOfStock = 0;
  
  for (const item of items) {
    if (item.status === "out_of_stock") {
      outOfStock++;
      createAlert(
        shopId,
        item.productId,
        item.variantId,
        item.productTitle,
        item.variantTitle,
        item.currentQuantity,
        item.threshold,
        "out_of_stock"
      );
    } else if (item.status === "low") {
      lowStock++;
      createAlert(
        shopId,
        item.productId,
        item.variantId,
        item.productTitle,
        item.variantTitle,
        item.currentQuantity,
        item.threshold,
        "low_stock"
      );
    }
  }
  
  // Send notifications if enabled
  if (settings?.email_notifications && settings.notification_email) {
    // In production, integrate with email service
    console.log(`Would send email to ${settings.notification_email}: ${lowStock} low stock, ${outOfStock} out of stock`);
  }
  
  if (settings?.webhook_url) {
    // In production, send webhook
    console.log(`Would send webhook to ${settings.webhook_url}`);
  }
  
  return { lowStock, outOfStock };
}
