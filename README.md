# Shopify Inventory Alerts

A Shopify app that helps merchants monitor their inventory levels and get notified before running out of stock.

## Features

### ✅ MVP (Implemented)

- **Low Stock Alerts** — Set global or per-product thresholds. Get notified when inventory drops below the threshold.
- **Out of Stock Report** — Dashboard showing all products currently out of stock.
- **Restock Predictions** — Based on 14-day sales velocity, predict when products will run out.
- **Inventory Health Score** — Overall inventory status at a glance (0-100 score).

### 🎯 Planned Features

- Email notifications (SMTP integration)
- Slack/Discord webhook integration
- Bulk threshold editing
- Export reports to CSV
- Inventory history charts
- Multi-location support

## Tech Stack

- **Framework:** Remix (React)
- **UI:** Shopify Polaris
- **Database:** SQLite with WAL mode (better-sqlite3)
- **API:** Shopify Admin API
- **Language:** TypeScript

## Getting Started

### Prerequisites

- Node.js 18+
- A Shopify Partner account
- A development store

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/shopify-inventory-alerts.git
   cd shopify-inventory-alerts
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Copy the environment file:
   ```bash
   cp .env.example .env
   ```

4. Configure your Shopify app credentials in `.env`

5. Start the development server:
   ```bash
   npm run dev
   ```

6. Visit `http://localhost:5173`

### Development Mode

The app includes mock data for development. In production, replace the mock Shopify client in `app/lib/shopify.server.ts` with actual API calls.

## Project Structure

```
shopify-inventory-alerts/
├── app/
│   ├── lib/
│   │   ├── db.server.ts        # SQLite database layer
│   │   ├── inventory.server.ts # Inventory analysis logic
│   │   └── shopify.server.ts   # Shopify API client (mock)
│   ├── routes/
│   │   ├── _index.tsx          # Dashboard
│   │   ├── settings.tsx        # App settings
│   │   ├── products.tsx        # Product list & thresholds
│   │   ├── predictions.tsx     # Restock predictions
│   │   ├── api.check-inventory.tsx  # Cron endpoint
│   │   └── api.webhook.tsx     # Shopify webhooks
│   └── root.tsx
├── data/                        # SQLite database (gitignored)
├── public/
└── package.json
```

## API Endpoints

### POST /api/check-inventory

Trigger an inventory check and send alerts. Intended for cron jobs.

```bash
curl -X POST http://localhost:5173/api/check-inventory \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### POST /api/webhook

Receives Shopify webhooks for real-time inventory tracking.

Supported topics:
- `inventory_levels/update`
- `inventory_items/update`
- `products/update`
- `app/uninstalled`

## Database Schema

The app uses SQLite with the following tables:

- **shops** — Store shop domains and access tokens
- **settings** — Per-shop configuration (thresholds, email settings)
- **product_thresholds** — Custom thresholds for specific products/variants
- **inventory_snapshots** — Historical inventory data for velocity calculations
- **alerts** — Log of sent alerts

## Inventory Health Score

The health score (0-100) is calculated based on:

- Healthy products (above threshold): 100 points each
- Low stock products: 50 points each
- Out of stock products: 0 points
- At-risk penalty: Products running out within 7 days reduce score

Ratings:
- 90-100: Excellent
- 75-89: Good
- 50-74: Fair
- 25-49: Poor
- 0-24: Critical

## License

MIT
