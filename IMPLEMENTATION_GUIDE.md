# Shopify Delivery Date & Time Picker App - Complete Setup

This is a **React + Shopify** (no backend database) implementation of a delivery date & time picker app. All settings are stored in **Shop Metafields** via GraphQL.

## Project Structure

```
app/
├── routes/
│   ├── app.settings.jsx          # Admin settings page
│   └── app.calendar.jsx          # Admin delivery calendar view
├── graphql/
│   └── deliverySettings.js       # Metafield GraphQL queries/mutations
├── utils/
│   └── cartUtils.js              # Cart utility functions
└── shopify.server.js             # Authentication

extensions/
└── delivery-picker/
    ├── blocks/
    │   └── datepicker.liquid     # Theme extension block
    ├── assets/
    │   └── datepicker.js         # Storefront JavaScript
    └── shopify.extension.toml     # Extension config
```

## Phase 1: Settings Management (GraphQL + Metafields)

### File: `app/graphql/deliverySettings.js`

Defines GraphQL queries and mutations for managing delivery settings via Shop Metafields:

- **Namespace**: `delivery_app`
- **Key**: `settings`
- **Type**: `json`

Settings structure:
```json
{
  "workingDays": {
    "monday": true,
    "tuesday": true,
    "wednesday": true,
    "thursday": true,
    "friday": true,
    "saturday": false,
    "sunday": false
  },
  "blackoutDates": ["2025-02-14", "2025-12-25"],
  "cutoffHour": 14,
  "leadTime": 1,
  "labelText": "Select your delivery date and time",
  "accentColor": "#008060"
}
```

---

## Phase 2: Admin Settings Page

### File: `app/routes/app.settings.jsx`

A React component using Shopify Polaris that allows merchants to configure:

**Card 1: Availability Rules**
- ✅ Checkboxes for working days (Mon-Sun)
- ✅ Comma-separated blackout dates (YYYY-MM-DD)
- ✅ Cutoff hour (0-23) for same-day delivery cutoff
- ✅ Lead time (minimum days before delivery)

**Card 2: Widget Customization**
- ✅ Label text for the widget
- ✅ Accent color picker

### Features:
- Auto-populates form with existing metafield data on load
- Saves settings to Shop Metafield when merchant clicks "Save"
- Shows success banner after saving
- Form validation for numeric inputs

### How it works:
1. `loader` function fetches current settings from Shop Metafield
2. `action` function handles form submission and saves to metafield via GraphQL
3. React state manages form inputs
4. Displays feedback via Polaris Banner component

---

## Phase 3: Storefront Theme Extension

### File: `extensions/delivery-picker/blocks/datepicker.liquid`

A Shopify Theme App Extension block that:
- Is enabled on the **Cart page**
- Outputs a date input and time input
- Embeds merchant settings as JSON for JavaScript to read
- Accepts block settings (label text, accent color) from theme customizer

### Block Settings:
```json
{
  "name": "Delivery date picker",
  "target": "section",
  "enabled_on": { "templates": ["cart"] },
  "settings": [
    { "type": "text", "id": "label_text", "label": "Label text" },
    { "type": "color", "id": "accent_color", "label": "Accent color" }
  ]
}
```

### File: `extensions/delivery-picker/assets/datepicker.js`

Client-side JavaScript that:
- Parses merchant settings from embedded JSON
- Disables dates based on:
  - Working days (e.g., disable weekends)
  - Blackout dates
  - Lead time (minimum days in future)
  - Cutoff hour (disable same-day if past hour)
- Validates user selections
- Provides `window.applyDeliveryDateToCart()` function to save selections

### Validation Rules:
```javascript
// Date must be:
// 1. At least `leadTime` days in the future
// 2. On a working day
// 3. Not in blackout dates

// Time must be:
// 1. Before cutoff hour if delivery date is today
```

---

## Phase 4: Cart Utilities

### File: `app/utils/cartUtils.js`

Utility functions for managing delivery info in the Shopify cart:

#### `applyDateToCart(date, time)`
Applies delivery date/time to cart items:
1. Fetches current cart via `/cart.js`
2. Attempts to update each line item with properties via `/cart/change.js`
3. Falls back to cart attributes via `/cart/update.js` if line item update fails

#### `saveAsCartAttributes(date, time)`
Fallback method that saves delivery info as cart attributes (visible in order notes)

#### `getCart()`
Fetches current cart data

#### `getDeliveryInfo()`
Retrieves delivery info from cart (checks line items first, then attributes)

#### `clearDeliveryInfo()`
Clears delivery info from cart

### Usage Example:
```javascript
import { applyDateToCart } from '~/utils/cartUtils.js';

// When user clicks "Save" in the date picker
const result = await applyDateToCart('2025-02-14', '14:30');
if (result.success) {
  window.location.reload();
}
```

---

## Phase 5: Admin Orders Calendar

### File: `app/routes/app.calendar.jsx`

A React page for merchants to view orders grouped by delivery date:

**Features:**
- Fetches last 50 orders via GraphQL
- Filters for orders with delivery date custom attributes
- Groups orders by delivery date
- Shows delivery calendar with:
  - Order name
  - Customer name
  - Delivery date
  - Delivery time
  - Order count for that date
- Dropdown to select which delivery date to view

### Data Flow:
1. `loader` fetches orders and extracts delivery info from custom attributes
2. React groups orders by delivery date
3. Dropdown allows selecting a date
4. IndexTable displays orders for selected date

---

## Installation & Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Create Metafield Definition (One-time)
In your Shopify admin, create a metafield definition:
- **Owner**: Shop
- **Namespace**: `delivery_app`
- **Key**: `settings`
- **Type**: JSON

Or use the GraphQL Admin API:
```graphql
mutation CreateMetafieldDefinition {
  metafieldDefinitionCreate(definition: {
    name: "Delivery Settings"
    namespace: "delivery_app"
    key: "settings"
    type: "json"
    ownerType: SHOP
  }) {
    metafieldDefinition { id }
    userErrors { message }
  }
}
```

### 3. Run Dev Server
```bash
npm run dev
```

### 4. Access Admin Pages
- **Settings**: `/app/settings`
- **Calendar**: `/app/calendar`

### 5. Theme Extension Deployment
The delivery-picker extension is automatically deployed with your app.
- Configure it in theme customizer on Cart page
- Customize label and accent color per theme

---

## Key Features

✅ **No Backend Database** - All settings stored in Shopify Metafields
✅ **Real-time Validation** - Client-side date validation on the storefront
✅ **Flexible Availability Rules** - Working days, blackout dates, lead time, cutoff hour
✅ **Widget Customization** - Merchants can customize label text and color
✅ **Cart Line Item Support** - Stores delivery info on cart items
✅ **Fallback Strategy** - Saves to cart attributes if line items fail
✅ **Order Visibility** - Admin calendar view to see delivery schedules
✅ **Theme Extension** - Seamlessly integrates with Shopify themes

---

## Data Storage

All merchant settings are stored in:
```
Shop Metafield: delivery_app.settings (JSON type)
```

Cart delivery info is stored in:
```
Line Item Properties: { "Delivery Date": "2025-02-14", "Delivery Time": "14:30" }
OR
Cart Attributes: { "Delivery Date": "2025-02-14", "Delivery Time": "14:30" }
```

---

## API Endpoints Used

### Storefront (Public)
- `GET /cart.js` - Fetch cart
- `POST /cart/change.js` - Update line item properties
- `POST /cart/update.js` - Update cart attributes

### Admin (Authenticated via GraphQL)
- `query DeliverySettings` - Fetch metafield
- `mutation SaveDeliverySettings` - Update metafield
- `query GetOrdersWithDelivery` - Fetch orders with custom attributes

---

## Testing the App

### Test Availability Rules
1. Go to Admin Settings page
2. Configure working days, blackout dates, lead time, cutoff hour
3. Click Save
4. Go to storefront cart
5. Verify disabled dates match your rules

### Test Cart Integration
1. Add item to cart on storefront
2. Select delivery date/time in the delivery picker
3. Inspect cart via `/cart.js` to see properties applied
4. Proceed to checkout

### Test Admin Calendar
1. Place a test order with delivery date
2. Go to Admin Calendar page
3. Verify order appears under correct delivery date

---

## Customization

### Change Metafield Namespace/Key
Update in `app/graphql/deliverySettings.js`:
```javascript
export const DELIVERY_SETTINGS_METAFIELD_NAMESPACE = "my_custom_namespace";
export const DELIVERY_SETTINGS_METAFIELD_KEY = "my_custom_key";
```

### Modify Default Settings
Update in `app/graphql/deliverySettings.js`:
```javascript
export const DEFAULT_SETTINGS = {
  // Your custom defaults
};
```

### Customize Widget Appearance
Edit `extensions/delivery-picker/blocks/datepicker.liquid` styles section

### Add More Settings
1. Add fields to DEFAULT_SETTINGS
2. Add form inputs to `app.settings.jsx`
3. Update validation in `datepicker.js`

---

## Troubleshooting

**Q: Settings not saving?**
- Check that Metafield definition exists in Shopify admin
- Verify GraphQL mutation returns no userErrors
- Check browser console for errors

**Q: Dates not disabling on storefront?**
- Verify `datepicker.js` is loading (check browser Network tab)
- Inspect JSON embedded in Liquid for correct format
- Check browser console for validation errors

**Q: Delivery info not appearing in orders?**
- Verify line items have `customAttributes` or cart has `attributes`
- Check that `applyDateToCart()` was called before checkout
- Verify cart utilities are imported correctly

---

## License
MIT
