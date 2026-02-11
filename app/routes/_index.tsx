import { json, type LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import {
  AppProvider,
  Page,
  Layout,
  Card,
  Text,
  BlockStack,
  InlineGrid,
  Badge,
  Box,
  ProgressBar,
  DataTable,
  EmptyState,
  Banner,
  InlineStack,
  Button,
} from "@shopify/polaris";
import {
  AlertCircleIcon,
  PackageIcon,
  ChartVerticalIcon,
  SettingsIcon,
} from "@shopify/polaris-icons";
import { getOrCreateShop, getSettings, getRecentAlerts } from "~/lib/db.server";
import {
  analyzeInventory,
  calculateHealthScore,
  getLowStockItems,
  getOutOfStockItems,
  getRestockPredictions,
} from "~/lib/inventory.server";

// Mock shop for development
const MOCK_SHOP = "demo-store.myshopify.com";
const MOCK_TOKEN = "mock-token";

export async function loader({ request }: LoaderFunctionArgs) {
  const shop = getOrCreateShop(MOCK_SHOP);
  const settings = getSettings(shop.id);
  const items = await analyzeInventory(shop.id, MOCK_SHOP, MOCK_TOKEN);
  const healthScore = calculateHealthScore(items);
  const lowStockItems = getLowStockItems(items);
  const outOfStockItems = getOutOfStockItems(items);
  const restockPredictions = getRestockPredictions(items).slice(0, 5);
  const recentAlerts = getRecentAlerts(shop.id, 10);
  
  return json({
    shopId: shop.id,
    settings,
    healthScore,
    lowStockItems,
    outOfStockItems,
    restockPredictions,
    recentAlerts,
  });
}

export default function Dashboard() {
  const {
    healthScore,
    lowStockItems,
    outOfStockItems,
    restockPredictions,
  } = useLoaderData<typeof loader>();
  
  // Badge tone for health rating
  const badgeTone = healthScore.rating === "excellent" || healthScore.rating === "good"
    ? "success" as const
    : healthScore.rating === "critical"
    ? "critical" as const
    : "attention" as const;
  
  // ProgressBar tone (different from Badge)
  const progressTone = healthScore.rating === "excellent" || healthScore.rating === "good"
    ? "success" as const
    : "critical" as const;
  
  return (
    <AppProvider i18n={{}}>
      <Page
        title="Inventory Alerts"
        subtitle="Monitor your stock levels and get notified before you run out"
        primaryAction={
          <Button variant="primary" url="/settings" icon={SettingsIcon}>
            Settings
          </Button>
        }
      >
        <Layout>
          {/* Health Score Overview */}
          <Layout.Section>
            <InlineGrid columns={{ xs: 1, sm: 2, md: 4 }} gap="400">
              {/* Health Score Card */}
              <Card>
                <BlockStack gap="200">
                  <Text as="h3" variant="headingMd">
                    Inventory Health
                  </Text>
                  <Box paddingBlockStart="200">
                    <InlineStack gap="200" align="center">
                      <Text as="p" variant="heading2xl" fontWeight="bold">
                        {healthScore.score}
                      </Text>
                      <Badge tone={badgeTone}>
                        {healthScore.rating.charAt(0).toUpperCase() + healthScore.rating.slice(1)}
                      </Badge>
                    </InlineStack>
                  </Box>
                  <ProgressBar
                    progress={healthScore.score}
                    tone={progressTone}
                    size="small"
                  />
                </BlockStack>
              </Card>
              
              {/* Total Products */}
              <Card>
                <BlockStack gap="200">
                  <InlineStack gap="200" align="start">
                    <div style={{ color: "var(--p-color-icon-info)" }}>
                      <PackageIcon />
                    </div>
                    <Text as="h3" variant="headingMd">
                      Total SKUs
                    </Text>
                  </InlineStack>
                  <Text as="p" variant="heading2xl" fontWeight="bold">
                    {healthScore.totalProducts}
                  </Text>
                  <Text as="p" variant="bodyMd" tone="subdued">
                    {healthScore.healthyProducts} healthy
                  </Text>
                </BlockStack>
              </Card>
              
              {/* Low Stock */}
              <Card>
                <BlockStack gap="200">
                  <InlineStack gap="200" align="start">
                    <div style={{ color: "var(--p-color-icon-warning)" }}>
                      <AlertCircleIcon />
                    </div>
                    <Text as="h3" variant="headingMd">
                      Low Stock
                    </Text>
                  </InlineStack>
                  <Text as="p" variant="heading2xl" fontWeight="bold">
                    {healthScore.lowStockProducts}
                  </Text>
                  <Text as="p" variant="bodyMd" tone="subdued">
                    Below threshold
                  </Text>
                </BlockStack>
              </Card>
              
              {/* Out of Stock */}
              <Card>
                <BlockStack gap="200">
                  <InlineStack gap="200" align="start">
                    <div style={{ color: "var(--p-color-icon-critical)" }}>
                      <AlertCircleIcon />
                    </div>
                    <Text as="h3" variant="headingMd">
                      Out of Stock
                    </Text>
                  </InlineStack>
                  <Text as="p" variant="heading2xl" fontWeight="bold">
                    {healthScore.outOfStockProducts}
                  </Text>
                  <Text as="p" variant="bodyMd" tone="subdued">
                    Needs attention
                  </Text>
                </BlockStack>
              </Card>
            </InlineGrid>
          </Layout.Section>
          
          {/* Alerts Banner */}
          {healthScore.outOfStockProducts > 0 && (
            <Layout.Section>
              <Banner
                title={`${healthScore.outOfStockProducts} product${healthScore.outOfStockProducts > 1 ? "s" : ""} out of stock`}
                tone="critical"
                action={{ content: "View all", url: "/products?filter=out_of_stock" }}
              >
                <p>These products are unavailable for purchase and may be losing you sales.</p>
              </Banner>
            </Layout.Section>
          )}
          
          {healthScore.atRiskProducts > 0 && (
            <Layout.Section>
              <Banner
                title={`${healthScore.atRiskProducts} product${healthScore.atRiskProducts > 1 ? "s" : ""} will run out within 7 days`}
                tone="warning"
                action={{ content: "View predictions", url: "/predictions" }}
              >
                <p>Based on recent sales velocity, these items need restocking soon.</p>
              </Banner>
            </Layout.Section>
          )}
          
          {/* Low Stock Table */}
          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between">
                  <Text as="h2" variant="headingMd">
                    Low Stock Products
                  </Text>
                  <Button url="/products?filter=low_stock" variant="plain">
                    View all
                  </Button>
                </InlineStack>
                
                {lowStockItems.length > 0 ? (
                  <DataTable
                    columnContentTypes={["text", "text", "text", "numeric", "numeric"]}
                    headings={["Product", "Variant", "SKU", "Qty", "Threshold"]}
                    rows={lowStockItems.slice(0, 5).map((item) => [
                      item.productTitle,
                      item.variantTitle,
                      item.sku,
                      <Badge key={item.variantId} tone="attention">
                        {String(item.currentQuantity)}
                      </Badge>,
                      String(item.threshold),
                    ])}
                  />
                ) : (
                  <EmptyState
                    heading="All stocked up!"
                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  >
                    <p>No products are currently below their stock threshold.</p>
                  </EmptyState>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>
          
          {/* Out of Stock Table */}
          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between">
                  <Text as="h2" variant="headingMd">
                    Out of Stock Products
                  </Text>
                  <Button url="/products?filter=out_of_stock" variant="plain">
                    View all
                  </Button>
                </InlineStack>
                
                {outOfStockItems.length > 0 ? (
                  <DataTable
                    columnContentTypes={["text", "text", "text"]}
                    headings={["Product", "Variant", "SKU"]}
                    rows={outOfStockItems.slice(0, 5).map((item) => [
                      item.productTitle,
                      item.variantTitle,
                      item.sku,
                    ])}
                  />
                ) : (
                  <EmptyState
                    heading="No stockouts!"
                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  >
                    <p>All your products are currently in stock.</p>
                  </EmptyState>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>
          
          {/* Restock Predictions */}
          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between">
                  <BlockStack gap="100">
                    <Text as="h2" variant="headingMd">
                      Restock Predictions
                    </Text>
                    <Text as="p" variant="bodySm" tone="subdued">
                      Based on 14-day sales velocity
                    </Text>
                  </BlockStack>
                  <Button url="/predictions" variant="plain" icon={ChartVerticalIcon}>
                    Full report
                  </Button>
                </InlineStack>
                
                {restockPredictions.length > 0 ? (
                  <DataTable
                    columnContentTypes={["text", "text", "numeric", "numeric", "text"]}
                    headings={["Product", "Variant", "Current Qty", "Daily Sales", "Days Until Stockout"]}
                    rows={restockPredictions.map((item) => [
                      item.productTitle,
                      item.variantTitle,
                      String(item.currentQuantity),
                      `${item.salesVelocity}/day`,
                      <Badge
                        key={item.variantId}
                        tone={
                          item.daysUntilStockout !== null && item.daysUntilStockout <= 7
                            ? "critical"
                            : item.daysUntilStockout !== null && item.daysUntilStockout <= 14
                            ? "attention"
                            : "info"
                        }
                      >
                        {item.daysUntilStockout !== null ? `${item.daysUntilStockout} days` : "N/A"}
                      </Badge>,
                    ])}
                  />
                ) : (
                  <EmptyState
                    heading="No predictions available"
                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  >
                    <p>We need more sales data to make accurate predictions.</p>
                  </EmptyState>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>
        </Layout>
      </Page>
    </AppProvider>
  );
}
