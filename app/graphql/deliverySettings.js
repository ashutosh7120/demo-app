export const DELIVERY_SETTINGS_METAFIELD_NAMESPACE = "delivery_app";
export const DELIVERY_SETTINGS_METAFIELD_KEY = "settings";

export const DELIVERY_SETTINGS_QUERY = `#graphql
  query DeliverySettings {
    shop {
      id
      metafield(namespace: "${DELIVERY_SETTINGS_METAFIELD_NAMESPACE}", key: "${DELIVERY_SETTINGS_METAFIELD_KEY}") {
        id
        namespace
        key
        type
        value
      }
    }
  }
`;

export const DELIVERY_SETTINGS_MUTATION = `#graphql
  mutation SaveDeliverySettings($value: String!, $ownerId: ID!) {
    metafieldsSet(
      metafields: [
        {
          namespace: "${DELIVERY_SETTINGS_METAFIELD_NAMESPACE}"
          key: "${DELIVERY_SETTINGS_METAFIELD_KEY}"
          type: "json"
          value: $value
          ownerId: $ownerId
        }
      ]
    ) {
      metafields {
        id
        key
        namespace
        type
        value
      }
      userErrors {
        field
        message
      }
    }
  }
`;

// Default settings structure
export const DEFAULT_SETTINGS = {
  workingDays: {
    monday: true,
    tuesday: true,
    wednesday: true,
    thursday: true,
    friday: true,
    saturday: false,
    sunday: false,
  },
  blackoutDates: [],
  cutoffHour: 14, // 2 PM
  leadTime: 1, // 1 day minimum
  labelText: 'Select your delivery date and time',
  accentColor: '#008060', // Shopify green
};

/* ── Fulfillment Schedule ─────────────────────────────────── */

export const FULFILLMENT_METAFIELD_KEY = "fulfillment";

export const FULFILLMENT_QUERY = `#graphql
  query FulfillmentSettings {
    shop {
      id
      metafield(namespace: "${DELIVERY_SETTINGS_METAFIELD_NAMESPACE}", key: "${FULFILLMENT_METAFIELD_KEY}") {
        id
        namespace
        key
        type
        value
      }
    }
  }
`;

export const FULFILLMENT_MUTATION = `#graphql
  mutation SaveFulfillmentSettings($value: String!, $ownerId: ID!) {
    metafieldsSet(
      metafields: [
        {
          namespace: "${DELIVERY_SETTINGS_METAFIELD_NAMESPACE}"
          key: "${FULFILLMENT_METAFIELD_KEY}"
          type: "json"
          value: $value
          ownerId: $ownerId
        }
      ]
    ) {
      metafields {
        id
        key
        namespace
        type
        value
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/* ── Widget Display ────────────────────────────────────────── */

export const WIDGET_DISPLAY_METAFIELD_KEY = "widget_display";

export const WIDGET_DISPLAY_QUERY = `#graphql
  query WidgetDisplaySettings {
    shop {
      id
      metafield(namespace: "${DELIVERY_SETTINGS_METAFIELD_NAMESPACE}", key: "${WIDGET_DISPLAY_METAFIELD_KEY}") {
        id
        namespace
        key
        type
        value
      }
    }
  }
`;

export const WIDGET_DISPLAY_MUTATION = `#graphql
  mutation SaveWidgetDisplaySettings($value: String!, $ownerId: ID!) {
    metafieldsSet(
      metafields: [
        {
          namespace: "${DELIVERY_SETTINGS_METAFIELD_NAMESPACE}"
          key: "${WIDGET_DISPLAY_METAFIELD_KEY}"
          type: "json"
          value: $value
          ownerId: $ownerId
        }
      ]
    ) {
      metafields {
        id
        key
        namespace
        type
        value
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const DEFAULT_WIDGET_DISPLAY = {
  positions: {
    productPage: { enabled: true, customSelector: "" },
    cartDrawer: { enabled: true, customSelector: "" },
    cartPage: { enabled: false, customSelector: "" },
  },
  dateRequirement: {
    requireOnProduct: false,
    requireOnCart: false,
    blockCheckout: false,
    validationMessage: "Please select a delivery date before proceeding",
  },
  // Basic appearance controls for the widget display page
  appearance: {
    methodDisplay: {
      hidePickupLocationList: false,
      showMethodHeader: true,
      showHeadingTitle: true,
      headerDisplayType: "icon_and_text", // icon_and_text | text_only
      selectionLayout: "horizontal_radio", // horizontal_radio | vertical_list
      headerBorderRadius: "small", // none | small | medium | large
      hideCheckIcon: false,
      methodOptions: {
        pickup: {
          label: "Store pickup",
          description: "Choose a nearby location for pickup.",
          icon: "pickup",
          iconSvg: "",
          iconUrl: "",
        },
        local_delivery: {
          label: "Local delivery",
          description: "Schedule a local delivery time.",
          icon: "truck",
          iconSvg: "",
          iconUrl: "",
        },
        shipping: {
          label: "Shipping",
          description: "Schedule a shipping date and time.",
          icon: "box",
          iconSvg: "",
          iconUrl: "",
        },
      },
      style: {
        title: {
          color: "#111827",
          fontSize: "15px",
          fontWeight: "700",
        },
        card: {
          background: "#f8fafc",
          borderColor: "#d1d5db",
          textColor: "#111827",
          fontSize: "14px",
          fontWeight: "600",
          borderRadius: "12px",
        },
        selectedCard: {
          background: "#ffffff",
          borderColor: "#111827",
          textColor: "#111827",
        },
        icon: {
          color: "#111827",
        },
        widget: {
          background: "#ffffff",
          borderColor: "#e5e5e5",
        },
      },
    },
    calendarFormat: {
      alwaysShowCalendar: false,
      weekStartsOn: "sunday",
      selectedDayBorder: "none", // none | subtle | strong
      showOutsideDays: false,
      monthYearLayout: "label", // label | dropdown
    },
    dateTimeFormat: {
      dateFormatPreset: "default_long", // default_long | short | iso
      timeFormatPreset: "default_24h", // default_24h | ampm
    },
  },
  customCSS: "", // Custom CSS for the widget
};

export const DEFAULT_FULFILLMENT = {
  standardShipping: {
    enabled: true,
    estimatedDaysMin: 3,
    estimatedDaysMax: 7,
    freeShippingThreshold: 0,
    rateLabel: "Standard Shipping",
    feeAmount: "0.00",
    feeVariantId: "",
  },
  pickup: {
    enabled: false,
    locationName: "",
    address: "",
    leadTimeHours: 2,
    instructions: "",
    locations: [],
    hours: {
      mon: { open: "09:00", close: "17:00", enabled: true },
      tue: { open: "09:00", close: "17:00", enabled: true },
      wed: { open: "09:00", close: "17:00", enabled: true },
      thu: { open: "09:00", close: "17:00", enabled: true },
      fri: { open: "09:00", close: "17:00", enabled: true },
      sat: { open: "10:00", close: "14:00", enabled: false },
      sun: { open: "10:00", close: "14:00", enabled: false },
    },
  },
  delivery: {
    enabled: false,
    zoneName: "",
    radius: "",
    fee: "0.00",
    minOrderAmount: "0.00",
    feeVariantId: "",
    leadTimeDays: 1,
    workingDays: {
      monday: true,
      tuesday: true,
      wednesday: true,
      thursday: true,
      friday: true,
      saturday: false,
      sunday: false,
    },
    restrictions: {
      mode: "none",
      zipPostal: "",
      maxRadius: "",
      stateCity: "",
      country: "",
    },
  },
  advanced: {
    excludedTags: [],
  },
};
