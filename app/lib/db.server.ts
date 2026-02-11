import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, "../../data/inventory.db");

// Ensure data directory exists
import fs from "fs";
const dataDir = path.dirname(dbPath);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS shops (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_domain TEXT UNIQUE NOT NULL,
    access_token TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL,
    global_threshold INTEGER DEFAULT 10,
    email_notifications INTEGER DEFAULT 1,
    webhook_url TEXT,
    notification_email TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (shop_id) REFERENCES shops(id)
  );

  CREATE TABLE IF NOT EXISTS product_thresholds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL,
    product_id TEXT NOT NULL,
    variant_id TEXT,
    threshold INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(shop_id, product_id, variant_id),
    FOREIGN KEY (shop_id) REFERENCES shops(id)
  );

  CREATE TABLE IF NOT EXISTS inventory_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL,
    product_id TEXT NOT NULL,
    variant_id TEXT NOT NULL,
    inventory_quantity INTEGER NOT NULL,
    recorded_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (shop_id) REFERENCES shops(id)
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL,
    product_id TEXT NOT NULL,
    variant_id TEXT,
    product_title TEXT,
    variant_title TEXT,
    current_quantity INTEGER NOT NULL,
    threshold INTEGER NOT NULL,
    alert_type TEXT NOT NULL,
    sent_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (shop_id) REFERENCES shops(id)
  );

  CREATE INDEX IF NOT EXISTS idx_inventory_snapshots_product ON inventory_snapshots(shop_id, product_id, variant_id);
  CREATE INDEX IF NOT EXISTS idx_alerts_shop ON alerts(shop_id, sent_at);
`);

export { db };

// Shop functions
export function getOrCreateShop(shopDomain: string): { id: number; shop_domain: string } {
  const existing = db.prepare("SELECT * FROM shops WHERE shop_domain = ?").get(shopDomain) as { id: number; shop_domain: string } | undefined;
  if (existing) return existing;
  
  const result = db.prepare("INSERT INTO shops (shop_domain) VALUES (?)").run(shopDomain);
  return { id: result.lastInsertRowid as number, shop_domain: shopDomain };
}

export function updateShopToken(shopDomain: string, accessToken: string) {
  db.prepare("UPDATE shops SET access_token = ? WHERE shop_domain = ?").run(accessToken, shopDomain);
}

// Settings functions
export interface ShopSettings {
  id: number;
  shop_id: number;
  global_threshold: number;
  email_notifications: number;
  webhook_url: string | null;
  notification_email: string | null;
}

export function getSettings(shopId: number): ShopSettings | null {
  return db.prepare("SELECT * FROM settings WHERE shop_id = ?").get(shopId) as ShopSettings | null;
}

export function upsertSettings(shopId: number, settings: Partial<ShopSettings>) {
  const existing = getSettings(shopId);
  if (existing) {
    const updates: string[] = [];
    const values: (string | number | null)[] = [];
    
    if (settings.global_threshold !== undefined) {
      updates.push("global_threshold = ?");
      values.push(settings.global_threshold);
    }
    if (settings.email_notifications !== undefined) {
      updates.push("email_notifications = ?");
      values.push(settings.email_notifications);
    }
    if (settings.webhook_url !== undefined) {
      updates.push("webhook_url = ?");
      values.push(settings.webhook_url);
    }
    if (settings.notification_email !== undefined) {
      updates.push("notification_email = ?");
      values.push(settings.notification_email);
    }
    updates.push("updated_at = CURRENT_TIMESTAMP");
    values.push(shopId);
    
    db.prepare(`UPDATE settings SET ${updates.join(", ")} WHERE shop_id = ?`).run(...values);
  } else {
    db.prepare(`
      INSERT INTO settings (shop_id, global_threshold, email_notifications, webhook_url, notification_email)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      shopId,
      settings.global_threshold ?? 10,
      settings.email_notifications ?? 1,
      settings.webhook_url ?? null,
      settings.notification_email ?? null
    );
  }
}

// Product threshold functions
export interface ProductThreshold {
  id: number;
  shop_id: number;
  product_id: string;
  variant_id: string | null;
  threshold: number;
}

export function getProductThresholds(shopId: number): ProductThreshold[] {
  return db.prepare("SELECT * FROM product_thresholds WHERE shop_id = ?").all(shopId) as ProductThreshold[];
}

export function setProductThreshold(shopId: number, productId: string, variantId: string | null, threshold: number) {
  db.prepare(`
    INSERT INTO product_thresholds (shop_id, product_id, variant_id, threshold)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(shop_id, product_id, variant_id) DO UPDATE SET threshold = ?
  `).run(shopId, productId, variantId, threshold, threshold);
}

export function deleteProductThreshold(shopId: number, productId: string, variantId: string | null) {
  db.prepare("DELETE FROM product_thresholds WHERE shop_id = ? AND product_id = ? AND (variant_id = ? OR (variant_id IS NULL AND ? IS NULL))").run(shopId, productId, variantId, variantId);
}

// Inventory snapshot functions
export function recordInventorySnapshot(shopId: number, productId: string, variantId: string, quantity: number) {
  db.prepare(`
    INSERT INTO inventory_snapshots (shop_id, product_id, variant_id, inventory_quantity)
    VALUES (?, ?, ?, ?)
  `).run(shopId, productId, variantId, quantity);
}

export interface InventorySnapshot {
  inventory_quantity: number;
  recorded_at: string;
}

export function getInventoryHistory(shopId: number, productId: string, variantId: string, days: number = 30): InventorySnapshot[] {
  return db.prepare(`
    SELECT inventory_quantity, recorded_at 
    FROM inventory_snapshots 
    WHERE shop_id = ? AND product_id = ? AND variant_id = ? 
    AND recorded_at >= datetime('now', '-' || ? || ' days')
    ORDER BY recorded_at ASC
  `).all(shopId, productId, variantId, days) as InventorySnapshot[];
}

// Alert functions
export interface Alert {
  id: number;
  shop_id: number;
  product_id: string;
  variant_id: string | null;
  product_title: string;
  variant_title: string | null;
  current_quantity: number;
  threshold: number;
  alert_type: string;
  sent_at: string;
}

export function createAlert(
  shopId: number,
  productId: string,
  variantId: string | null,
  productTitle: string,
  variantTitle: string | null,
  currentQuantity: number,
  threshold: number,
  alertType: "low_stock" | "out_of_stock"
) {
  db.prepare(`
    INSERT INTO alerts (shop_id, product_id, variant_id, product_title, variant_title, current_quantity, threshold, alert_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(shopId, productId, variantId, productTitle, variantTitle, currentQuantity, threshold, alertType);
}

export function getRecentAlerts(shopId: number, limit: number = 50): Alert[] {
  return db.prepare(`
    SELECT * FROM alerts 
    WHERE shop_id = ? 
    ORDER BY sent_at DESC 
    LIMIT ?
  `).all(shopId, limit) as Alert[];
}

// Calculate sales velocity (units sold per day)
export function calculateSalesVelocity(shopId: number, productId: string, variantId: string, days: number = 14): number {
  const snapshots = getInventoryHistory(shopId, productId, variantId, days);
  if (snapshots.length < 2) return 0;
  
  let totalSold = 0;
  for (let i = 1; i < snapshots.length; i++) {
    const diff = snapshots[i - 1].inventory_quantity - snapshots[i].inventory_quantity;
    if (diff > 0) totalSold += diff; // Only count decreases (sales)
  }
  
  const firstDate = new Date(snapshots[0].recorded_at);
  const lastDate = new Date(snapshots[snapshots.length - 1].recorded_at);
  const daysDiff = Math.max(1, (lastDate.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24));
  
  return totalSold / daysDiff;
}
