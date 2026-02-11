import { json, type LoaderFunctionArgs, type ActionFunctionArgs } from "@remix-run/node";
import { useLoaderData, useSearchParams, Form, useNavigation } from "@remix-run/react";
import { useState } from "react";
import {
  AppProvider,
  Page,
  Layout,
  Card,
  Text,
  BlockStack,
  DataTable,
  Badge,
  Filters,
  ChoiceList,
  TextField,
  Button,
  Modal,
  FormLayout,
  EmptyState,
  Box,
  InlineStack,
} from "@shopify/polaris";
import {
  getOrCreateShop,
  getSettings,
  getProductThresholds,
  setProductThreshold,
  deleteProductThreshold,
} from "~/lib/db.server";
import { analyzeInventory, type InventoryItem } from "~/lib/inventory.server";

const MOCK_SHOP = "demo-store.myshopify.com";
const MOCK_TOKEN = "mock-token";

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const filter = url.searchParams.get("filter") || "all";
  const search = url.searchParams.get("search") || "";
  
  const shop = getOrCreateShop(MOCK_SHOP);
  const settings = getSettings(shop.id);
  const productThresholds = getProductThresholds(shop.id);
  let items = await analyzeInventory(shop.id, MOCK_SHOP, MOCK_TOKEN);
  
  // Apply filters
  if (filter === "low_stock") {
    items = items.filter((i) => i.status === "low");
  } else if (filter === "out_of_stock") {
    items = items.filter((i) => i.status === "out_of_stock");
  } else if (filter === "healthy") {
    items = items.filter((i) => i.status === "ok");
  }
  
  // Apply search
  if (search) {
    const searchLower = search.toLowerCase();
    items = items.filter(
      (i) =>
        i.productTitle.toLowerCase().includes(searchLower) ||
        i.variantTitle.toLowerCase().includes(searchLower) ||
        i.sku.toLowerCase().includes(searchLower)
    );
  }
  
  return json({
    shopId: shop.id,
    items,
    productThresholds,
    globalThreshold: settings?.global_threshold || 10,
  });
}

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const intent = formData.get("intent");
  const shop = getOrCreateShop(MOCK_SHOP);
  
  if (intent === "set_threshold") {
    const productId = formData.get("product_id") as string;
    const variantId = formData.get("variant_id") as string | null;
    const threshold = parseInt(formData.get("threshold") as string);
    
    if (productId && !isNaN(threshold)) {
      setProductThreshold(shop.id, productId, variantId || null, threshold);
    }
  } else if (intent === "delete_threshold") {
    const productId = formData.get("product_id") as string;
    const variantId = formData.get("variant_id") as string | null;
    
    if (productId) {
      deleteProductThreshold(shop.id, productId, variantId || null);
    }
  }
  
  return json({ success: true });
}

export default function Products() {
  const { items, productThresholds, globalThreshold } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigation = useNavigation();
  
  const [selectedFilter, setSelectedFilter] = useState(searchParams.get("filter") || "all");
  const [searchValue, setSearchValue] = useState(searchParams.get("search") || "");
  const [modalActive, setModalActive] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [thresholdValue, setThresholdValue] = useState("");
  
  // Build threshold lookup
  const thresholdMap = new Map<string, number>();
  for (const pt of productThresholds) {
    const key = pt.variant_id ? `${pt.product_id}:${pt.variant_id}` : pt.product_id;
    thresholdMap.set(key, pt.threshold);
  }
  
  const handleFilterChange = (value: string[]) => {
    const newFilter = value[0] || "all";
    setSelectedFilter(newFilter);
    const newParams = new URLSearchParams(searchParams);
    if (newFilter === "all") {
      newParams.delete("filter");
    } else {
      newParams.set("filter", newFilter);
    }
    setSearchParams(newParams);
  };
  
  const handleSearchChange = (value: string) => {
    setSearchValue(value);
  };
  
  const handleSearchSubmit = () => {
    const newParams = new URLSearchParams(searchParams);
    if (searchValue) {
      newParams.set("search", searchValue);
    } else {
      newParams.delete("search");
    }
    setSearchParams(newParams);
  };
  
  const handleClearSearch = () => {
    setSearchValue("");
    const newParams = new URLSearchParams(searchParams);
    newParams.delete("search");
    setSearchParams(newParams);
  };
  
  const openThresholdModal = (item: InventoryItem) => {
    setSelectedItem(item);
    const existingThreshold = thresholdMap.get(`${item.productId}:${item.variantId}`);
    setThresholdValue(existingThreshold?.toString() || item.threshold.toString());
    setModalActive(true);
  };
  
  const getStatusBadge = (status: string, quantity: number) => {
    switch (status) {
      case "out_of_stock":
        return <Badge tone="critical">Out of Stock</Badge>;
      case "low":
        return <Badge tone="attention">{`Low: ${quantity}`}</Badge>;
      default:
        return <Badge tone="success">{String(quantity)}</Badge>;
    }
  };
  
  const hasCustomThreshold = (item: InventoryItem) => {
    return thresholdMap.has(`${item.productId}:${item.variantId}`);
  };
  
  const filters = [
    {
      key: "status",
      label: "Status",
      filter: (
        <ChoiceList
          title="Status"
          titleHidden
          choices={[
            { label: "All products", value: "all" },
            { label: "Healthy", value: "healthy" },
            { label: "Low stock", value: "low_stock" },
            { label: "Out of stock", value: "out_of_stock" },
          ]}
          selected={[selectedFilter]}
          onChange={handleFilterChange}
        />
      ),
      shortcut: true,
    },
  ];
  
  const appliedFilters = selectedFilter !== "all" ? [
    {
      key: "status",
      label: `Status: ${selectedFilter.replace("_", " ")}`,
      onRemove: () => handleFilterChange(["all"]),
    },
  ] : [];
  
  return (
    <AppProvider i18n={{}}>
      <Page
        title="Products"
        subtitle="Monitor inventory levels and set custom thresholds"
        backAction={{ content: "Dashboard", url: "/" }}
      >
        <Layout>
          <Layout.Section>
            <Card padding="0">
              <Box padding="400">
                <Filters
                  queryValue={searchValue}
                  filters={filters}
                  appliedFilters={appliedFilters}
                  onQueryChange={handleSearchChange}
                  onQueryClear={handleClearSearch}
                  onClearAll={() => {
                    handleFilterChange(["all"]);
                    handleClearSearch();
                  }}
                  queryPlaceholder="Search products, variants, or SKUs"
                />
                {searchValue && (
                  <Box paddingBlockStart="200">
                    <Button onClick={handleSearchSubmit} size="slim">
                      Search
                    </Button>
                  </Box>
                )}
              </Box>
              
              {items.length > 0 ? (
                <DataTable
                  columnContentTypes={["text", "text", "text", "text", "text", "text"]}
                  headings={["Product", "Variant", "SKU", "Status", "Threshold", "Actions"]}
                  rows={items.map((item) => [
                    item.productTitle,
                    item.variantTitle,
                    item.sku,
                    getStatusBadge(item.status, item.currentQuantity),
                    <InlineStack key={`threshold-${item.variantId}`} gap="100" align="start">
                      <Text as="span" variant="bodyMd">
                        {String(item.threshold)}
                      </Text>
                      {hasCustomThreshold(item) && (
                        <Badge size="small">Custom</Badge>
                      )}
                    </InlineStack>,
                    <Button
                      key={`action-${item.variantId}`}
                      size="slim"
                      onClick={() => openThresholdModal(item)}
                    >
                      Edit
                    </Button>,
                  ])}
                />
              ) : (
                <Box padding="400">
                  <EmptyState
                    heading="No products found"
                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                  >
                    <p>Try adjusting your search or filters.</p>
                  </EmptyState>
                </Box>
              )}
            </Card>
          </Layout.Section>
          
          {/* Stats sidebar */}
          <Layout.Section variant="oneThird">
            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingMd">
                  Quick Stats
                </Text>
                <BlockStack gap="200">
                  <InlineStack align="space-between">
                    <Text as="span" tone="subdued">Total products:</Text>
                    <Text as="span" fontWeight="semibold">{String(items.length)}</Text>
                  </InlineStack>
                  <InlineStack align="space-between">
                    <Text as="span" tone="subdued">Healthy:</Text>
                    <Text as="span" fontWeight="semibold">
                      {String(items.filter((i) => i.status === "ok").length)}
                    </Text>
                  </InlineStack>
                  <InlineStack align="space-between">
                    <Text as="span" tone="subdued">Low stock:</Text>
                    <Text as="span" fontWeight="semibold">
                      {String(items.filter((i) => i.status === "low").length)}
                    </Text>
                  </InlineStack>
                  <InlineStack align="space-between">
                    <Text as="span" tone="subdued">Out of stock:</Text>
                    <Text as="span" fontWeight="semibold">
                      {String(items.filter((i) => i.status === "out_of_stock").length)}
                    </Text>
                  </InlineStack>
                </BlockStack>
              </BlockStack>
            </Card>
            
            <Box paddingBlockStart="400">
              <Card>
                <BlockStack gap="300">
                  <Text as="h2" variant="headingMd">
                    Global Threshold
                  </Text>
                  <Text as="p" variant="bodyMd">
                    Default: <strong>{globalThreshold}</strong> units
                  </Text>
                  <Text as="p" variant="bodySm" tone="subdued">
                    Products without custom thresholds use this value.
                  </Text>
                  <Button url="/settings" variant="plain">
                    Change in settings →
                  </Button>
                </BlockStack>
              </Card>
            </Box>
          </Layout.Section>
        </Layout>
        
        {/* Threshold Edit Modal */}
        <Modal
          open={modalActive}
          onClose={() => setModalActive(false)}
          title={`Set threshold for ${selectedItem?.productTitle}`}
          primaryAction={{
            content: "Save",
            onAction: () => {
              // Submit form programmatically
              const form = document.getElementById("threshold-form") as HTMLFormElement;
              form?.requestSubmit();
              setModalActive(false);
            },
          }}
          secondaryActions={[
            {
              content: "Remove custom threshold",
              destructive: true,
              onAction: () => {
                const form = document.getElementById("delete-threshold-form") as HTMLFormElement;
                form?.requestSubmit();
                setModalActive(false);
              },
            },
            {
              content: "Cancel",
              onAction: () => setModalActive(false),
            },
          ]}
        >
          <Modal.Section>
            <BlockStack gap="400">
              <Text as="p" variant="bodyMd">
                {selectedItem?.variantTitle} ({selectedItem?.sku})
              </Text>
              <Text as="p" variant="bodySm" tone="subdued">
                Current inventory: {selectedItem?.currentQuantity}
              </Text>
              
              <Form method="post" id="threshold-form">
                <input type="hidden" name="intent" value="set_threshold" />
                <input type="hidden" name="product_id" value={selectedItem?.productId || ""} />
                <input type="hidden" name="variant_id" value={selectedItem?.variantId || ""} />
                <FormLayout>
                  <TextField
                    label="Low stock threshold"
                    type="number"
                    name="threshold"
                    value={thresholdValue}
                    onChange={setThresholdValue}
                    min={0}
                    autoComplete="off"
                    helpText="Alert when inventory falls to or below this number"
                  />
                </FormLayout>
              </Form>
              
              <Form method="post" id="delete-threshold-form" style={{ display: "none" }}>
                <input type="hidden" name="intent" value="delete_threshold" />
                <input type="hidden" name="product_id" value={selectedItem?.productId || ""} />
                <input type="hidden" name="variant_id" value={selectedItem?.variantId || ""} />
              </Form>
            </BlockStack>
          </Modal.Section>
        </Modal>
      </Page>
    </AppProvider>
  );
}
