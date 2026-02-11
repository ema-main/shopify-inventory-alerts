import { json, type ActionFunctionArgs } from "@remix-run/node";
import { getOrCreateShop, recordInventorySnapshot } from "~/lib/db.server";

// POST /api/webhook
// Receives Shopify inventory webhooks to track inventory changes
export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, { status: 405 });
  }
  
  // In production, verify Shopify webhook HMAC signature
  // const hmac = request.headers.get("X-Shopify-Hmac-Sha256");
  // const shopDomain = request.headers.get("X-Shopify-Shop-Domain");
  
  try {
    const payload = await request.json();
    
    // Handle different webhook topics
    const topic = request.headers.get("X-Shopify-Topic");
    
    switch (topic) {
      case "inventory_levels/update": {
        // Inventory level was updated
        const { inventory_item_id, available, location_id } = payload;
        
        // In production, look up the product/variant from inventory_item_id
        // For now, we'll log and acknowledge
        console.log(`Inventory update: item ${inventory_item_id} = ${available} at location ${location_id}`);
        
        // Record snapshot for tracking
        // recordInventorySnapshot(shopId, productId, variantId, available);
        
        return json({ received: true, topic });
      }
      
      case "inventory_items/update": {
        // Inventory item details were updated
        console.log("Inventory item update:", payload);
        return json({ received: true, topic });
      }
      
      case "products/update": {
        // Product was updated - might include inventory changes
        const { id, title, variants } = payload;
        console.log(`Product update: ${title} (${id})`);
        
        if (variants) {
          for (const variant of variants) {
            console.log(`  Variant ${variant.id}: ${variant.inventory_quantity} in stock`);
          }
        }
        
        return json({ received: true, topic });
      }
      
      case "app/uninstalled": {
        // App was uninstalled - clean up shop data
        const shopDomain = request.headers.get("X-Shopify-Shop-Domain");
        console.log(`App uninstalled from: ${shopDomain}`);
        // In production, mark shop as inactive or clean up data
        return json({ received: true, topic });
      }
      
      default: {
        console.log(`Unknown webhook topic: ${topic}`, payload);
        return json({ received: true, topic: topic || "unknown" });
      }
    }
  } catch (error) {
    console.error("Webhook processing failed:", error);
    return json(
      { error: "Webhook processing failed", details: String(error) },
      { status: 500 }
    );
  }
}

// GET for webhook verification/info
export async function loader() {
  return json({
    status: "ok",
    endpoint: "/api/webhook",
    supportedTopics: [
      "inventory_levels/update",
      "inventory_items/update",
      "products/update",
      "app/uninstalled",
    ],
    description: "Shopify webhook receiver for inventory tracking",
  });
}
