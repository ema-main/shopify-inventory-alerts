import { json, type ActionFunctionArgs } from "@remix-run/node";
import { getOrCreateShop } from "~/lib/db.server";
import { checkAndAlert } from "~/lib/inventory.server";

const MOCK_SHOP = "demo-store.myshopify.com";
const MOCK_TOKEN = "mock-token";

// POST /api/check-inventory
// This endpoint can be called by a cron job to check inventory and send alerts
export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, { status: 405 });
  }
  
  // In production, verify webhook signature or API key
  const authHeader = request.headers.get("Authorization");
  const expectedKey = process.env.INVENTORY_CHECK_API_KEY;
  
  if (expectedKey && authHeader !== `Bearer ${expectedKey}`) {
    return json({ error: "Unauthorized" }, { status: 401 });
  }
  
  try {
    const shop = getOrCreateShop(MOCK_SHOP);
    const result = await checkAndAlert(shop.id, MOCK_SHOP, MOCK_TOKEN);
    
    return json({
      success: true,
      alerts: {
        lowStock: result.lowStock,
        outOfStock: result.outOfStock,
      },
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Inventory check failed:", error);
    return json(
      { error: "Inventory check failed", details: String(error) },
      { status: 500 }
    );
  }
}

// GET for health check
export async function loader() {
  return json({
    status: "ok",
    endpoint: "/api/check-inventory",
    method: "POST",
    description: "Trigger inventory check and send alerts",
  });
}
