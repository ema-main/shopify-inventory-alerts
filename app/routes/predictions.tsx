import { json, type LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import {
  AppProvider,
  Page,
  Layout,
  Card,
  Text,
  BlockStack,
  DataTable,
  Badge,
  ProgressBar,
  EmptyState,
  Box,
  InlineStack,
  InlineGrid,
} from "@shopify/polaris";
import { getOrCreateShop } from "~/lib/db.server";
import { analyzeInventory, getRestockPredictions, type InventoryItem } from "~/lib/inventory.server";

const MOCK_SHOP = "demo-store.myshopify.com";
const MOCK_TOKEN = "mock-token";

export async function loader({ request }: LoaderFunctionArgs) {
  const shop = getOrCreateShop(MOCK_SHOP);
  const items = await analyzeInventory(shop.id, MOCK_SHOP, MOCK_TOKEN);
  const predictions = getRestockPredictions(items);
  
  // Calculate summary stats
  const urgentItems = predictions.filter((i) => i.daysUntilStockout !== null && i.daysUntilStockout <= 7);
  const warningItems = predictions.filter(
    (i) => i.daysUntilStockout !== null && i.daysUntilStockout > 7 && i.daysUntilStockout <= 14
  );
  const stableItems = predictions.filter(
    (i) => i.daysUntilStockout !== null && i.daysUntilStockout > 14
  );
  
  // Calculate average velocity
  const itemsWithVelocity = items.filter((i) => i.salesVelocity > 0);
  const avgVelocity =
    itemsWithVelocity.length > 0
      ? itemsWithVelocity.reduce((sum, i) => sum + i.salesVelocity, 0) / itemsWithVelocity.length
      : 0;
  
  return json({
    predictions,
    urgentCount: urgentItems.length,
    warningCount: warningItems.length,
    stableCount: stableItems.length,
    avgVelocity: Math.round(avgVelocity * 10) / 10,
    totalTracked: predictions.length,
  });
}

export default function Predictions() {
  const { predictions, urgentCount, warningCount, stableCount, avgVelocity, totalTracked } =
    useLoaderData<typeof loader>();
  
  const getUrgencyBadge = (daysUntilStockout: number | null) => {
    if (daysUntilStockout === null) {
      return <Badge>No data</Badge>;
    }
    if (daysUntilStockout <= 3) {
      return <Badge tone="critical">{`Critical: ${daysUntilStockout}d`}</Badge>;
    }
    if (daysUntilStockout <= 7) {
      return <Badge tone="critical">{`${daysUntilStockout} days`}</Badge>;
    }
    if (daysUntilStockout <= 14) {
      return <Badge tone="attention">{`${daysUntilStockout} days`}</Badge>;
    }
    if (daysUntilStockout <= 30) {
      return <Badge tone="info">{`${daysUntilStockout} days`}</Badge>;
    }
    return <Badge tone="success">{`${daysUntilStockout}+ days`}</Badge>;
  };
  
  const getStockLevel = (item: InventoryItem) => {
    // Calculate a visual representation based on threshold
    const percentage = Math.min(100, (item.currentQuantity / Math.max(item.threshold * 2, 1)) * 100);
    // ProgressBar only supports: highlight | primary | success | critical
    let tone: "success" | "critical" = "success";
    if (item.currentQuantity <= item.threshold) {
      tone = "critical";
    }
    
    return (
      <Box minWidth="100px">
        <BlockStack gap="100">
          <Text as="span" variant="bodySm">
            {item.currentQuantity} units
          </Text>
          <ProgressBar progress={percentage} tone={tone} size="small" />
        </BlockStack>
      </Box>
    );
  };
  
  return (
    <AppProvider i18n={{}}>
      <Page
        title="Restock Predictions"
        subtitle="Plan your inventory orders based on sales velocity"
        backAction={{ content: "Dashboard", url: "/" }}
      >
        <Layout>
          {/* Summary Cards */}
          <Layout.Section>
            <InlineGrid columns={{ xs: 1, sm: 2, md: 4 }} gap="400">
              <Card>
                <BlockStack gap="200">
                  <Text as="h3" variant="headingMd">
                    Urgent (≤7 days)
                  </Text>
                  <Text as="p" variant="heading2xl" fontWeight="bold">
                    {String(urgentCount)}
                  </Text>
                  <Text as="p" variant="bodySm" tone="critical">
                    Needs immediate attention
                  </Text>
                </BlockStack>
              </Card>
              
              <Card>
                <BlockStack gap="200">
                  <Text as="h3" variant="headingMd">
                    Warning (8-14 days)
                  </Text>
                  <Text as="p" variant="heading2xl" fontWeight="bold">
                    {String(warningCount)}
                  </Text>
                  <Text as="p" variant="bodySm" tone="caution">
                    Plan to reorder soon
                  </Text>
                </BlockStack>
              </Card>
              
              <Card>
                <BlockStack gap="200">
                  <Text as="h3" variant="headingMd">
                    Stable ({">"}14 days)
                  </Text>
                  <Text as="p" variant="heading2xl" fontWeight="bold">
                    {String(stableCount)}
                  </Text>
                  <Text as="p" variant="bodySm" tone="success">
                    Well stocked
                  </Text>
                </BlockStack>
              </Card>
              
              <Card>
                <BlockStack gap="200">
                  <Text as="h3" variant="headingMd">
                    Avg. Velocity
                  </Text>
                  <Text as="p" variant="heading2xl" fontWeight="bold">
                    {String(avgVelocity)}
                  </Text>
                  <Text as="p" variant="bodySm" tone="subdued">
                    units/day (tracked items)
                  </Text>
                </BlockStack>
              </Card>
            </InlineGrid>
          </Layout.Section>
          
          {/* Predictions Table */}
          <Layout.Section>
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between">
                  <BlockStack gap="100">
                    <Text as="h2" variant="headingMd">
                      All Predictions
                    </Text>
                    <Text as="p" variant="bodySm" tone="subdued">
                      Based on 14-day sales velocity · {totalTracked} products tracked
                    </Text>
                  </BlockStack>
                </InlineStack>
                
                {predictions.length > 0 ? (
                  <DataTable
                    columnContentTypes={["text", "text", "text", "text", "numeric", "text"]}
                    headings={[
                      "Product",
                      "Variant",
                      "SKU",
                      "Stock Level",
                      "Velocity",
                      "Stockout In",
                    ]}
                    rows={predictions.map((item) => [
                      item.productTitle,
                      item.variantTitle,
                      item.sku,
                      getStockLevel(item),
                      `${item.salesVelocity}/day`,
                      getUrgencyBadge(item.daysUntilStockout),
                    ])}
                  />
                ) : (
                  <EmptyState
                    heading="No predictions available"
                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  >
                    <p>
                      Predictions require sales history data. Once you have a few days of
                      inventory tracking, we'll be able to predict when products will run out.
                    </p>
                  </EmptyState>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>
          
          {/* How It Works */}
          <Layout.Section variant="oneThird">
            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingMd">
                  How Predictions Work
                </Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodyMd">
                    <strong>Sales Velocity</strong> is calculated from the last 14 days of
                    inventory changes.
                  </Text>
                  <Text as="p" variant="bodyMd">
                    <strong>Days Until Stockout</strong> = Current Stock ÷ Daily Sales Rate
                  </Text>
                  <Text as="p" variant="bodySm" tone="subdued">
                    Note: Predictions assume consistent sales patterns. Seasonal variations,
                    promotions, or marketing campaigns may affect actual results.
                  </Text>
                </BlockStack>
              </BlockStack>
            </Card>
            
            <Box paddingBlockStart="400">
              <Card>
                <BlockStack gap="300">
                  <Text as="h2" variant="headingMd">
                    Reorder Recommendations
                  </Text>
                  <BlockStack gap="200">
                    <InlineStack gap="200">
                      <Badge tone="critical">Critical</Badge>
                      <Text as="span" variant="bodySm">Order immediately</Text>
                    </InlineStack>
                    <InlineStack gap="200">
                      <Badge tone="attention">Warning</Badge>
                      <Text as="span" variant="bodySm">Plan order this week</Text>
                    </InlineStack>
                    <InlineStack gap="200">
                      <Badge tone="info">Info</Badge>
                      <Text as="span" variant="bodySm">Monitor closely</Text>
                    </InlineStack>
                    <InlineStack gap="200">
                      <Badge tone="success">Good</Badge>
                      <Text as="span" variant="bodySm">Well stocked</Text>
                    </InlineStack>
                  </BlockStack>
                </BlockStack>
              </Card>
            </Box>
          </Layout.Section>
        </Layout>
      </Page>
    </AppProvider>
  );
}
