import { json } from "@remix-run/node";
import { useLoaderData, useFetcher } from "react-router";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  Page,
  Layout,
  Card,
  BlockStack,
  InlineStack,
  InlineGrid,
  TextField,
  Button,
  Text,
  Banner,
  Badge,
  Divider,
  Icon,
  Box,
  Checkbox,
  Select,
  Tabs,
} from "@shopify/polaris";
import {
  ViewIcon,
  CodeIcon,
  CartIcon,
  ProductIcon,
  LockIcon,
  LayoutSidebarLeftIcon,
  ExternalIcon,
  StatusActiveIcon,
  AlertCircleIcon,
} from "@shopify/polaris-icons";
import { authenticate } from "../shopify.server";
import {
  WIDGET_DISPLAY_QUERY,
  WIDGET_DISPLAY_MUTATION,
  DEFAULT_WIDGET_DISPLAY,
} from "../graphql/deliverySettings";

export const loader = async ({ request }) => {
  try {
    const { admin } = await authenticate.admin(request);

    const res = await admin.graphql(WIDGET_DISPLAY_QUERY);
    const jsonRes = await res.json();
    const metafieldValue = jsonRes.data?.shop?.metafield?.value;

    let settings = { ...DEFAULT_WIDGET_DISPLAY };
    if (metafieldValue) {
      try {
        const parsed = JSON.parse(metafieldValue);
        settings = {
          positions: {
            productPage: { ...DEFAULT_WIDGET_DISPLAY.positions.productPage, ...parsed.positions?.productPage },
            cartDrawer: { ...DEFAULT_WIDGET_DISPLAY.positions.cartDrawer, ...parsed.positions?.cartDrawer },
            cartPage: { ...DEFAULT_WIDGET_DISPLAY.positions.cartPage, ...parsed.positions?.cartPage },
          },
          dateRequirement: { ...DEFAULT_WIDGET_DISPLAY.dateRequirement, ...parsed.dateRequirement },
          appearance: {
            ...DEFAULT_WIDGET_DISPLAY.appearance,
            ...(parsed.appearance || {}),
            methodDisplay: {
              ...DEFAULT_WIDGET_DISPLAY.appearance.methodDisplay,
              ...(parsed.appearance?.methodDisplay || {}),
            },
            calendarFormat: {
              ...DEFAULT_WIDGET_DISPLAY.appearance.calendarFormat,
              ...(parsed.appearance?.calendarFormat || {}),
            },
            dateTimeFormat: {
              ...DEFAULT_WIDGET_DISPLAY.appearance.dateTimeFormat,
              ...(parsed.appearance?.dateTimeFormat || {}),
            },
          },
          customCSS: parsed.customCSS || DEFAULT_WIDGET_DISPLAY.customCSS || "",
        };
      } catch {
        // keep defaults
      }
    }

    return json({ settings });
  } catch (error) {
    console.error("Widget display loader error:", error);
    return json({ settings: { ...DEFAULT_WIDGET_DISPLAY } });
  }
};

export const action = async ({ request }) => {
  if (request.method !== "POST") return null;

  try {
    const { admin } = await authenticate.admin(request);
    const formData = await request.formData();
    const settings = JSON.parse(formData.get("settingsJson") || "{}");

    const shopRes = await admin.graphql(`#graphql
      query GetShop { shop { id } }
    `);
    const shopData = await shopRes.json();
    const shopId = shopData.data?.shop?.id;

    if (!shopId) {
      return json({ error: "Failed to get shop information" }, { status: 500 });
    }

    const res = await admin.graphql(WIDGET_DISPLAY_MUTATION, {
      variables: { ownerId: shopId, value: JSON.stringify(settings) },
    });

    const jsonRes = await res.json();
    if (jsonRes.errors) {
      return json({ error: "Failed to save settings" }, { status: 400 });
    }
    if (jsonRes.data?.metafieldsSet?.userErrors?.length > 0) {
      return json({ error: jsonRes.data.metafieldsSet.userErrors[0].message }, { status: 400 });
    }

    return json({ success: true, settings });
  } catch (error) {
    console.error("Widget display action error:", error);
    return json({ error: "An error occurred while saving settings" }, { status: 500 });
  }
};

/* ── Position Card ───────────────────────────────────────── */
function PositionCard({ title, description, icon, enabled, onToggle, customSelector, onSelectorChange, selectorPlaceholder }) {
  return (
    <Card>
      <BlockStack gap="400">
        <InlineStack align="space-between" blockAlign="center" wrap={false}>
          <InlineStack gap="300" blockAlign="center">
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                background: enabled ? "#f0fdf4" : "#f3f4f6",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon source={icon} tone={enabled ? "success" : "subdued"} />
            </div>
            <BlockStack gap="050">
              <Text variant="headingSm" as="h3">{title}</Text>
              <Text variant="bodySm" tone="subdued">{description}</Text>
            </BlockStack>
          </InlineStack>
          <Badge tone={enabled ? "success" : "enabled"}>
            {enabled ? "Enabled" : "Disabled"}
          </Badge>
        </InlineStack>

        <Divider />

        <Checkbox
          label={`Show delivery picker on ${title.toLowerCase()}`}
          checked={enabled}
          onChange={onToggle}
        />

        {enabled && (
          <TextField
            label="Custom CSS Selector (optional)"
            value={customSelector}
            onChange={onSelectorChange}
            placeholder={selectorPlaceholder}
            helpText="Leave empty for default position. Use a CSS selector to insert the widget after a specific element."
            autoComplete="off"
            prefix={<Icon source={CodeIcon} />}
          />
        )}
      </BlockStack>
    </Card>
  );
}

/* ── Live Widget Preview ─────────────────────────────────── */
function WidgetPreview({ formData, onEditProduct, onEditCart, onEditDateRequirement }) {
  const [previewMethod, setPreviewMethod] = useState("shipping");
  const showProductWidget = formData.positions.productPage.enabled;
  const showCartDrawerWidget = formData.positions.cartDrawer.enabled;
  const showCartPageWidget = formData.positions.cartPage.enabled;

  const anyEnabled = showProductWidget || showCartDrawerWidget || showCartPageWidget;

  const appearance = formData.appearance || {};
  const methodDisplay = appearance.methodDisplay || {};
  const calendarFormat = appearance.calendarFormat || {};
  const dateTimeFormat = appearance.dateTimeFormat || {};

  const showHeadingTitle = methodDisplay.showHeadingTitle !== false;
  const showMethodHeader = methodDisplay.showMethodHeader !== false;
  const headerDisplayType = methodDisplay.headerDisplayType || "icon_and_text";
  const selectionLayout = methodDisplay.selectionLayout || "horizontal_radio";
  const methodOptions = methodDisplay.methodOptions || {};
  const methodStyle = methodDisplay.style || {};
  const titleStyle = methodStyle.title || {};
  const cardStyle = methodStyle.card || {};
  const selectedCardStyle = methodStyle.selectedCard || {};
  const iconStyle = methodStyle.icon || {};
  const widgetStyle = methodStyle.widget || {};

  const previewIcons = {
    pickup: "🛍️",
    truck: "🚚",
    box: "📦",
    pin: "📍",
    clock: "🕒",
  };

  const resolveMethodOption = (key, fallback) => ({
    label: methodOptions[key]?.label || fallback.label,
    description: methodOptions[key]?.description || fallback.description,
    icon: methodOptions[key]?.icon || fallback.icon,
    iconUrl: methodOptions[key]?.iconUrl || "",
    iconSvg: methodOptions[key]?.iconSvg || "",
  });

  const pickupOption = resolveMethodOption("pickup", {
    label: "Store pickup",
    description: "Choose a nearby location for pickup.",
    icon: "pickup",
  });
  const localOption = resolveMethodOption("local_delivery", {
    label: "Local delivery",
    description: "Schedule a local delivery time.",
    icon: "truck",
  });
  const shippingOption = resolveMethodOption("shipping", {
    label: "Shipping",
    description: "Schedule a shipping date and time.",
    icon: "box",
  });
  const selectedLabel =
    previewMethod === "pickup"
      ? pickupOption.label || "Store pickup"
      : previewMethod === "local_delivery"
      ? localOption.label || "Local delivery"
      : shippingOption.label || "Shipping";

  const renderPreviewIcon = (option) => {
    if (option.iconSvg) {
      return (
        <span
          style={{ display: "inline-flex", alignItems: "center", color: iconStyle.color || "#111827" }}
          dangerouslySetInnerHTML={{ __html: option.iconSvg }}
        />
      );
    }
    if (option.iconUrl) {
      return (
        <img
          src={option.iconUrl}
          alt=""
          style={{ width: 20, height: 20, objectFit: "contain" }}
        />
      );
    }
    return (
      <span style={{ color: iconStyle.color || "#111827" }}>
        {previewIcons[option.icon] || "🔹"}
      </span>
    );
  };

  return (
    <Card>
      <BlockStack gap="0">
        {/* Header bar similar to DingDoong preview */}
        <Box
          paddingInline="300"
          paddingBlock="200"
          background="#ff4f9a"
          borderRadius="300"
          borderEndStartRadius="0"
          borderEndEndRadius="0"
        >
          <InlineStack align="space-between" blockAlign="center">
            <InlineStack gap="150" blockAlign="center">
              <Box
                padding="150"
                borderRadius="pill"
                background="bg-surface"
              >
                <Text variant="bodySm">⚙︎</Text>
              </Box>
              <Text variant="bodySm" fontWeight="bold" color="text-on-color">
                Preview
              </Text>
            </InlineStack>
            <InlineStack gap="100" blockAlign="center">
              <Badge tone="new" size="small">
                {anyEnabled ? "Live" : "Hidden"}
              </Badge>
              <Button size="slim" variant="tertiary" tone="inverse">
                Light
              </Button>
            </InlineStack>
          </InlineStack>
        </Box>

        <Box padding="300" paddingBlockStart="200">
          <BlockStack gap="200">
            <InlineStack gap="150" blockAlign="center">
              <Text variant="bodySm" tone="subdued">
                Preview may not fully reflect the current settings. Please check on your live store.
              </Text>
            </InlineStack>

            {/* Mock product header with quick edit */}
            <InlineStack align="space-between" blockAlign="center">
              <BlockStack gap="050">
                <Text variant="bodySm" tone="subdued">
                  Product page
                </Text>
                <Text variant="headingSm" as="h3">
                  Sample product
                </Text>
              </BlockStack>
              {onEditProduct && (
                <Button variant="tertiary" size="slim" onClick={onEditProduct}>
                  Edit
                </Button>
              )}
            </InlineStack>

            {/* Widget preview card */}
            {showProductWidget ? (
              <Box
                padding="300"
                borderRadius="300"
                background="bg-surface"
                borderWidth="025"
                borderColor="border-subdued"
                style={{
                  background: widgetStyle.background || undefined,
                }}
              >
                <BlockStack gap="300">
                  {showHeadingTitle && (
                    <Text
                      variant="bodySm"
                      fontWeight="bold"
                      style={{
                        color: titleStyle.color || "#111827",
                        fontSize: titleStyle.fontSize || "15px",
                        fontWeight: titleStyle.fontWeight || "700",
                      }}
                    >
                      Pick a delivery date that works best for you
                    </Text>
                  )}

                  {showMethodHeader && (
                    <Box
                      padding="200"
                      borderRadius={
                        methodDisplay.headerBorderRadius === "none"
                          ? "0"
                          : methodDisplay.headerBorderRadius === "medium"
                          ? "300"
                          : methodDisplay.headerBorderRadius === "large"
                          ? "400"
                          : "200"
                      }
                      background="bg-surface-tertiary"
                      borderWidth="025"
                      borderColor="border-subdued"
                    >
                      <InlineGrid columns={1} gap="200">
                        {selectionLayout === "vertical_list" ? (
                          <BlockStack gap="150">
                            {[
                              { key: "pickup", option: pickupOption },
                              { key: "local_delivery", option: localOption },
                              { key: "shipping", option: shippingOption },
                            ].map(({ key, option }) => {
                              const isSelected = previewMethod === key;
                              return (
                                <Button
                                  key={key}
                                  size="slim"
                                  fullWidth
                                  variant={isSelected ? "primary" : "secondary"}
                                  onClick={() => setPreviewMethod(key)}
                                >
                                  {headerDisplayType === "icon_and_text"
                                    ? (
                                      <InlineStack gap="100" blockAlign="center">
                                        {renderPreviewIcon(option)}
                                        <span>{option.label}</span>
                                      </InlineStack>
                                    )
                                    : option.label}
                                </Button>
                              );
                            })}
                          </BlockStack>
                        ) : (
                          <InlineStack gap="150" wrap>
                            {[
                              { key: "pickup", option: pickupOption },
                              { key: "local_delivery", option: localOption },
                              { key: "shipping", option: shippingOption },
                            ].map(({ key, option }) => {
                              const isSelected = previewMethod === key;
                              return (
                                <Button
                                  key={key}
                                  size="slim"
                                  variant={isSelected ? "primary" : "secondary"}
                                  onClick={() => setPreviewMethod(key)}
                                >
                                  {headerDisplayType === "icon_and_text"
                                    ? (
                                      <InlineStack gap="100" blockAlign="center">
                                        {renderPreviewIcon(option)}
                                        <span>{option.label}</span>
                                      </InlineStack>
                                    )
                                    : option.label}
                                </Button>
                              );
                            })}
                          </InlineStack>
                        )}
                        <Box
                          padding="200"
                          borderRadius="200"
                          borderWidth="025"
                          borderColor="border-subdued"
                          background="bg-surface-secondary"
                          style={{
                            borderRadius: cardStyle.borderRadius || "12px",
                            background:
                              selectedCardStyle.background ||
                              cardStyle.background ||
                              "#f8fafc",
                            borderColor:
                              selectedCardStyle.borderColor ||
                              cardStyle.borderColor ||
                              "#d1d5db",
                          }}
                        >
                          <InlineStack gap="150" blockAlign="center">
                            {headerDisplayType === "icon_and_text" && (
                              <Box>
                                {renderPreviewIcon(
                                  previewMethod === "pickup"
                                    ? pickupOption
                                    : previewMethod === "local_delivery"
                                    ? localOption
                                    : shippingOption
                                )}
                              </Box>
                            )}
                            <BlockStack gap="050">
                              <Text
                                variant="bodySm"
                                fontWeight="semibold"
                                style={{
                                  color:
                                    selectedCardStyle.textColor ||
                                    cardStyle.textColor ||
                                    "#111827",
                                  fontSize: cardStyle.fontSize || "14px",
                                  fontWeight: cardStyle.fontWeight || "600",
                                }}
                              >
                                {selectedLabel}
                              </Text>
                              <Text variant="bodyXs" tone="subdued">
                                {previewMethod === "pickup"
                                  ? pickupOption.description
                                  : previewMethod === "local_delivery"
                                  ? localOption.description
                                  : shippingOption.description}
                              </Text>
                            </BlockStack>
                          </InlineStack>
                        </Box>
                      </InlineGrid>
                    </Box>
                  )}

                  <BlockStack gap="200">
                    <BlockStack gap="050">
                      <Text variant="bodyXs" tone="subdued">
                        {selectedLabel} date
                      </Text>
                      <Box
                        paddingInline="200"
                        paddingBlock="150"
                        borderRadius="200"
                        borderWidth="025"
                        borderColor="border-subdued"
                        background="bg-surface"
                      >
                        <Text variant="bodySm" tone="subdued">
                          {dateTimeFormat.dateFormatPreset === "short"
                            ? "29 Jan 2026"
                            : dateTimeFormat.dateFormatPreset === "iso"
                            ? "2026-01-29"
                            : "Thursday, 29 January 2026"}
                        </Text>
                      </Box>
                    </BlockStack>
                    <BlockStack gap="050">
                      <Text variant="bodyXs" tone="subdued">
                        {selectedLabel} time
                      </Text>
                      <Box
                        paddingInline="200"
                        paddingBlock="150"
                        borderRadius="200"
                        borderWidth="025"
                        borderColor="border-subdued"
                        background="bg-surface"
                      >
                        <Text variant="bodySm" tone="subdued">
                          {dateTimeFormat.timeFormatPreset === "ampm" ? "7:20 PM" : "19:20"}
                        </Text>
                      </Box>
                    </BlockStack>
                  </BlockStack>

                  {(formData.dateRequirement.requireOnProduct ||
                    formData.dateRequirement.requireOnCart ||
                    formData.dateRequirement.blockCheckout) && (
                    <InlineStack align="space-between" blockAlign="center">
                      <Box
                        padding="200"
                        borderRadius="200"
                        background="bg-surface-warning"
                        borderWidth="025"
                        borderColor="border-warning"
                      >
                        <Text variant="bodyXs">
                          {formData.dateRequirement.validationMessage ||
                            "Please select a delivery date before proceeding"}
                        </Text>
                      </Box>
                      {onEditDateRequirement && (
                        <Button variant="tertiary" size="slim" onClick={onEditDateRequirement}>
                          Edit rule
                        </Button>
                      )}
                    </InlineStack>
                  )}
                </BlockStack>
              </Box>
            ) : (
              <Text variant="bodySm" tone="subdued">
                Product page widget is currently disabled. Turn it on in the settings to see a preview.
              </Text>
            )}

            {/* Branding footer similar to example screenshot */}
            <Box paddingTop="200">
              <InlineStack align="center" blockAlign="center">
                <Text variant="bodyXs" tone="subdued">
                  Powered by <span style={{ fontWeight: 600 }}>DatePicker</span>
                </Text>
              </InlineStack>
            </Box>
          </BlockStack>
        </Box>
      </BlockStack>
    </Card>
  );
}

/* ── Main Component ──────────────────────────────────────── */
export default function WidgetDisplayPage() {
  const loaderData = useLoaderData();
  const fetcher = useFetcher();
  const [formData, setFormData] = useState(loaderData?.settings || DEFAULT_WIDGET_DISPLAY);
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [selectedTab, setSelectedTab] = useState(0);

  const productSectionRef = useRef(null);
  const cartDrawerSectionRef = useRef(null);
  const cartPageSectionRef = useRef(null);
  const dateRequirementRef = useRef(null);

  useEffect(() => {
    if (loaderData?.settings) {
      setFormData({
        positions: {
          productPage: { ...DEFAULT_WIDGET_DISPLAY.positions.productPage, ...loaderData.settings.positions?.productPage },
          cartDrawer: { ...DEFAULT_WIDGET_DISPLAY.positions.cartDrawer, ...loaderData.settings.positions?.cartDrawer },
          cartPage: { ...DEFAULT_WIDGET_DISPLAY.positions.cartPage, ...loaderData.settings.positions?.cartPage },
        },
        dateRequirement: { ...DEFAULT_WIDGET_DISPLAY.dateRequirement, ...loaderData.settings.dateRequirement },
         appearance: {
           ...DEFAULT_WIDGET_DISPLAY.appearance,
           ...(loaderData.settings.appearance || {}),
           methodDisplay: {
             ...DEFAULT_WIDGET_DISPLAY.appearance.methodDisplay,
             ...(loaderData.settings.appearance?.methodDisplay || {}),
             methodOptions: {
               ...DEFAULT_WIDGET_DISPLAY.appearance.methodDisplay.methodOptions,
               ...(loaderData.settings.appearance?.methodDisplay?.methodOptions || {}),
             },
           },
           calendarFormat: {
             ...DEFAULT_WIDGET_DISPLAY.appearance.calendarFormat,
             ...(loaderData.settings.appearance?.calendarFormat || {}),
           },
           dateTimeFormat: {
             ...DEFAULT_WIDGET_DISPLAY.appearance.dateTimeFormat,
             ...(loaderData.settings.appearance?.dateTimeFormat || {}),
           },
         },
         customCSS: loaderData.settings.customCSS || DEFAULT_WIDGET_DISPLAY.customCSS || "",
      });
    }
  }, [loaderData?.settings]);

  useEffect(() => {
    if (fetcher.data?.success) {
      setShowSuccess(true);
      const timer = setTimeout(() => setShowSuccess(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [fetcher.data?.success]);

  useEffect(() => {
    setIsSaving(fetcher.state === "submitting");
  }, [fetcher.state]);

  const handleSubmit = useCallback(() => {
    const fd = new FormData();
    // Ensure appearance is included in the saved data
    const dataToSave = {
      ...formData,
      appearance: formData.appearance || DEFAULT_WIDGET_DISPLAY.appearance,
    };
    console.log("[WidgetDisplay] Saving settings:", JSON.stringify(dataToSave, null, 2));
    fd.append("settingsJson", JSON.stringify(dataToSave));
    fetcher.submit(fd, { method: "POST" });
  }, [formData, fetcher]);

  const updatePosition = (key, field, value) => {
    setFormData((p) => ({
      ...p,
      positions: {
        ...p.positions,
        [key]: { ...p.positions[key], [field]: value },
      },
    }));
  };

  const updateRequirement = (field, value) => {
    setFormData((p) => ({
      ...p,
      dateRequirement: { ...p.dateRequirement, [field]: value },
    }));
  };

  const updateAppearance = (section, field, value) => {
    setFormData((p) => {
      const currentAppearance = p.appearance || DEFAULT_WIDGET_DISPLAY.appearance;
      const currentSection = currentAppearance[section] || {};
      return {
        ...p,
        appearance: {
          ...currentAppearance,
          [section]: {
            ...currentSection,
            [field]: value,
          },
        },
      };
    });
  };

  const updateMethodOption = (methodKey, field, value) => {
    setFormData((p) => {
      const currentAppearance = p.appearance || DEFAULT_WIDGET_DISPLAY.appearance;
      const currentMethodDisplay = currentAppearance.methodDisplay || {};
      const currentOptions = currentMethodDisplay.methodOptions || {};
      const currentMethod = currentOptions[methodKey] || {};
      return {
        ...p,
        appearance: {
          ...currentAppearance,
          methodDisplay: {
            ...currentMethodDisplay,
            methodOptions: {
              ...currentOptions,
              [methodKey]: {
                ...currentMethod,
                [field]: value,
              },
            },
          },
        },
      };
    });
  };

  const handleMethodIconUpload = (methodKey, file) => {
    if (!file) return;
    const maxSize = 200 * 1024;
    if (file.size > maxSize) {
      alert("Icon file is too large. Please use a file under 200KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === "string") {
        updateMethodOption(methodKey, "iconUrl", result);
      }
    };
    reader.readAsDataURL(file);
  };

  const enabledCount = [
    formData.positions.productPage.enabled,
    formData.positions.cartDrawer.enabled,
    formData.positions.cartPage.enabled,
  ].filter(Boolean).length;

  return (
    <Page
      title="Widget Display"
      subtitle="Control where and how the delivery picker appears on your storefront"
      primaryAction={{
        content: "Save Settings",
        onAction: handleSubmit,
        loading: isSaving,
      }}
      backAction={{ url: "/app" }}
    >
      <Layout>
        {/* Banners */}
        <Layout.Section>
          <BlockStack gap="400">
            {fetcher.data?.error && (
              <Banner title="Error saving settings" tone="critical">
                {fetcher.data.error}
              </Banner>
            )}
            {showSuccess && (
              <Banner title="Settings saved" tone="success" onDismiss={() => setShowSuccess(false)}>
                <BlockStack gap="200">
                  <Text variant="bodySm">
                    Widget display settings have been saved to your store.
                  </Text>
                  <Text variant="bodySm" fontWeight="semibold">
                    Note: For appearance changes to appear in your storefront preview, you may need to rebuild your theme extension:
                  </Text>
                  <Text variant="bodySm" tone="subdued">
                    Run <code>shopify app deploy</code> or restart your development server if using <code>shopify theme dev</code>.
                  </Text>
                </BlockStack>
              </Banner>
            )}
          </BlockStack>
        </Layout.Section>

        {/* Overview */}
        <Layout.Section>
          <InlineGrid columns={{ xs: 1, sm: 3 }} gap="400">
            <Card>
              <BlockStack gap="200">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={ViewIcon} tone="base" />
                  <Text variant="bodySm" tone="subdued">Active Positions</Text>
                </InlineStack>
                <Text variant="headingLg" as="p">{enabledCount}/3</Text>
                <Badge tone={enabledCount > 0 ? "success" : "critical"}>
                  {enabledCount > 0 ? `${enabledCount} active` : "None active"}
                </Badge>
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="200">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={LockIcon} tone="base" />
                  <Text variant="bodySm" tone="subdued">Date Required</Text>
                </InlineStack>
                <Text variant="headingLg" as="p">
                  {formData.dateRequirement.blockCheckout ? "Yes" : "No"}
                </Text>
                <Badge tone={formData.dateRequirement.blockCheckout ? "warning" : "info"}>
                  {formData.dateRequirement.blockCheckout ? "Checkout blocked" : "Optional"}
                </Badge>
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="200">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={CodeIcon} tone="base" />
                  <Text variant="bodySm" tone="subdued">Custom Selectors</Text>
                </InlineStack>
                <Text variant="headingLg" as="p">
                  {[
                    formData.positions.productPage.customSelector,
                    formData.positions.cartDrawer.customSelector,
                    formData.positions.cartPage.customSelector,
                  ].filter(Boolean).length}
                </Text>
                <Badge tone="info">Configured</Badge>
              </BlockStack>
            </Card>
          </InlineGrid>
        </Layout.Section>

        {/* Main content + Sidebar */}
        <Layout.Section>
          <BlockStack gap="500">

            {/* Widget Appearance */}
            <Card>
              <BlockStack gap="300">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={LayoutSidebarLeftIcon} tone="base" />
                  <Text variant="headingMd" as="h2">Widget Appearance</Text>
                  <Badge tone="info">Design</Badge>
                </InlineStack>
                <Text variant="bodySm" tone="subdued">
                  Control how the delivery picker looks across your storefront. Changes appear in the preview instantly.
                </Text>
                <Tabs
                  tabs={[
                    { content: "Appearance", id: "general" },
                    { content: "Custom CSS", id: "css" },
                  ]}
                  selected={selectedTab}
                  onSelect={setSelectedTab}
                >
                  {selectedTab === 0 && (
                    <BlockStack gap="400">
                      {/* Method display */}
                      <Card>
                        <BlockStack gap="300">
                          <Text variant="headingSm" as="h3">Method layout</Text>
                          <Divider />
                          <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
                            <Checkbox
                              label="Hide pickup location list"
                              helpText="Useful if you only have one pickup location."
                              checked={!!formData.appearance?.methodDisplay?.hidePickupLocationList}
                              onChange={(v) => updateAppearance("methodDisplay", "hidePickupLocationList", v)}
                            />
                            <Checkbox
                              label="Show method header"
                              helpText="Turn off if you only have one method."
                              checked={!!formData.appearance?.methodDisplay?.showMethodHeader}
                              onChange={(v) => updateAppearance("methodDisplay", "showMethodHeader", v)}
                            />
                            <Checkbox
                              label="Show heading title"
                              helpText="Show or hide the widget heading text."
                              checked={!!formData.appearance?.methodDisplay?.showHeadingTitle}
                              onChange={(v) => updateAppearance("methodDisplay", "showHeadingTitle", v)}
                            />
                          </InlineGrid>

                          <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
                            <Select
                              label="Header display type"
                              options={[
                                { label: "Icon and text", value: "icon_and_text" },
                                { label: "Text only", value: "text_only" },
                              ]}
                              value={formData.appearance?.methodDisplay?.headerDisplayType || "icon_and_text"}
                              onChange={(v) => updateAppearance("methodDisplay", "headerDisplayType", v)}
                            />
                            <Select
                              label="Selection layout"
                              options={[
                                { label: "Horizontal radio", value: "horizontal_radio" },
                                { label: "Vertical list", value: "vertical_list" },
                              ]}
                              value={formData.appearance?.methodDisplay?.selectionLayout || "horizontal_radio"}
                              onChange={(v) => updateAppearance("methodDisplay", "selectionLayout", v)}
                            />
                            <Select
                              label="Header border radius"
                              options={[
                                { label: "None", value: "none" },
                                { label: "Small", value: "small" },
                                { label: "Medium", value: "medium" },
                                { label: "Large", value: "large" },
                              ]}
                              value={formData.appearance?.methodDisplay?.headerBorderRadius || "small"}
                              onChange={(v) => updateAppearance("methodDisplay", "headerBorderRadius", v)}
                            />
                            <Select
                              label="Hide check icon"
                              options={[
                                { label: "No", value: "false" },
                                { label: "Yes", value: "true" },
                              ]}
                              value={
                                formData.appearance?.methodDisplay?.hideCheckIcon ? "true" : "false"
                              }
                              onChange={(v) =>
                                updateAppearance("methodDisplay", "hideCheckIcon", v === "true")
                              }
                            />
                          </InlineGrid>

                          <Divider />
                          <Text variant="headingSm" as="h4">Method cards</Text>
                          <Text variant="bodySm" tone="subdued">
                            Customize the label and icon for each fulfillment method.
                          </Text>

                          <InlineGrid columns={{ xs: 1, md: 3 }} gap="300">
                            {[
                              { key: "pickup", title: "Store pickup" },
                              { key: "local_delivery", title: "Local delivery" },
                              { key: "shipping", title: "Shipping" },
                            ].map((method) => {
                              const methodOptions = formData.appearance?.methodDisplay?.methodOptions || {};
                              const current = methodOptions[method.key] || {};
                              return (
                                <Card key={method.key}>
                                  <BlockStack gap="200">
                                    <Text variant="bodySm" fontWeight="semibold">
                                      {method.title}
                                    </Text>
                                    <TextField
                                      label="Label"
                                      value={current.label || method.title}
                                      onChange={(v) => updateMethodOption(method.key, "label", v)}
                                      autoComplete="off"
                                    />
                                    <TextField
                                      label="Description"
                                      value={current.description || ""}
                                      onChange={(v) => updateMethodOption(method.key, "description", v)}
                                      autoComplete="off"
                                    />
                                    <Select
                                      label="Icon"
                                      options={[
                                        { label: "Pickup", value: "pickup" },
                                        { label: "Truck", value: "truck" },
                                        { label: "Box", value: "box" },
                                        { label: "Pin", value: "pin" },
                                        { label: "Clock", value: "clock" },
                                      ]}
                                      value={current.icon || (method.key === "pickup" ? "pickup" : method.key === "local_delivery" ? "truck" : "box")}
                                      onChange={(v) => updateMethodOption(method.key, "icon", v)}
                                    />
                                    <TextField
                                      label="Custom icon URL (optional)"
                                      value={current.iconUrl || ""}
                                      onChange={(v) => updateMethodOption(method.key, "iconUrl", v)}
                                      placeholder="https://..."
                                      autoComplete="off"
                                    />
                                    <TextField
                                      label="Upload icon from device"
                                      type="file"
                                      accept="image/*,.svg"
                                      onChange={(_, __, event) => {
                                        const file = event?.target?.files?.[0];
                                        handleMethodIconUpload(method.key, file);
                                      }}
                                    />
                                    <TextField
                                      label="Custom icon SVG (optional)"
                                      value={current.iconSvg || ""}
                                      onChange={(v) => updateMethodOption(method.key, "iconSvg", v)}
                                      multiline={3}
                                      autoComplete="off"
                                    />
                                  </BlockStack>
                                </Card>
                              );
                            })}
                          </InlineGrid>

                          <Divider />
                          <Text variant="headingSm" as="h4">Style</Text>
                          <InlineGrid columns={{ xs: 1, md: 3 }} gap="300">
                            <TextField
                              label="Title color"
                              value={formData.appearance?.methodDisplay?.style?.title?.color || "#111827"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                title: {
                                  ...(formData.appearance?.methodDisplay?.style?.title || {}),
                                  color: v,
                                },
                              })}
                            />
                            <TextField
                              label="Title font size"
                              value={formData.appearance?.methodDisplay?.style?.title?.fontSize || "15px"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                title: {
                                  ...(formData.appearance?.methodDisplay?.style?.title || {}),
                                  fontSize: v,
                                },
                              })}
                            />
                            <TextField
                              label="Title font weight"
                              value={formData.appearance?.methodDisplay?.style?.title?.fontWeight || "700"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                title: {
                                  ...(formData.appearance?.methodDisplay?.style?.title || {}),
                                  fontWeight: v,
                                },
                              })}
                            />
                          </InlineGrid>

                          <InlineGrid columns={{ xs: 1, md: 3 }} gap="300">
                            <TextField
                              label="Card background"
                              value={formData.appearance?.methodDisplay?.style?.card?.background || "#f8fafc"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                card: {
                                  ...(formData.appearance?.methodDisplay?.style?.card || {}),
                                  background: v,
                                },
                              })}
                            />
                            <TextField
                              label="Card border color"
                              value={formData.appearance?.methodDisplay?.style?.card?.borderColor || "#d1d5db"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                card: {
                                  ...(formData.appearance?.methodDisplay?.style?.card || {}),
                                  borderColor: v,
                                },
                              })}
                            />
                            <TextField
                              label="Card text color"
                              value={formData.appearance?.methodDisplay?.style?.card?.textColor || "#111827"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                card: {
                                  ...(formData.appearance?.methodDisplay?.style?.card || {}),
                                  textColor: v,
                                },
                              })}
                            />
                            <TextField
                              label="Card font size"
                              value={formData.appearance?.methodDisplay?.style?.card?.fontSize || "14px"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                card: {
                                  ...(formData.appearance?.methodDisplay?.style?.card || {}),
                                  fontSize: v,
                                },
                              })}
                            />
                            <TextField
                              label="Card font weight"
                              value={formData.appearance?.methodDisplay?.style?.card?.fontWeight || "600"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                card: {
                                  ...(formData.appearance?.methodDisplay?.style?.card || {}),
                                  fontWeight: v,
                                },
                              })}
                            />
                            <TextField
                              label="Card border radius"
                              value={formData.appearance?.methodDisplay?.style?.card?.borderRadius || "12px"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                card: {
                                  ...(formData.appearance?.methodDisplay?.style?.card || {}),
                                  borderRadius: v,
                                },
                              })}
                            />
                          </InlineGrid>

                          <InlineGrid columns={{ xs: 1, md: 3 }} gap="300">
                            <TextField
                              label="Selected background"
                              value={formData.appearance?.methodDisplay?.style?.selectedCard?.background || "#ffffff"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                selectedCard: {
                                  ...(formData.appearance?.methodDisplay?.style?.selectedCard || {}),
                                  background: v,
                                },
                              })}
                            />
                            <TextField
                              label="Selected border color"
                              value={formData.appearance?.methodDisplay?.style?.selectedCard?.borderColor || "#111827"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                selectedCard: {
                                  ...(formData.appearance?.methodDisplay?.style?.selectedCard || {}),
                                  borderColor: v,
                                },
                              })}
                            />
                            <TextField
                              label="Selected text color"
                              value={formData.appearance?.methodDisplay?.style?.selectedCard?.textColor || "#111827"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                selectedCard: {
                                  ...(formData.appearance?.methodDisplay?.style?.selectedCard || {}),
                                  textColor: v,
                                },
                              })}
                            />
                          </InlineGrid>

                          <InlineGrid columns={{ xs: 1, md: 2 }} gap="300">
                            <TextField
                              label="Icon color"
                              value={formData.appearance?.methodDisplay?.style?.icon?.color || "#111827"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                icon: {
                                  ...(formData.appearance?.methodDisplay?.style?.icon || {}),
                                  color: v,
                                },
                              })}
                            />
                            <TextField
                              label="Widget background"
                              value={formData.appearance?.methodDisplay?.style?.widget?.background || "#ffffff"}
                              onChange={(v) => updateAppearance("methodDisplay", "style", {
                                ...(formData.appearance?.methodDisplay?.style || {}),
                                widget: {
                                  ...(formData.appearance?.methodDisplay?.style?.widget || {}),
                                  background: v,
                                },
                              })}
                            />
                          </InlineGrid>
                        </BlockStack>
                      </Card>

                      <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
                        {/* Calendar format */}
                        <Card>
                          <BlockStack gap="300">
                            <Text variant="headingSm" as="h3">Calendar format</Text>
                            <Divider />
                            <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
                              <Checkbox
                                label="Always show calendar"
                                checked={!!formData.appearance?.calendarFormat?.alwaysShowCalendar}
                                onChange={(v) => updateAppearance("calendarFormat", "alwaysShowCalendar", v)}
                              />
                              <Checkbox
                                label="Show outside days"
                                checked={!!formData.appearance?.calendarFormat?.showOutsideDays}
                                onChange={(v) => updateAppearance("calendarFormat", "showOutsideDays", v)}
                              />
                            </InlineGrid>

                            <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
                              <Select
                                label="Week starts on"
                                options={[
                                  { label: "Sunday", value: "sunday" },
                                  { label: "Monday", value: "monday" },
                                ]}
                                value={formData.appearance?.calendarFormat?.weekStartsOn || "sunday"}
                                onChange={(v) => updateAppearance("calendarFormat", "weekStartsOn", v)}
                              />
                              <Select
                                label="Selected day border"
                                options={[
                                  { label: "None", value: "none" },
                                  { label: "Subtle", value: "subtle" },
                                  { label: "Strong", value: "strong" },
                                ]}
                                value={formData.appearance?.calendarFormat?.selectedDayBorder || "none"}
                                onChange={(v) =>
                                  updateAppearance("calendarFormat", "selectedDayBorder", v)
                                }
                              />
                              <Select
                                label="Month / year layout"
                                options={[
                                  { label: "Label", value: "label" },
                                  { label: "Dropdown", value: "dropdown" },
                                ]}
                                value={formData.appearance?.calendarFormat?.monthYearLayout || "label"}
                                onChange={(v) =>
                                  updateAppearance("calendarFormat", "monthYearLayout", v)
                                }
                              />
                            </InlineGrid>
                          </BlockStack>
                        </Card>

                        {/* Date and time format */}
                        <Card>
                          <BlockStack gap="300">
                            <Text variant="headingSm" as="h3">Date and time format</Text>
                            <Divider />
                            <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
                              <Select
                                label="Date format"
                                options={[
                                  { label: "Default (Thursday, 29 January 2026)", value: "default_long" },
                                  { label: "Short (29 Jan 2026)", value: "short" },
                                  { label: "ISO (2026-01-29)", value: "iso" },
                                ]}
                                value={formData.appearance?.dateTimeFormat?.dateFormatPreset || "default_long"}
                                onChange={(v) =>
                                  updateAppearance("dateTimeFormat", "dateFormatPreset", v)
                                }
                              />
                              <Select
                                label="Time format"
                                options={[
                                  { label: "Default (7:20 PM)", value: "ampm" },
                                  { label: "24 hour (19:20)", value: "default_24h" },
                                ]}
                                value={formData.appearance?.dateTimeFormat?.timeFormatPreset || "default_24h"}
                                onChange={(v) =>
                                  updateAppearance("dateTimeFormat", "timeFormatPreset", v)
                                }
                              />
                            </InlineGrid>
                          </BlockStack>
                        </Card>
                      </InlineGrid>
                    </BlockStack>
                  )}
                  {selectedTab === 1 && (
                    <BlockStack gap="400">
                      <Card>
                        <BlockStack gap="300">
                          <Text variant="headingSm" as="h3">Custom CSS</Text>
                          <Divider />
                          <Text variant="bodySm" tone="subdued">
                            Add custom CSS to style the delivery picker widget. Use selectors like <code>.delivery-pdp-picker</code>, <code>.delivery-app-embed</code>, etc.
                          </Text>
                          <TextField
                            label="Custom CSS"
                            value={formData.customCSS || ""}
                            onChange={(v) => setFormData((p) => ({ ...p, customCSS: v }))}
                            multiline={10}
                            helpText="CSS will be applied to the widget on your storefront. Changes take effect after saving and rebuilding your theme extension."
                            autoComplete="off"
                          />
                          <Box padding="300" background="bg-surface-secondary" borderRadius="200">
                            <BlockStack gap="200">
                              <Text variant="bodySm" fontWeight="semibold">Available CSS classes:</Text>
                              <BlockStack gap="100">
                                <Text variant="bodySm" as="p"><code>.delivery-pdp-picker</code> - Product page widget</Text>
                                <Text variant="bodySm" as="p"><code>.delivery-app-embed</code> - Cart drawer/page widget</Text>
                                <Text variant="bodySm" as="p"><code>.delivery-pdp-picker__title</code> - Widget heading</Text>
                                <Text variant="bodySm" as="p"><code>.delivery-pdp-picker__badge</code> - Shipping badge</Text>
                                <Text variant="bodySm" as="p"><code>.delivery-pdp-picker__input</code> - Date/time inputs</Text>
                              </BlockStack>
                            </BlockStack>
                          </Box>
                        </BlockStack>
                      </Card>
                    </BlockStack>
                  )}
                </Tabs>
              </BlockStack>
            </Card>

            {/* Widget Positions */}
            <Card>
              <BlockStack gap="300">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={LayoutSidebarLeftIcon} tone="base" />
                  <Text variant="headingMd" as="h2">Widget Positions</Text>
                  <Badge tone="info">Placement</Badge>
                </InlineStack>
                <Text variant="bodySm" tone="subdued">
                  Choose where the delivery picker appears. Use custom selectors for precise placement.
                </Text>
                <InlineGrid columns={{ xs: 1, md: 3 }} gap="400">
                  <div ref={productSectionRef}>
                    <PositionCard
                      title="Product Page"
                      description="Show the picker on individual product pages"
                      icon={ProductIcon}
                      enabled={formData.positions.productPage.enabled}
                      onToggle={(v) => updatePosition("productPage", "enabled", v)}
                      customSelector={formData.positions.productPage.customSelector}
                      onSelectorChange={(v) => updatePosition("productPage", "customSelector", v)}
                      selectorPlaceholder="e.g. .product-form__buttons, #AddToCart"
                    />
                  </div>

                  <div ref={cartDrawerSectionRef}>
                    <PositionCard
                      title="Cart Drawer"
                      description="Show the picker inside the slide-out cart drawer"
                      icon={CartIcon}
                      enabled={formData.positions.cartDrawer.enabled}
                      onToggle={(v) => updatePosition("cartDrawer", "enabled", v)}
                      customSelector={formData.positions.cartDrawer.customSelector}
                      onSelectorChange={(v) => updatePosition("cartDrawer", "customSelector", v)}
                      selectorPlaceholder="e.g. .cart-drawer__footer, #cart-drawer-items"
                    />
                  </div>

                  <div ref={cartPageSectionRef}>
                    <PositionCard
                      title="Cart Page"
                      description="Show the picker on the full cart page (/cart)"
                      icon={CartIcon}
                      enabled={formData.positions.cartPage.enabled}
                      onToggle={(v) => updatePosition("cartPage", "enabled", v)}
                      customSelector={formData.positions.cartPage.customSelector}
                      onSelectorChange={(v) => updatePosition("cartPage", "customSelector", v)}
                      selectorPlaceholder="e.g. .cart__footer, #cart-form"
                    />
                  </div>
                </InlineGrid>
              </BlockStack>
            </Card>

            {/* Date Requirement */}
            <div ref={dateRequirementRef}>
              <Card>
                <BlockStack gap="300">
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={LockIcon} tone="base" />
                    <Text variant="headingMd" as="h2">Checkout Rules</Text>
                    <Badge tone="warning">Behavior</Badge>
                  </InlineStack>
                  <Text variant="bodySm" tone="subdued">
                    Control whether customers must select a delivery date before checkout.
                  </Text>
                  <Divider />

                  <BlockStack gap="300">
                    <Checkbox
                      label="Require date selection on product page"
                      helpText="Prevents Add to Cart if no delivery date is selected on the product page"
                      checked={formData.dateRequirement.requireOnProduct}
                      onChange={(v) => updateRequirement("requireOnProduct", v)}
                    />

                    <Checkbox
                      label="Require date selection on cart"
                      helpText="Shows a warning on the cart page/drawer if no delivery date is selected"
                      checked={formData.dateRequirement.requireOnCart}
                      onChange={(v) => updateRequirement("requireOnCart", v)}
                    />

                    <Checkbox
                      label="Block checkout without delivery date"
                      helpText="Disables the checkout button until a valid delivery date is selected"
                      checked={formData.dateRequirement.blockCheckout}
                      onChange={(v) => updateRequirement("blockCheckout", v)}
                    />

                    {(formData.dateRequirement.requireOnProduct ||
                      formData.dateRequirement.requireOnCart ||
                      formData.dateRequirement.blockCheckout) && (
                      <TextField
                        label="Validation message"
                        value={formData.dateRequirement.validationMessage}
                        onChange={(v) => updateRequirement("validationMessage", v)}
                        placeholder="Please select a delivery date before proceeding"
                        helpText="Message shown to customers when they try to proceed without selecting a date"
                        autoComplete="off"
                      />
                    )}
                  </BlockStack>
                </BlockStack>
              </Card>
            </div>

            {/* Theme Embed */}
            <Card>
              <BlockStack gap="300">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={ExternalIcon} tone="base" />
                  <Text variant="headingMd" as="h2">Enable App Embed</Text>
                  <Badge tone="info">Theme</Badge>
                </InlineStack>
                <Text variant="bodySm" tone="subdued">
                  The delivery picker must be enabled as an App Embed in your theme for it to appear on the storefront.
                </Text>
                <Divider />

                <Banner tone="info">
                  <BlockStack gap="200">
                    <Text variant="bodySm">
                      To display the delivery picker on your storefront, you need to enable the app embed in your theme settings.
                    </Text>
                  </BlockStack>
                </Banner>

                <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
                  <BlockStack gap="200">
                    <InlineStack gap="200" blockAlign="start">
                      <div style={{ minWidth: "24px", fontWeight: "700", color: "#6b7280" }}>1.</div>
                      <Text variant="bodySm">
                        Open the <strong>Theme Editor</strong> (Online Store &rarr; Customize)
                      </Text>
                    </InlineStack>
                    <InlineStack gap="200" blockAlign="start">
                      <div style={{ minWidth: "24px", fontWeight: "700", color: "#6b7280" }}>2.</div>
                      <Text variant="bodySm">
                        Click <strong>App embeds</strong> in the left sidebar (toggle icon)
                      </Text>
                    </InlineStack>
                    <InlineStack gap="200" blockAlign="start">
                      <div style={{ minWidth: "24px", fontWeight: "700", color: "#6b7280" }}>3.</div>
                      <Text variant="bodySm">
                        Toggle <strong>Delivery Picker</strong> to enabled
                      </Text>
                    </InlineStack>
                    <InlineStack gap="200" blockAlign="start">
                      <div style={{ minWidth: "24px", fontWeight: "700", color: "#6b7280" }}>4.</div>
                      <Text variant="bodySm">
                        Click <strong>Save</strong> in the theme editor
                      </Text>
                    </InlineStack>
                  </BlockStack>
                  <BlockStack gap="200">
                    <Text variant="bodySm" tone="subdued">
                      Open the theme editor or jump directly to the App Embeds panel.
                    </Text>
                    <InlineStack gap="300">
                      <Button
                        url="shopify://admin/themes/current/editor"
                        variant="primary"
                        external
                      >
                        Open Theme Editor
                      </Button>
                      <Button
                        url="shopify://admin/themes/current/editor?context=apps"
                        variant="secondary"
                        external
                      >
                        Go to App Embeds
                      </Button>
                    </InlineStack>
                  </BlockStack>
                </InlineGrid>
              </BlockStack>
            </Card>

            {/* Bottom Save */}
            <InlineStack align="end">
              <Button variant="primary" onClick={handleSubmit} loading={isSaving} size="large">
                Save Settings
              </Button>
            </InlineStack>
          </BlockStack>
        </Layout.Section>

        {/* Sidebar */}
        <Layout.Section variant="oneThird">
          <BlockStack gap="500">
            <WidgetPreview
              formData={formData}
              onEditProduct={() =>
                productSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              onEditCart={() =>
                cartDrawerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              onEditDateRequirement={() =>
                dateRequirementRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
            />

            <Card>
              <BlockStack gap="300">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={StatusActiveIcon} tone="base" />
                  <Text variant="headingMd" as="h2">Display Summary</Text>
                </InlineStack>
                <Divider />
                <BlockStack gap="100">
                  <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued">Product page</Text>
                    <Badge tone={formData.positions.productPage.enabled ? "success" : "enabled"} size="small">
                      {formData.positions.productPage.enabled ? "On" : "Off"}
                    </Badge>
                  </InlineStack>
                  <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued">Cart drawer</Text>
                    <Badge tone={formData.positions.cartDrawer.enabled ? "success" : "enabled"} size="small">
                      {formData.positions.cartDrawer.enabled ? "On" : "Off"}
                    </Badge>
                  </InlineStack>
                  <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued">Cart page</Text>
                    <Badge tone={formData.positions.cartPage.enabled ? "success" : "enabled"} size="small">
                      {formData.positions.cartPage.enabled ? "On" : "Off"}
                    </Badge>
                  </InlineStack>
                  <Divider />
                  <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued">Date required</Text>
                    <Badge tone={formData.dateRequirement.blockCheckout ? "warning" : "info"} size="small">
                      {formData.dateRequirement.blockCheckout ? "Yes" : "No"}
                    </Badge>
                  </InlineStack>
                </BlockStack>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="300">
                <Text variant="headingMd" as="h2">Custom Selectors</Text>
                <Divider />
                <BlockStack gap="200">
                  <Text variant="bodySm">
                    <strong>What are CSS selectors?</strong>
                  </Text>
                  <Text variant="bodySm" tone="subdued">
                    CSS selectors let you target specific elements in your theme. The delivery picker will be inserted after the matched element.
                  </Text>
                  <Text variant="bodySm">
                    <strong>Common selectors:</strong>
                  </Text>
                  <Box padding="200" background="bg-surface-secondary" borderRadius="200">
                    <BlockStack gap="100">
                      <Text variant="bodySm" as="p">
                        <code>.product-form__buttons</code>
                      </Text>
                      <Text variant="bodySm" as="p">
                        <code>#AddToCart</code>
                      </Text>
                      <Text variant="bodySm" as="p">
                        <code>[data-cart-footer]</code>
                      </Text>
                      <Text variant="bodySm" as="p">
                        <code>.cart-drawer__footer</code>
                      </Text>
                    </BlockStack>
                  </Box>
                  <Text variant="bodySm" tone="subdued">
                    Right-click an element in your theme and select "Inspect" to find its selector.
                  </Text>
                </BlockStack>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
