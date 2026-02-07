/**
 * Delivery Picker - Theme App Embed bootstrap
 *
 * Reads widget_display settings from metafield to control:
 * - Which pages show the picker (product, cart drawer, cart page)
 * - Custom CSS selectors for placement
 * - Date requirement enforcement (block checkout, require on cart)
 * - Fulfillment tag exclusions
 */
(function () {
  const DEBUG = true;
  const INJECTED_ATTR = "data-delivery-picker-injected";
  const ROOT_ID = "delivery-app-embed-root";
  const CART_PAGE_ROOT_ID = "delivery-app-cart-page-root";
  const PRODUCT_PAGE_ROOT_ID = "delivery-app-product-page-root";
  let uiSingleton = null;
  let cartPageUiSingleton = null;
  let productPageUiSingleton = null;
  let checkoutBlockerActive = false;
  let feeSyncInProgress = false;

  const CART_DRAWER_SELECTORS = [
    "#CartDrawer",
    "cart-drawer",
    '[id*="cart-drawer"]',
    '[class*="cart-drawer"]',
    '[data-cart-drawer]',
    '[role="dialog"][aria-label*="cart" i]',
  ];

  const INSERT_AFTER_ITEMS_SELECTORS = [
    "#CartDrawer-Items",
    "#CartDrawer-CartItems",
    ".drawer__cart-items-wrapper",
    ".cart-drawer__items",
    ".cart-drawer__contents .cart-items",
    ".drawer__contents .cart-items",
    ".drawer__contents [data-cart-items]",
    "[data-cart-items]",
    "[data-cart-drawer-items]",
    '[id*="CartDrawer-Items"]',
    '[class*="cart-drawer"] [class*="cart-items"]',
    '[class*="cart-drawer"] [class*="drawer__items"]',
    "cart-drawer-items",
    "[data-cart-drawer] form",
    'form[action^="/cart"]',
  ];

  const INSERT_BEFORE_FOOTER_SELECTORS = [
    ".cart-drawer__footer",
    ".cart-drawer-footer",
    '[class*="cart-drawer"] button[type="submit"]',
    '[role="dialog"] > *:last-child',
  ];

  const INSERT_BEFORE_SUBTOTAL_SELECTORS = [
    ".cart-drawer__subtotal",
    ".drawer__footer .totals",
    ".drawer__footer .cart-drawer__footer",
    ".cart-drawer__footer .totals",
    ".cart-drawer__footer .cart-drawer__totals",
    ".drawer__footer .totals",
    "[data-cart-subtotal]",
    "[class*='subtotal']",
  ];

  // Cart page selectors for injecting the picker
  const CART_PAGE_SELECTORS = [
    'form[action="/cart"]',
    '[data-cart-form]',
    ".cart-form",
    "#cart",
    ".cart",
    'main form[action*="/cart"]',
  ];

  const CART_PAGE_SUBTOTAL_SELECTORS = [
    ".cart__footer .totals",
    ".cart__footer .cart-subtotal",
    ".cart__footer [data-cart-subtotal]",
    ".totals",
    "[data-cart-subtotal]",
    "[class*='subtotal']",
  ];

  const CHECKOUT_BUTTON_SELECTORS = [
    'button[name="checkout"]',
    '[type="submit"][name="checkout"]',
    'input[name="checkout"]',
    'a[href*="/checkout"]',
    '.cart__checkout-button',
    '.cart-drawer__checkout-button',
    '[data-cart-checkout-button]',
    'button[type="submit"][class*="checkout"]',
    '#CartDrawer button[type="submit"]',
    '#CartDrawer-Checkout',
    '.cart__ctas button',
    '.cart-drawer__ctas button',
  ];

  /* ── JSON Helpers ───────────────────────────────────────── */

  function safeJsonParse(text, fallback) {
    try {
      return JSON.parse(text);
    } catch (_) {
      if (DEBUG) console.warn("[DeliveryPicker] Failed to parse JSON");
      return fallback;
    }
  }

  function getBlockSettings() {
    var el = document.getElementById("delivery-app-block-settings");
    if (!el) return {};
    return safeJsonParse(el.textContent || el.innerText || "{}", {});
  }

  function getDeliverySettings() {
    var el = document.getElementById("delivery-app-settings-json");
    if (!el) return null;
    return safeJsonParse(el.textContent || el.innerText || "{}", null);
  }

  function getWidgetDisplaySettings() {
    var el = document.getElementById("delivery-app-widget-display-json");
    if (!el) {
      if (DEBUG) console.debug("[DeliveryPicker] No widget display settings found, using defaults");
      return null;
    }
    return safeJsonParse(el.textContent || el.innerText || "{}", null);
  }

  function getFulfillmentSettings() {
    var el = document.getElementById("delivery-app-fulfillment-json");
    if (!el) return null;
    return safeJsonParse(el.textContent || el.innerText || "{}", null);
  }

  function renderMethodIcon(iconKey, fallbackKey, iconUrl, iconSvg) {
    if (iconSvg && typeof iconSvg === "string" && iconSvg.trim()) {
      return iconSvg;
    }
    if (iconUrl && typeof iconUrl === "string" && iconUrl.trim()) {
      return '<img src="' + iconUrl + '" alt="" style="width:28px;height:28px;object-fit:contain;" />';
    }
    var icons = {
      pickup:
        '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M3 7h6l3-3h9v7h-4l-2 2H7l-4-4Z"/>' +
          '<path d="M7 7v10h10"/>' +
          '<path d="M5 17h6"/>' +
        '</svg>',
      truck:
        '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M10 17h4v-5H10v5Z"/>' +
          '<path d="M2 7h11l2 3h7v7h-3"/>' +
          '<circle cx="7" cy="17" r="2"/>' +
          '<circle cx="17" cy="17" r="2"/>' +
        '</svg>',
      box:
        '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
          '<rect x="3" y="4" width="18" height="14" rx="2"/>' +
          '<path d="M3 7h18"/>' +
          '<path d="M7 18h10"/>' +
        '</svg>',
      pin:
        '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M12 22s7-5.5 7-12a7 7 0 0 0-14 0c0 6.5 7 12 7 12Z"/>' +
          '<circle cx="12" cy="10" r="3"/>' +
        '</svg>',
      clock:
        '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
          '<circle cx="12" cy="12" r="9"/>' +
          '<path d="M12 7v5l3 2"/>' +
        '</svg>',
    };
    return icons[iconKey] || icons[fallbackKey] || icons.box;
  }

  function formatDateStr(date) {
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1).padStart(2, "0");
    var d = String(date.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  function isVisible(el) {
    if (!el) return false;
    return el.offsetParent !== null || el.getClientRects().length > 0;
  }

  /* ── Page Detection ─────────────────────────────────────── */

  function isCartPage() {
    return window.location.pathname === "/cart" ||
           window.location.pathname === "/cart/";
  }

  /* ── Tag Exclusion Check ────────────────────────────────── */

  function shouldHideForTags() {
    var fulfillment = getFulfillmentSettings();
    if (!fulfillment || !fulfillment.advanced || !fulfillment.advanced.excludedTags) return false;
    var excludedTags = fulfillment.advanced.excludedTags;
    if (!excludedTags.length) return false;

    // Check product page tags
    var productJsonEl = document.querySelector('[type="application/json"][data-product-json]') ||
                        document.querySelector('script#product-json') ||
                        document.querySelector('script[data-product-json]');
    if (productJsonEl) {
      try {
        var product = JSON.parse(productJsonEl.textContent);
        if (product && product.tags) {
          var productTags = Array.isArray(product.tags) ? product.tags :
            (typeof product.tags === "string" ? product.tags.split(",").map(function(t) { return t.trim().toLowerCase(); }) : []);
          for (var i = 0; i < excludedTags.length; i++) {
            if (productTags.indexOf(excludedTags[i].toLowerCase()) !== -1) {
              if (DEBUG) console.debug("[DeliveryPicker] Hidden due to excluded tag:", excludedTags[i]);
              return true;
            }
          }
        }
      } catch (_) {}
    }
    return false;
  }

  /* ── Cart Drawer Helpers ────────────────────────────────── */

  function findCartDrawer() {
    for (var i = 0; i < CART_DRAWER_SELECTORS.length; i++) {
      var el = document.querySelector(CART_DRAWER_SELECTORS[i]);
      if (el && isVisible(el)) return el;
    }
    for (var i = 0; i < CART_DRAWER_SELECTORS.length; i++) {
      var el = document.querySelector(CART_DRAWER_SELECTORS[i]);
      if (el) return el;
    }
    return null;
  }

  function findExistingUI(rootId) {
    return document.querySelector("#" + (rootId || ROOT_ID) + "[" + INJECTED_ATTR + "]");
  }

  function findInsertAfterItems(cartDrawer) {
    for (var i = 0; i < INSERT_AFTER_ITEMS_SELECTORS.length; i++) {
      var el = cartDrawer.querySelector(INSERT_AFTER_ITEMS_SELECTORS[i]);
      if (el) return el;
    }
    return null;
  }

  function findInsertBeforeFooter(cartDrawer) {
    for (var i = 0; i < INSERT_BEFORE_FOOTER_SELECTORS.length; i++) {
      var el = cartDrawer.querySelector(INSERT_BEFORE_FOOTER_SELECTORS[i]);
      if (el) return el;
    }
    return null;
  }

  function findInsertBeforeSubtotal(cartDrawer) {
    for (var i = 0; i < INSERT_BEFORE_SUBTOTAL_SELECTORS.length; i++) {
      var el = cartDrawer.querySelector(INSERT_BEFORE_SUBTOTAL_SELECTORS[i]);
      if (el) return el;
    }
    return null;
  }

  function findCartPageSubtotal(container) {
    for (var i = 0; i < CART_PAGE_SUBTOTAL_SELECTORS.length; i++) {
      var el = container.querySelector(CART_PAGE_SUBTOTAL_SELECTORS[i]);
      if (el) return el;
    }
    return null;
  }
  function insertAfter(referenceEl, newEl) {
    var parent = referenceEl && referenceEl.parentNode;
    if (!parent) return false;
    if (referenceEl.nextSibling) parent.insertBefore(newEl, referenceEl.nextSibling);
    else parent.appendChild(newEl);
    return true;
  }

  function insertBefore(referenceEl, newEl) {
    var parent = referenceEl && referenceEl.parentNode;
    if (!parent) return false;
    parent.insertBefore(newEl, referenceEl);
    return true;
  }

  /* ── Create UI ──────────────────────────────────────────── */

  function createUI(settings, rootId) {
    var widgetSettings = getWidgetDisplaySettings() || {};
    var appearance = widgetSettings.appearance || {};
    var methodDisplay = appearance.methodDisplay || {};
    var methodStyle = methodDisplay.style || {};
    var widgetStyle = methodStyle.widget || {};
    var methodOptions = methodDisplay.methodOptions || {};
    var fulfillmentSettings = getFulfillmentSettings() || {};
    var pickupSettings = fulfillmentSettings.pickup || {};
    var localDeliverySettings = fulfillmentSettings.delivery || {};
    var standardShippingSettings = fulfillmentSettings.standardShipping || {};
    var pickupEnabled = !!pickupSettings.enabled;
    var localDeliveryEnabled = !!localDeliverySettings.enabled;
    var shippingEnabled = standardShippingSettings.enabled !== false;
    var currentMethod = shippingEnabled ? "shipping" : localDeliveryEnabled ? "local_delivery" : pickupEnabled ? "pickup" : "shipping";
    var localCheckPassed = false;
    
    if (DEBUG) {
      console.debug("[DeliveryPicker] createUI appearance:", JSON.stringify(appearance));
      console.debug("[DeliveryPicker] createUI methodDisplay:", JSON.stringify(methodDisplay));
    }

    var wrapper = document.createElement("div");
    wrapper.id = rootId || ROOT_ID;
    wrapper.className = "delivery-app-embed";
    wrapper.setAttribute(INJECTED_ATTR, "true");
    if (widgetStyle.background) wrapper.style.background = widgetStyle.background;
    if (widgetStyle.borderColor) wrapper.style.borderTopColor = widgetStyle.borderColor;
    if (!pickupEnabled && !localDeliveryEnabled) {
      wrapper.classList.add("delivery-app-embed--single");
    }

    var title = null;
    var singleCard = null;
    if (!pickupEnabled && !localDeliveryEnabled) {
      var singleLabel = methodOptions.shipping && methodOptions.shipping.label ? methodOptions.shipping.label : "Shipping";
      title = document.createElement("p");
      title.className = "delivery-app-embed__title";
      title.textContent = settings.labelText || "Pick a delivery date that works best for you";
      singleCard = document.createElement("div");
      singleCard.className = "delivery-app-embed__single-card";
      singleCard.innerHTML =
        '<div class="delivery-app-embed__single-icon" style="color:' + ((methodStyle.icon && methodStyle.icon.color) || "#111827") + ';">' +
          renderMethodIcon(
            methodOptions.shipping && methodOptions.shipping.icon,
            "box",
            methodOptions.shipping && methodOptions.shipping.iconUrl,
            methodOptions.shipping && methodOptions.shipping.iconSvg
          ) +
        '</div>' +
        '<div class="delivery-app-embed__single-label" style="color:' + ((methodStyle.card && methodStyle.card.textColor) || "#111827") + ';font-size:' + ((methodStyle.card && methodStyle.card.fontSize) || "14px") + ';font-weight:' + ((methodStyle.card && methodStyle.card.fontWeight) || "600") + ';">' + singleLabel + '</div>';
    }

    if (localDeliveryEnabled && !title) {
      title = document.createElement("p");
      title.className = "delivery-app-embed__title";
      title.textContent = settings.labelText || "Pick a delivery date that works best for you";
    }

    // Shipping badge (method header)
    var badge = null;
    if (methodDisplay.showMethodHeader !== false || (!pickupEnabled && !localDeliveryEnabled)) {
      badge = document.createElement("div");
      badge.className = "delivery-app-embed__badge";
      badge.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16v-2"/>' +
        '<polyline points="3.29 7 12 12 20.71 7"/>' +
        '<line x1="12" y1="22" x2="12" y2="12"/>' +
        '</svg>' +
        '<span class="delivery-app-embed__badge-text">Shipping</span>';
    }

    var form = document.createElement("div");
    form.className = "delivery-app-embed__form";

    var localRestrictionBlock = document.createElement("div");
    localRestrictionBlock.className = "delivery-app-embed__restriction";
    localRestrictionBlock.style.display = "none";
    localRestrictionBlock.innerHTML =
      '<div class="delivery-app-embed__restriction-title">Enter your ' +
        '<span data-restriction-label>postal code</span>' +
        " and tap check for local delivery</div>" +
      '<div class="delivery-app-embed__restriction-row">' +
        '<input class="delivery-app-embed__restriction-input" type="text" placeholder="" />' +
        '<div class="delivery-app-embed__restriction-type" data-restriction-type>Postal code</div>' +
      "</div>" +
      '<button type="button" class="delivery-app-embed__restriction-btn">Check</button>' +
      '<div class="delivery-app-embed__restriction-message" aria-live="polite"></div>';

    var restrictionInput = localRestrictionBlock.querySelector(".delivery-app-embed__restriction-input");
    var restrictionBtn = localRestrictionBlock.querySelector(".delivery-app-embed__restriction-btn");
    var restrictionMsg = localRestrictionBlock.querySelector(".delivery-app-embed__restriction-message");
    var restrictionTypeEl = localRestrictionBlock.querySelector("[data-restriction-type]");
    var restrictionLabelEl = localRestrictionBlock.querySelector("[data-restriction-label]");

    var methodToggle = null;
    var pickupDetails = null;
    if (pickupEnabled || localDeliveryEnabled || shippingEnabled) {
      methodToggle = document.createElement("div");
      methodToggle.className = "delivery-app-embed__method-toggle";
      if ((pickupEnabled && localDeliveryEnabled) || (shippingEnabled && (pickupEnabled || localDeliveryEnabled))) {
        methodToggle.classList.add("delivery-app-embed__method-toggle--triple");
      }
      var cards = [];
      if (pickupEnabled) {
        var pickupLabel = methodOptions.pickup && methodOptions.pickup.label ? methodOptions.pickup.label : "Store pickup";
        var pickupIcon = methodOptions.pickup && methodOptions.pickup.icon ? methodOptions.pickup.icon : "pickup";
        cards.push(
          '<label class="delivery-app-embed__method-card" data-method="pickup" style="background:' + ((methodStyle.card && methodStyle.card.background) || "#f8fafc") + ';border-color:' + ((methodStyle.card && methodStyle.card.borderColor) || "#d1d5db") + ';border-radius:' + ((methodStyle.card && methodStyle.card.borderRadius) || "12px") + ';">' +
            '<input type="radio" name="delivery-method" value="pickup" />' +
            '<div class="delivery-app-embed__method-icon" style="color:' + ((methodStyle.icon && methodStyle.icon.color) || "#111827") + ';">' +
              renderMethodIcon(pickupIcon, "pickup", methodOptions.pickup && methodOptions.pickup.iconUrl, methodOptions.pickup && methodOptions.pickup.iconSvg) +
            '</div>' +
            '<div class="delivery-app-embed__method-label" style="color:' + ((methodStyle.card && methodStyle.card.textColor) || "#111827") + ';font-size:' + ((methodStyle.card && methodStyle.card.fontSize) || "14px") + ';font-weight:' + ((methodStyle.card && methodStyle.card.fontWeight) || "600") + ';">' + pickupLabel + '</div>' +
          '</label>'
        );
      }
      if (localDeliveryEnabled) {
        var localLabel = methodOptions.local_delivery && methodOptions.local_delivery.label ? methodOptions.local_delivery.label : "Local delivery";
        var localIcon = methodOptions.local_delivery && methodOptions.local_delivery.icon ? methodOptions.local_delivery.icon : "truck";
        cards.push(
          '<label class="delivery-app-embed__method-card" data-method="local_delivery" style="background:' + ((methodStyle.card && methodStyle.card.background) || "#f8fafc") + ';border-color:' + ((methodStyle.card && methodStyle.card.borderColor) || "#d1d5db") + ';border-radius:' + ((methodStyle.card && methodStyle.card.borderRadius) || "12px") + ';">' +
            '<input type="radio" name="delivery-method" value="local_delivery" />' +
            '<div class="delivery-app-embed__method-icon" style="color:' + ((methodStyle.icon && methodStyle.icon.color) || "#111827") + ';">' +
              renderMethodIcon(localIcon, "truck", methodOptions.local_delivery && methodOptions.local_delivery.iconUrl, methodOptions.local_delivery && methodOptions.local_delivery.iconSvg) +
            '</div>' +
            '<div class="delivery-app-embed__method-label" style="color:' + ((methodStyle.card && methodStyle.card.textColor) || "#111827") + ';font-size:' + ((methodStyle.card && methodStyle.card.fontSize) || "14px") + ';font-weight:' + ((methodStyle.card && methodStyle.card.fontWeight) || "600") + ';">' + localLabel + '</div>' +
          '</label>'
        );
      }
      if (shippingEnabled) {
        var shipLabel = methodOptions.shipping && methodOptions.shipping.label ? methodOptions.shipping.label : "Shipping";
        var shipIcon = methodOptions.shipping && methodOptions.shipping.icon ? methodOptions.shipping.icon : "box";
        cards.push(
          '<label class="delivery-app-embed__method-card" data-method="shipping" style="background:' + ((methodStyle.card && methodStyle.card.background) || "#f8fafc") + ';border-color:' + ((methodStyle.card && methodStyle.card.borderColor) || "#d1d5db") + ';border-radius:' + ((methodStyle.card && methodStyle.card.borderRadius) || "12px") + ';">' +
            '<input type="radio" name="delivery-method" value="shipping" />' +
            '<div class="delivery-app-embed__method-icon" style="color:' + ((methodStyle.icon && methodStyle.icon.color) || "#111827") + ';">' +
              renderMethodIcon(shipIcon, "box", methodOptions.shipping && methodOptions.shipping.iconUrl, methodOptions.shipping && methodOptions.shipping.iconSvg) +
            '</div>' +
            '<div class="delivery-app-embed__method-label" style="color:' + ((methodStyle.card && methodStyle.card.textColor) || "#111827") + ';font-size:' + ((methodStyle.card && methodStyle.card.fontSize) || "14px") + ';font-weight:' + ((methodStyle.card && methodStyle.card.fontWeight) || "600") + ';">' + shipLabel + '</div>' +
          '</label>'
        );
      }
      methodToggle.innerHTML = cards.join("");
      methodToggle.querySelectorAll(".delivery-app-embed__method-card").forEach(function (card) {
        var isActive = card.classList.contains("is-active");
        if (isActive) {
          if (methodStyle.selectedCard && methodStyle.selectedCard.background) card.style.background = methodStyle.selectedCard.background;
          if (methodStyle.selectedCard && methodStyle.selectedCard.borderColor) card.style.borderColor = methodStyle.selectedCard.borderColor;
        }
      });

    if (pickupEnabled) {
      pickupDetails = document.createElement("div");
      pickupDetails.className = "delivery-app-embed__pickup-details";
      var pickupLocations = pickupSettings.locations && pickupSettings.locations.length
        ? pickupSettings.locations.filter(function (l) { return l.enabled !== false; })
        : [{ name: pickupSettings.locationName || "Pickup location", address: pickupSettings.address || "Address not set" }];
      var selectedPickupIndex = 0;
      var pickupName = pickupLocations[0].name || "Pickup location";
      var pickupAddress = pickupLocations[0].address || "Address not set";
      var pickupInstructions = pickupSettings.instructions || "";
      pickupDetails.innerHTML =
        '<div class="delivery-app-embed__pickup-helper">Choose the nearest location for your pickup</div>' +
        '<div class="delivery-app-embed__pickup-list">' +
          pickupLocations
            .map(function (loc, idx) {
              return (
                '<button type="button" class="delivery-app-embed__pickup-card' + (idx === 0 ? " is-selected" : "") + '" data-pickup-index="' + idx + '">' +
                  '<div class="delivery-app-embed__pickup-check">✓</div>' +
                  '<div class="delivery-app-embed__pickup-text">' +
                    '<div class="delivery-app-embed__pickup-title">' + (loc.name || "Pickup location") + '</div>' +
                    '<div class="delivery-app-embed__pickup-address">' + (loc.address || "Address not set") + '</div>' +
                  '</div>' +
                '</button>'
              );
            })
            .join("") +
        '</div>' +
        (pickupInstructions ? '<div class="delivery-app-embed__pickup-instructions">' + pickupInstructions + '</div>' : "");

      pickupDetails.addEventListener("click", function (e) {
        var target = e.target;
        var card = target && target.closest ? target.closest(".delivery-app-embed__pickup-card") : null;
        if (!card) return;
        var idx = parseInt(card.getAttribute("data-pickup-index"), 10);
        if (isNaN(idx)) return;
        selectedPickupIndex = idx;
        pickupDetails.querySelectorAll(".delivery-app-embed__pickup-card").forEach(function (el) {
          el.classList.toggle("is-selected", el === card);
        });
      });
    }
    }

    // Unique IDs to avoid collisions between cart drawer, cart page, and product page instances
    var dateId = "delivery-date-input" + 
      (rootId === CART_PAGE_ROOT_ID ? "-cart" : 
       rootId === PRODUCT_PAGE_ROOT_ID ? "-product" : "");
    var timeId = "delivery-time-input" + 
      (rootId === CART_PAGE_ROOT_ID ? "-cart" : 
       rootId === PRODUCT_PAGE_ROOT_ID ? "-product" : "");

    // Date group
    var groupDate = document.createElement("div");
    groupDate.className = "delivery-app-embed__group";
    var dateLabel = document.createElement("label");
    dateLabel.className = "delivery-app-embed__label";
    dateLabel.setAttribute("for", dateId);
    dateLabel.textContent = "Shipping date";

    var dateInputWrap = document.createElement("div");
    dateInputWrap.className = "delivery-app-embed__input-wrapper";
    dateInputWrap.innerHTML =
      '<svg class="delivery-app-embed__input-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>' +
      '<line x1="16" y1="2" x2="16" y2="6"/>' +
      '<line x1="8" y1="2" x2="8" y2="6"/>' +
      '<line x1="3" y1="10" x2="21" y2="10"/>' +
      '</svg>';

    var dateInput = document.createElement("input");
    dateInput.className = "delivery-app-embed__input";
    dateInput.type = "date";
    dateInput.id = dateId;
    dateInput.name = "delivery-date";
    dateInput.autocomplete = "off";
    dateInputWrap.appendChild(dateInput);

    // Validation setup
    var deliverySettings = getDeliverySettings() || {};
    var workingDays = deliverySettings.workingDays || {
      monday: true, tuesday: true, wednesday: true,
      thursday: true, friday: true, saturday: false, sunday: false,
    };
    var blackoutDates = deliverySettings.blackoutDates || [];
    var cutoffHour = typeof deliverySettings.cutoffHour === "number" ? deliverySettings.cutoffHour : 15;
    var leadTime = typeof deliverySettings.leadTime === "number" ? deliverySettings.leadTime : 1;
    var shippingLeadDays = typeof standardShippingSettings.estimatedDaysMin === "number"
      ? standardShippingSettings.estimatedDaysMin
      : parseInt(standardShippingSettings.estimatedDaysMin || leadTime, 10);
    if (isNaN(shippingLeadDays)) shippingLeadDays = leadTime;
    var pickupLeadHours = typeof pickupSettings.leadTimeHours === "number"
      ? pickupSettings.leadTimeHours
      : parseFloat(pickupSettings.leadTimeHours || 2);
    if (isNaN(pickupLeadHours)) pickupLeadHours = 2;
    var localLeadDays = typeof localDeliverySettings.leadTimeDays === "number"
      ? localDeliverySettings.leadTimeDays
      : parseInt(localDeliverySettings.leadTimeDays || leadTime, 10);
    if (isNaN(localLeadDays)) localLeadDays = leadTime;

    var today = new Date();
    var minDate = new Date(today);
    minDate.setDate(minDate.getDate() + leadTime);
    dateInput.min = formatDateStr(minDate);

    var dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

    function isWorkingDay(date) {
      return !!workingDays[dayNames[date.getDay()]];
    }

    function isBlackout(dateStr) {
      return blackoutDates.indexOf(dateStr) !== -1;
    }

    function getPickupDayKey(date) {
      var keys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
      return keys[date.getDay()];
    }

    function parseTimeToMinutes(timeStr) {
      var parts = (timeStr || "").split(":");
      if (parts.length < 2) return null;
      return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
    }

    function minutesToTimeStr(minutes) {
      var h = Math.floor(minutes / 60);
      var m = minutes % 60;
      return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
    }

    function buildPickupSlots(openStr, closeStr, stepMinutes) {
      var openMin = parseTimeToMinutes(openStr);
      var closeMin = parseTimeToMinutes(closeStr);
      if (openMin === null || closeMin === null || closeMin <= openMin) return [];
      var slots = [];
      for (var t = openMin; t <= closeMin; t += stepMinutes) {
        slots.push(minutesToTimeStr(t));
      }
      return slots;
    }

    groupDate.appendChild(dateLabel);
    groupDate.appendChild(dateInputWrap);

    // Time group
    var groupTime = document.createElement("div");
    groupTime.className = "delivery-app-embed__group";
    var timeLabel = document.createElement("label");
    timeLabel.className = "delivery-app-embed__label";
    timeLabel.setAttribute("for", timeId);
    timeLabel.textContent = "Shipping time";

    var timeInputWrap = document.createElement("div");
    timeInputWrap.className = "delivery-app-embed__input-wrapper";
    timeInputWrap.innerHTML =
      '<svg class="delivery-app-embed__input-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="12" cy="12" r="10"/>' +
      '<polyline points="12 6 12 12 16 14"/>' +
      '</svg>';

    var timeInput = document.createElement("input");
    timeInput.className = "delivery-app-embed__input";
    timeInput.type = "time";
    timeInput.id = timeId;
    timeInput.name = "delivery-time";
    timeInput.autocomplete = "off";
    timeInputWrap.appendChild(timeInput);

    var pickupSlotSelect = null;
    if (pickupEnabled) {
      pickupSlotSelect = document.createElement("select");
      pickupSlotSelect.className = "delivery-app-embed__input delivery-app-embed__input--select";
      pickupSlotSelect.setAttribute("aria-label", "Pickup time slot");
      pickupSlotSelect.style.display = "none";
      timeInputWrap.appendChild(pickupSlotSelect);
    }

    groupTime.appendChild(timeLabel);
    groupTime.appendChild(timeInputWrap);

    var message = document.createElement("div");
    message.className = "delivery-app-embed__message";
    message.setAttribute("aria-live", "polite");

    form.appendChild(groupDate);
    form.appendChild(groupTime);

    if (title) {
      if (methodStyle.title) {
        if (methodStyle.title.color) title.style.color = methodStyle.title.color;
        if (methodStyle.title.fontSize) title.style.fontSize = methodStyle.title.fontSize;
        if (methodStyle.title.fontWeight) title.style.fontWeight = methodStyle.title.fontWeight;
      }
      wrapper.appendChild(title);
    }
    if (singleCard) wrapper.appendChild(singleCard);
    if (badge) wrapper.appendChild(badge);
    if (methodToggle) wrapper.appendChild(methodToggle);
    if (pickupDetails) wrapper.appendChild(pickupDetails);
    wrapper.appendChild(localRestrictionBlock);
    wrapper.appendChild(form);
    var feeSummary = document.createElement("div");
    feeSummary.className = "delivery-app-embed__fee";
    feeSummary.style.display = "none";
    wrapper.appendChild(feeSummary);
    wrapper.appendChild(message);

    function renderPickupSlots() {
      if (!pickupSlotSelect) return;
      var selectedLocation = pickupLocations && pickupLocations[selectedPickupIndex] ? pickupLocations[selectedPickupIndex] : null;
      var locationHours = selectedLocation && selectedLocation.hours ? selectedLocation.hours : pickupSettings.hours;
      pickupSlotSelect.innerHTML = "";
      var selectedDate = dateInput.value ? new Date(dateInput.value + "T00:00:00") : null;
      if (!selectedDate || isNaN(selectedDate.getTime())) {
        var opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "Select a pickup date first";
        opt.disabled = true;
        opt.selected = true;
        pickupSlotSelect.appendChild(opt);
        return;
      }
      var dayKey = getPickupDayKey(selectedDate);
      var hours = (locationHours && locationHours[dayKey]) || null;
      if (!hours || hours.enabled === false) {
        var optClosed = document.createElement("option");
        optClosed.value = "";
        optClosed.textContent = "No pickup slots available";
        optClosed.disabled = true;
        optClosed.selected = true;
        pickupSlotSelect.appendChild(optClosed);
        return;
      }
      var slots = buildPickupSlots(hours.open || "09:00", hours.close || "17:00", 30);
      if (!slots.length) {
        var optEmpty = document.createElement("option");
        optEmpty.value = "";
        optEmpty.textContent = "No pickup slots available";
        optEmpty.disabled = true;
        optEmpty.selected = true;
        pickupSlotSelect.appendChild(optEmpty);
        return;
      }
      var optDefault = document.createElement("option");
      optDefault.value = "";
      optDefault.textContent = "Select a pickup time";
      optDefault.disabled = true;
      optDefault.selected = true;
      pickupSlotSelect.appendChild(optDefault);
      for (var i = 0; i < slots.length; i++) {
        var optSlot = document.createElement("option");
        optSlot.value = slots[i];
        optSlot.textContent = slots[i];
        pickupSlotSelect.appendChild(optSlot);
      }
    }

    function updateMethodUI() {
      if (!pickupEnabled && !localDeliveryEnabled && !shippingEnabled) return;
      window.__deliveryPickerCurrentMethod = currentMethod;
      if (methodToggle) {
        var pickupRadio = methodToggle.querySelector('input[value="pickup"]');
        var localRadio = methodToggle.querySelector('input[value="local_delivery"]');
        var shippingRadio = methodToggle.querySelector('input[value="shipping"]');
        if (pickupRadio) pickupRadio.checked = currentMethod === "pickup";
        if (localRadio) localRadio.checked = currentMethod === "local_delivery";
        if (shippingRadio) shippingRadio.checked = currentMethod === "shipping";
        methodToggle.querySelectorAll(".delivery-app-embed__method-card").forEach(function(card) {
          var method = card.getAttribute("data-method");
          var isActive = method === currentMethod;
          if (isActive) card.classList.add("is-active");
          else card.classList.remove("is-active");
          if (methodStyle && methodStyle.card) {
            card.style.background = isActive && methodStyle.selectedCard && methodStyle.selectedCard.background
              ? methodStyle.selectedCard.background
              : (methodStyle.card.background || card.style.background);
            card.style.borderColor = isActive && methodStyle.selectedCard && methodStyle.selectedCard.borderColor
              ? methodStyle.selectedCard.borderColor
              : (methodStyle.card.borderColor || card.style.borderColor);
          }
          if (methodStyle && methodStyle.card && methodStyle.card.textColor) {
            var label = card.querySelector(".delivery-app-embed__method-label");
            if (label) {
              label.style.color = isActive && methodStyle.selectedCard && methodStyle.selectedCard.textColor
                ? methodStyle.selectedCard.textColor
                : methodStyle.card.textColor;
            }
          }
        });
      }
      var badgeTextEl = badge && badge.querySelector(".delivery-app-embed__badge-text");
      if (currentMethod === "pickup") {
        if (badgeTextEl) badgeTextEl.textContent = methodOptions.pickup && methodOptions.pickup.label ? methodOptions.pickup.label : "Pickup";
        dateLabel.textContent = "Pickup date";
        timeLabel.textContent = "Pickup time";
        if (pickupDetails) pickupDetails.style.display = "block";
        if (pickupSlotSelect) {
          pickupSlotSelect.style.display = "block";
          timeInput.style.display = "none";
          timeInput.value = pickupSlotSelect.value || "";
          renderPickupSlots();
        }
        var pickupMin = new Date(today);
        pickupMin.setDate(pickupMin.getDate() + Math.ceil(pickupLeadHours / 24));
        minDate = pickupMin;
        dateInput.min = formatDateStr(pickupMin);
        localRestrictionBlock.style.display = "none";
        dateInput.disabled = false;
        timeInput.disabled = false;
        groupDate.style.display = "block";
        groupTime.style.display = "block";
      } else if (currentMethod === "local_delivery") {
        if (badgeTextEl) badgeTextEl.textContent = methodOptions.local_delivery && methodOptions.local_delivery.label ? methodOptions.local_delivery.label : "Local delivery";
        dateLabel.textContent = "Local delivery date";
        timeLabel.textContent = "Local delivery time";
        if (pickupDetails) pickupDetails.style.display = "none";
        if (pickupSlotSelect) {
          pickupSlotSelect.style.display = "none";
          timeInput.style.display = "block";
        }
        var localMin = new Date(today);
        localMin.setDate(localMin.getDate() + localLeadDays);
        minDate = localMin;
        dateInput.min = formatDateStr(localMin);
        localRestrictionBlock.style.display =
          localDeliverySettings.restrictions && localDeliverySettings.restrictions.mode !== "none"
            ? "block"
            : "none";
        localCheckPassed = localRestrictionBlock.style.display === "none";
        dateInput.disabled = localRestrictionBlock.style.display === "block";
        timeInput.disabled = localRestrictionBlock.style.display === "block";
        groupDate.style.display = localRestrictionBlock.style.display === "block" ? "none" : "block";
        groupTime.style.display = localRestrictionBlock.style.display === "block" ? "none" : "block";
      } else {
        if (badgeTextEl) badgeTextEl.textContent = methodOptions.shipping && methodOptions.shipping.label ? methodOptions.shipping.label : "Shipping";
        dateLabel.textContent = "Shipping date";
        timeLabel.textContent = "Shipping time";
        if (pickupDetails) pickupDetails.style.display = "none";
        if (pickupSlotSelect) {
          pickupSlotSelect.style.display = "none";
          timeInput.style.display = "block";
        }
        var deliveryMin = new Date(today);
        deliveryMin.setDate(deliveryMin.getDate() + shippingLeadDays);
        minDate = deliveryMin;
        dateInput.min = formatDateStr(deliveryMin);
        localRestrictionBlock.style.display = "none";
        dateInput.disabled = false;
        timeInput.disabled = false;
        groupDate.style.display = "block";
        groupTime.style.display = "block";
      }
    }

    function normalizeList(text) {
      return String(text || "")
        .split(",")
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);
    }

    function getPickupBlackouts() {
      var selectedLocation = pickupLocations && pickupLocations[selectedPickupIndex] ? pickupLocations[selectedPickupIndex] : null;
      var raw = selectedLocation && selectedLocation.blackoutDates ? selectedLocation.blackoutDates : "";
      return normalizeList(raw);
    }

    function syncRestrictionLabels() {
      var restrictions = localDeliverySettings.restrictions || { mode: "none" };
      var mode = restrictions.mode || "none";
      var label = "postal code";
      var type = "Postal code";
      if (mode === "zip_postal") {
        label = "zip or postal code";
        type = "Postal code";
      } else if (mode === "radius") {
        label = "distance";
        type = "Miles";
      } else if (mode === "state_city") {
        label = "state or city";
        type = "State/City";
      } else if (mode === "country") {
        label = "country";
        type = "Country";
      }
      restrictionLabelEl.textContent = label;
      restrictionTypeEl.textContent = type;
      restrictionInput.placeholder = type;
    }

    function validateRestrictionInput() {
      var restrictions = localDeliverySettings.restrictions || { mode: "none" };
      var mode = restrictions.mode || "none";
      var value = (restrictionInput.value || "").trim().toLowerCase();
      if (mode === "none") return { ok: true, message: "" };
      if (!value) return { ok: false, message: "Please enter a value to check." };

      if (mode === "zip_postal") {
        var list = normalizeList(restrictions.zipPostal);
        var zipOk = list.length ? list.includes(value) : false;
        return {
          ok: zipOk,
          message: list.length
            ? (zipOk ? "We deliver to this postal code." : "We do not deliver to this postal code.")
            : "No postal codes configured.",
        };
      }

      if (mode === "state_city") {
        var scList = normalizeList(restrictions.stateCity);
        var scOk = scList.length ? scList.includes(value) : false;
        return {
          ok: scOk,
          message: scList.length
            ? (scOk ? "We deliver to this area." : "We do not deliver to this area.")
            : "No states/cities configured.",
        };
      }

      if (mode === "country") {
        var cList = normalizeList(restrictions.country);
        var cOk = cList.length ? cList.includes(value) : false;
        return {
          ok: cOk,
          message: cList.length
            ? (cOk ? "We deliver to this country." : "We do not deliver to this country.")
            : "No countries configured.",
        };
      }

      if (mode === "radius") {
        var max = parseFloat(String(restrictions.maxRadius || "").replace(/[^0-9.]/g, ""));
        var inputVal = parseFloat(String(value).replace(/[^0-9.]/g, ""));
        if (isNaN(max)) return { ok: false, message: "No radius configured." };
        if (isNaN(inputVal)) return { ok: false, message: "Enter a valid distance." };
        return {
          ok: inputVal <= max,
          message: inputVal <= max ? "We deliver to your location." : "Outside delivery radius.",
        };
      }

      return { ok: false, message: "Invalid restriction mode." };
    }

    // Validation functions
    function validateDate() {
      var dateStr = dateInput.value;
      dateInput.setCustomValidity("");
      if (!dateStr) return "";

      var selected = new Date(dateStr + "T00:00:00");
      var selectedStr = formatDateStr(selected);

      if (selected < minDate) return "This date is before the allowed lead time.";
      if (currentMethod === "pickup" && pickupEnabled) {
        var dayKey = getPickupDayKey(selected);
        var selectedLocation = pickupLocations && pickupLocations[selectedPickupIndex] ? pickupLocations[selectedPickupIndex] : null;
        var locationHours = selectedLocation && selectedLocation.hours ? selectedLocation.hours : pickupSettings.hours;
        var pickupDay = locationHours && locationHours[dayKey];
        if (!pickupDay || pickupDay.enabled === false) {
          return "Pickup is not available on this day.";
        }
        var pickupBlackouts = getPickupBlackouts();
        if (pickupBlackouts.indexOf(selectedStr.toLowerCase()) !== -1) {
          return "Pickup is not available on this date.";
        }
      } else if (currentMethod === "local_delivery" && localRestrictionBlock.style.display === "block" && !localCheckPassed) {
        return "Please verify your address first.";
      } else {
        if (!isWorkingDay(selected)) return "This date is not available for delivery.";
        if (isBlackout(selectedStr)) return "This date is blocked for delivery.";
      }
      return "";
    }

    function validateTime() {
      var dateStr = dateInput.value;
      var timeStr = timeInput.value;
      timeInput.setCustomValidity("");
      if (!dateStr || !timeStr) return "";

      var selectedStr = formatDateStr(new Date(dateStr + "T00:00:00"));
      if (currentMethod === "shipping" && selectedStr === formatDateStr(today)) {
        var hour = parseInt(timeStr.split(":")[0], 10);
        if (!isNaN(hour) && hour >= cutoffHour) {
          return "Selected time is past the same-day cutoff hour.";
        }
      }
      return "";
    }

    function runValidation() {
      var dateError = validateDate();
      if (dateError) {
        dateInput.setCustomValidity(dateError);
        dateInput.reportValidity();
        message.textContent = dateError;
        message.className = "delivery-app-embed__message error";
        return false;
      }
      var timeError = validateTime();
      if (timeError) {
        timeInput.setCustomValidity(timeError);
        timeInput.reportValidity();
        message.textContent = timeError;
        message.className = "delivery-app-embed__message error";
        return false;
      }
      message.textContent = "";
      message.className = "delivery-app-embed__message";
      return true;
    }

    // Save to cart attributes
    async function maybeSave() {
      var dateStr = dateInput.value;
      var timeStr = timeInput.value;
      if (!dateStr || !timeStr) return;
      if (!runValidation()) return;

      try {
        var attrs = {
          "Delivery Date": dateStr,
          "Delivery Time": timeStr,
          "Fulfillment Method":
            currentMethod === "pickup"
              ? "Pickup"
              : currentMethod === "local_delivery"
              ? "Local delivery"
              : "Shipping",
        };
        if (currentMethod === "pickup") {
          var loc = pickupLocations && pickupLocations[selectedPickupIndex]
            ? pickupLocations[selectedPickupIndex]
            : { name: pickupSettings.locationName || "", address: pickupSettings.address || "" };
          attrs["Pickup Location"] = loc.name || "";
          attrs["Pickup Address"] = loc.address || "";
        }
        var resp = await fetch("/cart/update.js", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            attributes: attrs,
          }),
        });

        if (resp.ok) {
          message.textContent = currentMethod === "pickup" ? "Pickup saved!" : "Delivery saved!";
          message.className = "delivery-app-embed__message success";
          // Update checkout blocker state
          updateCheckoutBlocker();
          // Broadcast to other pickers (PDP, cart page)
          window.dispatchEvent(new CustomEvent("delivery-picker:sync", {
            detail: { date: dateStr, time: timeStr, method: currentMethod }
          }));
          setTimeout(function () {
            message.className = "delivery-app-embed__message";
          }, 2500);
        } else {
          message.textContent = "Error saving delivery details.";
          message.className = "delivery-app-embed__message error";
        }
      } catch (err) {
        message.textContent = "Error: " + (err && err.message ? err.message : "Unknown");
        message.className = "delivery-app-embed__message error";
      }
    }

    function clearDeliveryAttributes() {
      fetch("/cart/update.js", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          attributes: {
            "Delivery Date": "",
            "Delivery Time": "",
            "Fulfillment Method": "",
            "Pickup Location": "",
          },
        }),
      }).catch(function () {});
      window.dispatchEvent(new CustomEvent("delivery-picker:sync", {
        detail: { date: "", time: "", method: currentMethod }
      }));
    }

    dateInput.addEventListener("change", function () {
      if (!dateInput.value) {
        if (pickupSlotSelect) pickupSlotSelect.value = "";
        timeInput.value = "";
        clearDeliveryAttributes();
      }
      if (currentMethod === "pickup") renderPickupSlots();
      runValidation();
      maybeSave();
    });
    timeInput.addEventListener("change", function () {
      if (!timeInput.value) {
        clearDeliveryAttributes();
      }
      runValidation();
      maybeSave();
    });
    if (pickupSlotSelect) {
      pickupSlotSelect.addEventListener("change", function () {
        timeInput.value = pickupSlotSelect.value || "";
        runValidation();
        maybeSave();
      });
    }
    if (methodToggle) {
      methodToggle.addEventListener("change", function (e) {
        var target = e.target;
        if (target && target.name === "delivery-method") {
          if (target.value === "pickup") currentMethod = "pickup";
          else if (target.value === "local_delivery") currentMethod = "local_delivery";
          else currentMethod = "shipping";
          updateMethodUI();
          runValidation();
          syncFeeLineItem();
        }
      });
      updateMethodUI();
      syncRestrictionLabels();
    }

    restrictionBtn.addEventListener("click", function () {
      var result = validateRestrictionInput();
      localCheckPassed = result.ok;
      restrictionMsg.textContent = result.message;
      restrictionMsg.className =
        "delivery-app-embed__restriction-message" + (result.ok ? " success" : " error");
      if (result.ok) {
        dateInput.disabled = false;
        timeInput.disabled = false;
        groupDate.style.display = "block";
        groupTime.style.display = "block";
        updateCheckoutBlocker();
      }
    });

    restrictionInput.addEventListener("input", function () {
      localCheckPassed = false;
      restrictionMsg.textContent = "";
      restrictionMsg.className = "delivery-app-embed__restriction-message";
      dateInput.value = "";
      timeInput.value = "";
      if (pickupSlotSelect) pickupSlotSelect.value = "";
      dateInput.disabled = true;
      timeInput.disabled = true;
      groupDate.style.display = "none";
      groupTime.style.display = "none";
      updateCheckoutBlocker();
      fetch("/cart/update.js", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ attributes: { "Delivery Date": "", "Delivery Time": "" } }),
      }).catch(function () {});
    });

    // Pre-fill from existing cart attributes
    fetch("/cart.js", { headers: { Accept: "application/json" } })
      .then(function(r) { return r.json(); })
      .then(function(cart) {
        var attrs = cart.attributes || {};
        if (attrs["Fulfillment Method"] === "Pickup" && pickupEnabled) {
          currentMethod = "pickup";
          updateMethodUI();
        } else if (attrs["Fulfillment Method"] === "Local delivery" && localDeliveryEnabled) {
          currentMethod = "local_delivery";
          updateMethodUI();
        } else if (attrs["Fulfillment Method"] === "Shipping") {
          currentMethod = "shipping";
          updateMethodUI();
        }
        if (attrs["Delivery Date"] && !dateInput.value) {
          dateInput.value = attrs["Delivery Date"];
        }
        if (attrs["Delivery Time"] && !timeInput.value) {
          timeInput.value = attrs["Delivery Time"];
        }
        if (pickupSlotSelect && timeInput.value) {
          pickupSlotSelect.value = timeInput.value;
        }
        if (attrs["Delivery Date"] || attrs["Delivery Time"]) {
          updateCheckoutBlocker();
          if (DEBUG) console.debug("[DeliveryPicker] Pre-filled from cart:", attrs["Delivery Date"], attrs["Delivery Time"]);
        }
        syncFeeLineItem();
      })
      .catch(function() {});

    // Listen for sync from other pickers (PDP, cart page)
    window.addEventListener("delivery-picker:sync", function(e) {
      var d = e.detail || {};
      if (d.method) {
        if (d.method === "pickup" && pickupEnabled) currentMethod = "pickup";
        else if (d.method === "local_delivery" && localDeliveryEnabled) currentMethod = "local_delivery";
        else if (d.method === "shipping") currentMethod = "shipping";
        updateMethodUI();
      }
      if (d.date && dateInput.value !== d.date) dateInput.value = d.date;
      if (d.time && timeInput.value !== d.time) timeInput.value = d.time;
      if (pickupSlotSelect && timeInput.value) pickupSlotSelect.value = timeInput.value;
      updateCheckoutBlocker();
      syncFeeLineItem();
    });

    return wrapper;
  }

  /* ── Checkout Blocking ──────────────────────────────────── */

  function getDateInputValue() {
    // Check any delivery date input on the page
    var inputs = document.querySelectorAll(
      '#delivery-date-input, #delivery-date-input-cart, #delivery-date-input-pdp, #delivery-date-input-product'
    );
    for (var i = 0; i < inputs.length; i++) {
      if (inputs[i].value) return inputs[i].value;
    }
    return "";
  }

  function getTimeInputValue() {
    var inputs = document.querySelectorAll(
      '#delivery-time-input, #delivery-time-input-cart, #delivery-time-input-pdp, #delivery-time-input-product'
    );
    for (var i = 0; i < inputs.length; i++) {
      if (inputs[i].value) return inputs[i].value;
    }
    return "";
  }

  function parseMoney(val) {
    var num = parseFloat(String(val || "0").replace(/[^0-9.]/g, ""));
    if (isNaN(num)) return 0;
    return num;
  }

  function getFeeConfig() {
    var fulfillment = getFulfillmentSettings() || {};
    var shipping = fulfillment.standardShipping || {};
    var delivery = fulfillment.delivery || {};

    if (window.__deliveryPickerCurrentMethod === "local_delivery") {
      return {
        label: "Local delivery fee",
        amount: parseMoney(delivery.fee),
        threshold: parseMoney(delivery.minOrderAmount),
        variantId: delivery.feeVariantId || "",
      };
    }

    return {
      label: "Shipping fee",
      amount: parseMoney(shipping.feeAmount),
      threshold: parseMoney(shipping.freeShippingThreshold),
      variantId: shipping.feeVariantId || "",
    };
  }

  function updateFeeDisplay(config, subtotal) {
    var feeEl = document.querySelector(".delivery-app-embed__fee");
    if (!feeEl) return;
    if (!config || !config.amount || !config.variantId) {
      feeEl.style.display = "none";
      feeEl.textContent = "";
      return;
    }
    if (subtotal >= config.threshold) {
      feeEl.style.display = "none";
      feeEl.textContent = "";
      return;
    }
    feeEl.style.display = "block";
    feeEl.textContent = config.label + ": $" + config.amount.toFixed(2);
  }

  async function syncFeeLineItem() {
    if (feeSyncInProgress) return;
    var config = getFeeConfig();
    if (!config.variantId || !config.amount) {
      updateFeeDisplay(config, 0);
      return;
    }
    feeSyncInProgress = true;
    try {
      var cartResp = await fetch("/cart.js", { headers: { Accept: "application/json" } });
      var cart = await cartResp.json();
      var items = cart.items || [];
      var feeItem = null;
      var subtotalCents = cart.items_subtotal_price || 0;
      for (var i = 0; i < items.length; i++) {
        if (String(items[i].variant_id) === String(config.variantId)) {
          feeItem = items[i];
          subtotalCents -= items[i].line_price || 0;
        }
      }
      var subtotal = subtotalCents / 100;
      updateFeeDisplay(config, subtotal);

      var shouldCharge = subtotal < config.threshold && config.amount > 0;
      if (shouldCharge && !feeItem) {
        await fetch("/cart/add.js", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            id: config.variantId,
            quantity: 1,
            properties: { _delivery_fee: "true", "Fee Type": config.label },
          }),
        });
      } else if (!shouldCharge && feeItem) {
        await fetch("/cart/change.js", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ id: feeItem.key, quantity: 0 }),
        });
      }
    } catch (_) {
      // ignore
    } finally {
      feeSyncInProgress = false;
    }
  }

  function findCheckoutButtons() {
    var buttons = [];
    for (var i = 0; i < CHECKOUT_BUTTON_SELECTORS.length; i++) {
      var found = document.querySelectorAll(CHECKOUT_BUTTON_SELECTORS[i]);
      for (var j = 0; j < found.length; j++) {
        if (buttons.indexOf(found[j]) === -1) buttons.push(found[j]);
      }
    }
    return buttons;
  }

  function createBlockerBanner(validationMessage) {
    var existing = document.getElementById("delivery-checkout-blocker-banner");
    if (existing) return existing;

    var banner = document.createElement("div");
    banner.id = "delivery-checkout-blocker-banner";
    banner.style.cssText =
      "background:#fff1f2;color:#7f1d1d;border:1px solid #fecdd3;border-radius:0.75rem;" +
      "padding:0.75rem 1rem;margin:0.75rem 0;font-size:0.875rem;font-weight:600;" +
      "display:flex;align-items:center;gap:0.5rem;box-shadow:0 2px 8px rgba(0,0,0,0.06);";
    banner.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b91c1c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>' +
      '<line x1="12" y1="9" x2="12" y2="13"/>' +
      '<line x1="12" y1="17" x2="12.01" y2="17"/>' +
      '</svg>' +
      '<span>' + (validationMessage || "Please select a delivery date before proceeding") + '</span>';
    return banner;
  }

  function isProductPage() {
    return window.location.pathname.indexOf("/products/") !== -1;
  }

  function updateCheckoutBlocker() {
    // Never block on product pages — PDP has its own requireOnProduct logic
    if (isProductPage()) return;

    var widgetSettings = getWidgetDisplaySettings();
    if (!widgetSettings) return;

    var dateReq = widgetSettings.dateRequirement || {};
    if (!dateReq.blockCheckout && !dateReq.requireOnCart) return;

    var hasDate = !!getDateInputValue();
    var hasTime = !!getTimeInputValue();
    var shouldBlock = !(hasDate && hasTime);
    var buttons = findCheckoutButtons();
    var banner = document.getElementById("delivery-checkout-blocker-banner");

    if (!shouldBlock) {
      // Unblock: enable checkout buttons, remove banner
      buttons.forEach(function (btn) {
        btn.disabled = false;
        btn.style.opacity = "";
        btn.style.pointerEvents = "";
        btn.title = "";
        btn.removeAttribute("aria-disabled");
      });
      if (banner) banner.remove();
      checkoutBlockerActive = false;
    } else {
      // Block: disable checkout buttons, show banner
      if (dateReq.blockCheckout || dateReq.requireOnCart) {
        buttons.forEach(function (btn) {
          btn.disabled = true;
          btn.style.opacity = "0.5";
          btn.style.pointerEvents = "none";
          btn.title = dateReq.validationMessage || "Please select a delivery date";
          btn.setAttribute("aria-disabled", "true");
          if (!btn.dataset.deliveryPickerGuarded) {
            btn.dataset.deliveryPickerGuarded = "true";
            btn.addEventListener(
              "click",
              function (e) {
                var stillBlocked = !(!!getDateInputValue() && !!getTimeInputValue());
                if (stillBlocked) {
                  e.preventDefault();
                  e.stopImmediatePropagation();
                  return false;
                }
              },
              true
            );
          }
        });
      }

      if (dateReq.requireOnCart && !checkoutBlockerActive) {
        // Insert banner near checkout buttons
        var bannerEl = createBlockerBanner(dateReq.validationMessage);
        if (buttons.length > 0) {
          var firstBtn = buttons[0];
          var parent = firstBtn.parentNode;
          if (parent && !document.getElementById("delivery-checkout-blocker-banner")) {
            parent.insertBefore(bannerEl, firstBtn);
          }
        }
      }
      checkoutBlockerActive = true;
    }
    syncFeeLineItem();
  }

  /* ── Injection Logic ────────────────────────────────────── */

  function injectIntoCartDrawer(cartDrawer, widgetSettings) {
    if (!cartDrawer) return;

    var positions = (widgetSettings && widgetSettings.positions) || {};
    var drawerConfig = positions.cartDrawer || { enabled: true, customSelector: "" };

    // Check if cart drawer is disabled
    if (drawerConfig.enabled === false) {
      if (DEBUG) console.debug("[DeliveryPicker] Cart drawer widget disabled");
      var existing = findExistingUI(ROOT_ID);
      if (existing) existing.remove();
      return;
    }

    var existing = findExistingUI(ROOT_ID);
    var ui = existing || uiSingleton || createUI(getBlockSettings(), ROOT_ID);
    uiSingleton = ui;

    // Remove duplicates
    var dupes = document.querySelectorAll("[" + INJECTED_ATTR + '="true"]#' + ROOT_ID);
    if (dupes.length > 1) {
      dupes.forEach(function (el) { if (el !== ui) el.remove(); });
    }

    // Custom selector takes priority
    if (drawerConfig.customSelector) {
      var customAnchor = cartDrawer.querySelector(drawerConfig.customSelector) ||
                         document.querySelector(drawerConfig.customSelector);
      if (customAnchor) {
        insertAfter(customAnchor, ui);
        if (DEBUG) console.debug("[DeliveryPicker] Injected after custom selector:", drawerConfig.customSelector);
        return;
      }
      if (DEBUG) console.warn("[DeliveryPicker] Custom selector not found:", drawerConfig.customSelector);
    }

    // Default: after items or before subtotal/footer
    var items = findInsertAfterItems(cartDrawer);
    if (items) {
      var next = items.nextElementSibling;
      if (next === ui) return;
      insertAfter(items, ui);
      if (DEBUG) console.debug("[DeliveryPicker] Injected after items");
      return;
    }

    var subtotalPoint = findInsertBeforeSubtotal(cartDrawer);
    if (subtotalPoint) {
      insertBefore(subtotalPoint, ui);
      if (DEBUG) console.debug("[DeliveryPicker] Injected before subtotal");
      return;
    }

    var footerPoint = findInsertBeforeFooter(cartDrawer);
    if (footerPoint) {
      insertBefore(footerPoint, ui);
      if (DEBUG) console.debug("[DeliveryPicker] Injected before footer");
      return;
    }

    if (DEBUG) console.debug("[DeliveryPicker] No safe anchor found; not injecting");
  }

  function injectIntoCartPage(widgetSettings) {
    if (!isCartPage()) return;

    var positions = (widgetSettings && widgetSettings.positions) || {};
    var cartConfig = positions.cartPage || { enabled: false, customSelector: "" };

    if (cartConfig.enabled === false) {
      if (DEBUG) console.debug("[DeliveryPicker] Cart page widget disabled");
      return;
    }

    // Already injected?
    if (findExistingUI(CART_PAGE_ROOT_ID)) return;

    var ui = cartPageUiSingleton || createUI(getBlockSettings(), CART_PAGE_ROOT_ID);
    cartPageUiSingleton = ui;

    // Custom selector
    if (cartConfig.customSelector) {
      var customAnchor = document.querySelector(cartConfig.customSelector);
      if (customAnchor) {
        insertAfter(customAnchor, ui);
        if (DEBUG) console.debug("[DeliveryPicker] Cart page: injected after custom selector:", cartConfig.customSelector);
        return;
      }
      if (DEBUG) console.warn("[DeliveryPicker] Cart page: custom selector not found:", cartConfig.customSelector);
    }

    // Default: find cart form
    for (var i = 0; i < CART_PAGE_SELECTORS.length; i++) {
      var el = document.querySelector(CART_PAGE_SELECTORS[i]);
      if (el) {
        var subtotal = findCartPageSubtotal(el);
        if (subtotal) {
          insertBefore(subtotal, ui);
          if (DEBUG) console.debug("[DeliveryPicker] Cart page: injected before subtotal");
          return;
        }
        // Insert before the checkout/submit buttons
        var submitBtn = el.querySelector('button[type="submit"], button[name="checkout"], input[name="checkout"]');
        if (submitBtn) {
          insertBefore(submitBtn, ui);
        } else {
          el.appendChild(ui);
        }
        if (DEBUG) console.debug("[DeliveryPicker] Cart page: injected into cart form");
        return;
      }
    }

    if (DEBUG) console.debug("[DeliveryPicker] Cart page: no cart form found");
  }

  function injectIntoProductPage(widgetSettings) {
    if (!isProductPage()) return;

    var positions = (widgetSettings && widgetSettings.positions) || {};
    var productConfig = positions.productPage || { enabled: true, customSelector: "" };

    // Check if product page widget is disabled
    if (productConfig.enabled === false) {
      if (DEBUG) console.debug("[DeliveryPicker] Product page widget disabled");
      var existing = findExistingUI(PRODUCT_PAGE_ROOT_ID);
      if (existing) existing.remove();
      return;
    }

    // Already injected?
    if (findExistingUI(PRODUCT_PAGE_ROOT_ID)) return;

    var ui = productPageUiSingleton || createUI(getBlockSettings(), PRODUCT_PAGE_ROOT_ID);
    productPageUiSingleton = ui;

    // Custom selector takes priority
    if (productConfig.customSelector) {
      var customAnchor = document.querySelector(productConfig.customSelector);
      if (customAnchor) {
        insertAfter(customAnchor, ui);
        if (DEBUG) console.debug("[DeliveryPicker] Product page: injected after custom selector:", productConfig.customSelector);
        return;
      }
      if (DEBUG) console.warn("[DeliveryPicker] Product page: custom selector not found:", productConfig.customSelector);
    }

    // Default: try common product page selectors
    var PRODUCT_PAGE_SELECTORS = [
      '.product-form__buttons',
      '#AddToCart',
      '.product__form',
      '.product-form',
      'form[action*="/cart/add"]',
      '[data-product-form]',
      '.product-single__form',
      '.product-form-container',
    ];

    for (var i = 0; i < PRODUCT_PAGE_SELECTORS.length; i++) {
      var el = document.querySelector(PRODUCT_PAGE_SELECTORS[i]);
      if (el) {
        insertAfter(el, ui);
        if (DEBUG) console.debug("[DeliveryPicker] Product page: injected after:", PRODUCT_PAGE_SELECTORS[i]);
        return;
      }
    }

    if (DEBUG) console.debug("[DeliveryPicker] Product page: no anchor found; not injecting");
  }

  /* ── Main ───────────────────────────────────────────────── */

  function ensureInjected() {
    var widgetSettings = getWidgetDisplaySettings();

    // If we're on PDP, only remove the embed if it's outside the cart drawer
    if (isProductPage()) {
      var existingRoot = findExistingUI(ROOT_ID);
      if (existingRoot) {
        var inDrawer = existingRoot.closest && (existingRoot.closest("cart-drawer") || existingRoot.closest("#CartDrawer"));
        if (!inDrawer) existingRoot.remove();
      }
    }

    // Check tag exclusions
    if (shouldHideForTags()) {
      // Remove any existing UI
      var existing = findExistingUI(ROOT_ID);
      if (existing) existing.remove();
      var existingCart = findExistingUI(CART_PAGE_ROOT_ID);
      if (existingCart) existingCart.remove();
      var existingProduct = findExistingUI(PRODUCT_PAGE_ROOT_ID);
      if (existingProduct) existingProduct.remove();
      return;
    }

    // Product page injection (only if not using the Liquid block)
    // Check if the Liquid block widget already exists
    var liquidBlockWidget = document.querySelector('.delivery-pdp-picker');
    if (!liquidBlockWidget) {
      injectIntoProductPage(widgetSettings);
    } else {
      // Remove injected widget if Liquid block exists
      var existingProduct = findExistingUI(PRODUCT_PAGE_ROOT_ID);
      if (existingProduct) existingProduct.remove();
    }

    // Cart drawer injection
    var drawer = findCartDrawer();
    if (drawer) {
      injectIntoCartDrawer(drawer, widgetSettings);
    }

    // Cart page injection
    injectIntoCartPage(widgetSettings);

    // Update checkout blocker
    updateCheckoutBlocker();
    // Sync fee line item after injection
    syncFeeLineItem();
  }

  function observeCartDrawer() {
    var observer = new MutationObserver(function () {
      ensureInjected();
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-hidden", "open", "class", "style"],
    });
  }

  function injectCustomCSS() {
    var widgetSettings = getWidgetDisplaySettings();
    if (widgetSettings && widgetSettings.customCSS) {
      var cssId = "delivery-picker-custom-css";
      var existingStyle = document.getElementById(cssId);
      if (existingStyle) existingStyle.remove();
      
      var style = document.createElement("style");
      style.id = cssId;
      style.textContent = widgetSettings.customCSS;
      document.head.appendChild(style);
      if (DEBUG) console.debug("[DeliveryPicker] Custom CSS injected");
    }
  }

  function init() {
    if (DEBUG) console.debug("[DeliveryPicker] app-embed.js loaded");

    // Inject custom CSS
    injectCustomCSS();

    // Check if on product page and product page widget is disabled
    var widgetSettings = getWidgetDisplaySettings();
    if (widgetSettings && widgetSettings.positions) {
      if (DEBUG) {
        console.debug("[DeliveryPicker] Widget positions:", JSON.stringify(widgetSettings.positions));
        console.debug("[DeliveryPicker] Date requirement:", JSON.stringify(widgetSettings.dateRequirement));
      }
    }

    ensureInjected();
    observeCartDrawer();
    document.addEventListener("shopify:section:load", function() {
      ensureInjected();
      injectCustomCSS();
    });
    
    // Also observe for product page changes (theme editor, dynamic content)
    if (isProductPage()) {
      var productObserver = new MutationObserver(function () {
        ensureInjected();
        injectCustomCSS();
      });
      productObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
