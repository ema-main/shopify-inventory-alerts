import { json, type LoaderFunctionArgs, type ActionFunctionArgs } from "@remix-run/node";
import { useLoaderData, useActionData, Form, useNavigation } from "@remix-run/react";
import { useState } from "react";
import {
  AppProvider,
  Page,
  Layout,
  Card,
  Text,
  BlockStack,
  TextField,
  Checkbox,
  Button,
  Banner,
  FormLayout,
  InlineStack,
  Box,
} from "@shopify/polaris";
import { getOrCreateShop, getSettings, upsertSettings } from "~/lib/db.server";

const MOCK_SHOP = "demo-store.myshopify.com";

export async function loader({ request }: LoaderFunctionArgs) {
  const shop = getOrCreateShop(MOCK_SHOP);
  const settings = getSettings(shop.id);
  
  return json({
    shopId: shop.id,
    settings: settings || {
      global_threshold: 10,
      email_notifications: 1,
      webhook_url: "",
      notification_email: "",
    },
  });
}

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const shop = getOrCreateShop(MOCK_SHOP);
  
  const globalThreshold = parseInt(formData.get("global_threshold") as string) || 10;
  const emailNotifications = formData.get("email_notifications") === "true" ? 1 : 0;
  const webhookUrl = (formData.get("webhook_url") as string) || null;
  const notificationEmail = (formData.get("notification_email") as string) || null;
  
  upsertSettings(shop.id, {
    global_threshold: globalThreshold,
    email_notifications: emailNotifications,
    webhook_url: webhookUrl,
    notification_email: notificationEmail,
  });
  
  return json({ success: true });
}

export default function Settings() {
  const { settings } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  
  const [globalThreshold, setGlobalThreshold] = useState(String(settings.global_threshold));
  const [emailNotifications, setEmailNotifications] = useState(settings.email_notifications === 1);
  const [notificationEmail, setNotificationEmail] = useState(settings.notification_email || "");
  const [webhookUrl, setWebhookUrl] = useState(settings.webhook_url || "");
  
  return (
    <AppProvider i18n={{}}>
      <Page
        title="Settings"
        backAction={{ content: "Dashboard", url: "/" }}
      >
        <Layout>
          {actionData?.success && (
            <Layout.Section>
              <Banner
                title="Settings saved"
                tone="success"
                onDismiss={() => {}}
              />
            </Layout.Section>
          )}
          
          <Layout.Section>
            <Form method="post">
              <BlockStack gap="500">
                {/* Global Threshold */}
                <Card>
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Low Stock Threshold
                    </Text>
                    <Text as="p" variant="bodyMd" tone="subdued">
                      Products with inventory at or below this level will trigger low stock alerts.
                      You can override this for individual products.
                    </Text>
                    <Box paddingBlockStart="200">
                      <TextField
                        label="Global threshold"
                        type="number"
                        name="global_threshold"
                        value={globalThreshold}
                        onChange={setGlobalThreshold}
                        min={0}
                        autoComplete="off"
                        helpText="Default threshold for all products"
                      />
                    </Box>
                  </BlockStack>
                </Card>
                
                {/* Email Notifications */}
                <Card>
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Email Notifications
                    </Text>
                    <FormLayout>
                      <Checkbox
                        label="Enable email notifications"
                        name="email_notifications"
                        value="true"
                        checked={emailNotifications}
                        onChange={setEmailNotifications}
                        helpText="Receive email alerts when products hit their threshold"
                      />
                      <TextField
                        label="Notification email"
                        type="email"
                        name="notification_email"
                        value={notificationEmail}
                        onChange={setNotificationEmail}
                        autoComplete="email"
                        helpText="Where to send low stock alerts"
                        placeholder="you@example.com"
                      />
                    </FormLayout>
                  </BlockStack>
                </Card>
                
                {/* Webhook Integration */}
                <Card>
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Webhook Integration
                    </Text>
                    <Text as="p" variant="bodyMd" tone="subdued">
                      Send inventory alerts to external services like Slack, Zapier, or your own systems.
                    </Text>
                    <Box paddingBlockStart="200">
                      <TextField
                        label="Webhook URL"
                        type="url"
                        name="webhook_url"
                        value={webhookUrl}
                        onChange={setWebhookUrl}
                        autoComplete="url"
                        helpText="POST requests will be sent here with alert data"
                        placeholder="https://hooks.slack.com/services/..."
                      />
                    </Box>
                    <Box paddingBlockStart="200">
                      <Text as="h3" variant="headingSm">
                        Webhook Payload Example
                      </Text>
                      <Box
                        padding="300"
                        background="bg-surface-secondary"
                        borderRadius="200"
                      >
                        <pre style={{ margin: 0, fontSize: "12px", whiteSpace: "pre-wrap" }}>
{`{
  "type": "low_stock",
  "product": {
    "id": "123",
    "title": "Classic T-Shirt",
    "variant": "Small / Black",
    "sku": "TSHIRT-S-BLK"
  },
  "current_quantity": 5,
  "threshold": 10,
  "timestamp": "2024-01-15T10:30:00Z"
}`}
                        </pre>
                      </Box>
                    </Box>
                  </BlockStack>
                </Card>
                
                {/* Save Button */}
                <InlineStack align="end">
                  <Button variant="primary" submit loading={isSubmitting}>
                    Save settings
                  </Button>
                </InlineStack>
              </BlockStack>
            </Form>
          </Layout.Section>
          
          {/* Product-specific thresholds info */}
          <Layout.Section variant="oneThird">
            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingMd">
                  Per-Product Thresholds
                </Text>
                <Text as="p" variant="bodyMd" tone="subdued">
                  You can set custom thresholds for individual products or variants
                  that override the global setting.
                </Text>
                <Box paddingBlockStart="200">
                  <Button url="/products" variant="plain">
                    Manage product thresholds →
                  </Button>
                </Box>
              </BlockStack>
            </Card>
            
            <Box paddingBlockStart="400">
              <Card>
                <BlockStack gap="300">
                  <Text as="h2" variant="headingMd">
                    How Alerts Work
                  </Text>
                  <BlockStack gap="200">
                    <Text as="p" variant="bodyMd">
                      <strong>Low Stock:</strong> Triggered when inventory ≤ threshold
                    </Text>
                    <Text as="p" variant="bodyMd">
                      <strong>Out of Stock:</strong> Triggered when inventory = 0
                    </Text>
                    <Text as="p" variant="bodyMd">
                      <strong>Frequency:</strong> Alerts are checked hourly
                    </Text>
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
