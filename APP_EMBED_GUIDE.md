# App Embed Extension Guide - Complete Setup

## 1. File Structure for App Embeds

```
extensions/delivery-picker/
├── shopify.extension.toml
├── blocks/
│   └── app-embed.liquid          ← Main embed block (renders in Theme Editor)
├── assets/
│   ├── app-embed.js              ← JavaScript for cart drawer injection
│   └── styles.css                ← Optional CSS
└── locales/
    └── en.default.json           ← Localization metadata
```

### Why This Structure Works:
- **blocks/app-embed.liquid**: TAE blocks are discovered by Theme Editor when `target: "body"`
- **assets/**: JavaScript loaded by the Liquid block
- **locales/**: Provides proper name/description in App embeds UI
- **shopify.extension.toml**: Registers as a Theme App Extension

---

## 2. Correct Schema Configuration

### The Key: `target: "body"`
```liquid
{% schema %}
{
  "name": "Delivery Picker",           ← Shown in App embeds list
  "target": "body",                    ← CRITICAL: Makes it appear as app embed
  "settings": [                        ← Merchant-configurable options
    {
      "type": "text",
      "id": "label_text",
      "label": "Label",
      "default": "Select delivery date"
    },
    {
      "type": "color",
      "id": "accent_color",
      "label": "Color",
      "default": "#008060"
    }
  ]
}
{% endschema %}
```

### Other Valid Targets (for reference):
- `"target": "body"` - Default, appears in App embeds
- `"target": "head"` - Inject in `<head>` (rare)
- `"target": "cart-drawer"` - Only in cart drawer (less discoverable)

**Recommendation**: Use `"target": "body"` for maximum compatibility

---

## 3. Deployment (Not Hot Reload)

To ensure the app appears in Theme Editor:

```bash
# 1. Stop dev server
# (Press Ctrl+C if running)

# 2. Build the app
npm run build

# 3. Restart dev server with fresh registration
shopify app dev --use-localhost --reset

# OR for Cloudflare tunneling (if network allows):
shopify app dev
```

### What `--reset` Does:
- Re-registers app URLs with Shopify
- Forces Theme App Extension to re-sync
- Updates app embed metadata in your store

### Verification Steps:
1. Go to Theme Editor: `https://your-store.myshopify.com/admin/themes`
2. Click "Customize" on active theme
3. Click "App embeds" in sidebar
4. Look for "Delivery Picker" in the list

---

## 4. JavaScript: Detect & Inject into Cart Drawer

### Detection Strategy (Theme-Agnostic)

```javascript
// Multiple selector support for different themes
const CART_DRAWER_SELECTORS = [
  '#CartDrawer',                    // Dawn theme
  '[id*="cart-drawer"]',            // Generic ID selector
  '[class*="cart-drawer"]',         // Generic class selector
  '[role="dialog"][aria-label*="cart" i]', // Semantic HTML
  'cart-drawer',                    // Web Component
  '[data-cart-drawer]',             // Custom data attribute
];

function findCartDrawer() {
  for (const selector of CART_DRAWER_SELECTORS) {
    const drawer = document.querySelector(selector);
    // Must be visible (offsetParent !== null)
    if (drawer && drawer.offsetParent !== null) {
      return drawer;
    }
  }
  return null;
}
```

### Injection Strategy (Safe & No Duplicates)

```javascript
const INJECTED_ATTR = 'data-delivery-picker-injected';

// 1. Check if already injected
function isAlreadyInjected(parent) {
  return parent.querySelector(`[${INJECTED_ATTR}]`) !== null;
}

// 2. Create wrapper element
function createDeliveryPickerElement() {
  const wrapper = document.createElement('div');
  wrapper.id = 'delivery-app-embed-root';
  wrapper.setAttribute(INJECTED_ATTR, 'true');
  // Add your UI here
  return wrapper;
}

// 3. Find safe insertion point (before checkout button)
function findInsertionPoint(cartDrawer) {
  // Priority order
  const INSERTION_SELECTORS = [
    '.cart-drawer-footer',         // Standard footer
    '[class*="cart-drawer"] button[type="submit"]', // Checkout button
    '[role="dialog"] > *:last-child', // Last child in dialog
  ];
  
  for (const selector of INSERTION_SELECTORS) {
    const point = cartDrawer.querySelector(selector);
    if (point) return point;
  }
  return cartDrawer; // Fallback: append to drawer
}

// 4. Inject with safety checks
function injectUI(cartDrawer) {
  // Prevent duplicate injection
  if (isAlreadyInjected(cartDrawer)) {
    console.debug('Already injected, skipping');
    return;
  }
  
  const ui = createDeliveryPickerElement();
  const insertionPoint = findInsertionPoint(cartDrawer);
  
  if (insertionPoint === cartDrawer) {
    cartDrawer.insertAdjacentElement('afterbegin', ui);
  } else {
    insertionPoint.insertAdjacentElement('beforebegin', ui);
  }
}
```

---

## 5. Cart Drawer Detection Events

### AJAX Cart Detection (Most Important)

```javascript
function observeCartDrawerOpening() {
  // 1. MutationObserver for DOM changes
  const observer = new MutationObserver(() => {
    const cartDrawer = findCartDrawer();
    if (cartDrawer && !isAlreadyInjected(cartDrawer)) {
      injectUI(cartDrawer);
    }
  });

  observer.observe(document.body, {
    childList: true,      // Watch for added/removed nodes
    subtree: true,        // Watch entire tree
    attributes: true,     // Watch attribute changes
    attributeFilter: ['aria-hidden', 'open'], // Specific attributes
  });

  // 2. Shopify custom events
  document.addEventListener('shopify:section:load', () => {
    const cartDrawer = findCartDrawer();
    if (cartDrawer && !isAlreadyInjected(cartDrawer)) {
      injectUI(cartDrawer);
    }
  });

  // 3. Fallback: periodic check if using dynamic JS cart
  setInterval(() => {
    const cartDrawer = findCartDrawer();
    if (cartDrawer && !isAlreadyInjected(cartDrawer)) {
      injectUI(cartDrawer);
    }
  }, 1000); // Check every second (disable in production if needed)
}
```

### Complete Initialization

```javascript
function init() {
  // Initial injection on page load
  const cartDrawer = findCartDrawer();
  if (cartDrawer) {
    injectUI(cartDrawer);
  }

  // Watch for future cart drawer openings
  observeCartDrawerOpening();
}

// Wait for DOM ready
if (document.readyState === 'complete' || document.readyState === 'interactive') {
  init();
} else {
  document.addEventListener('DOMContentLoaded', init);
}
```

---

## 6. Common Reasons App Doesn't Appear

### ❌ Issue 1: Wrong `target` Value
**Problem**: Used `"target": "section"` or `"target": "cart-drawer"`
**Solution**: Change to `"target": "body"`
**Why**: Shopify looks for blocks with `target: "body"` when discovering app embeds

### ❌ Issue 2: Not Deployed
**Problem**: Changed files but didn't rebuild/restart
**Solution**: 
```bash
npm run build
shopify app dev --use-localhost --reset
```
**Why**: Hot reload doesn't always sync app embed metadata

### ❌ Issue 3: No Locales File
**Problem**: Missing `locales/en.default.json`
**Solution**: Create:
```json
{
  "ns": "delivery-picker",
  "key": "blocks.app-embed.name",
  "text": "Delivery Picker"
}
```
**Why**: Shopify uses locales for UI display names

### ❌ Issue 4: Missing Block File
**Problem**: Only have `assets/` and `shopify.extension.toml`
**Solution**: Create `blocks/app-embed.liquid` with proper schema
**Why**: Blocks are how TAE registers as app embeds

### ❌ Issue 5: Block File in Wrong Location
**Problem**: Placed block in `snippets/` or root instead of `blocks/`
**Solution**: Move to `extensions/delivery-picker/blocks/app-embed.liquid`
**Why**: Shopify TAE only recognizes `blocks/` directory

### ❌ Issue 6: No Settings in Schema
**Problem**: Blank schema or missing settings
**Solution**: Add at least one setting (even if unused):
```liquid
"settings": [
  {
    "type": "paragraph",
    "content": "Delivery Picker Configuration"
  }
]
```
**Why**: Shopify won't show blocks without configurable settings

### ❌ Issue 7: JavaScript Errors
**Problem**: Console errors prevent injection
**Solution**:
- Check browser DevTools Console (F12) for errors
- Test selectors: `document.querySelector('#CartDrawer')`
- Verify script loads: Check Network tab for `app-embed.js`

### ❌ Issue 8: Cart Drawer Not Detected
**Problem**: AJAX cart drawer loads after script runs
**Solution**: Use MutationObserver + event listeners (shown in section 5)
**Why**: Cart drawer may not exist when page loads

### ❌ Issue 9: Duplicate Injection
**Problem**: App appears multiple times in cart
**Solution**: Use `data-injected` attribute check (shown in section 4)
**Why**: MutationObserver fires many times; mark injected elements

### ❌ Issue 10: Theme Doesn't Show App Embeds Section
**Problem**: Older themes may not support app embeds
**Solution**: 
- Ensure theme supports app embeds (check theme docs)
- Use Web Components if needed
- Fall back to manual theme injection

---

## 7. Testing Checklist

- [ ] Block file at `blocks/app-embed.liquid` ✓
- [ ] Schema has `"target": "body"` ✓
- [ ] Schema has at least one setting ✓
- [ ] Locales file exists ✓
- [ ] `shopify.extension.toml` has `type = "theme"` ✓
- [ ] Ran `npm run build && shopify app dev --use-localhost --reset` ✓
- [ ] App appears in Theme Editor → App embeds ✓
- [ ] Added block to theme ✓
- [ ] Visited storefront and opened cart drawer ✓
- [ ] Delivery picker appears in cart drawer ✓
- [ ] Form submissions work ✓

---

## 8. Production Deployment

Once tested in dev store:

```bash
# 1. Deploy to production
shopify app deploy

# 2. Your merchants can then:
# - Go to Settings → Apps and channels
# - Install your app
# - Go to Theme Editor → App embeds
# - Add "Delivery Picker" to their cart drawer
# - Configure settings
# - Save theme
```

---

## Summary

- **File Structure**: `blocks/app-embed.liquid` + `assets/*.js` + `locales/*.json`
- **Critical Setting**: `"target": "body"` in schema
- **Deployment**: `npm run build && shopify app dev --use-localhost --reset`
- **Detection**: MutationObserver + Shopify events
- **Safety**: Check `data-injected` attribute before injecting
- **Testing**: Verify app appears in Theme Editor → App embeds
