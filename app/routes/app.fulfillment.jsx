import { json } from "@remix-run/node";
import { useLoaderData, useFetcher } from "react-router";
import { useState, useEffect, useCallback } from "react";
import {
  Page,
  Layout,
  Card,
  Tabs,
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
  Tag,
  Checkbox,
  Tooltip,
} from "@shopify/polaris";
import {
  DeliveryIcon,
  LocationIcon,
  CartIcon,
  SettingsIcon,
  StatusActiveIcon,
  ClockIcon,
  EditIcon,
} from "@shopify/polaris-icons";
import { authenticate } from "../shopify.server";
import {
  FULFILLMENT_QUERY,
  FULFILLMENT_MUTATION,
  DEFAULT_FULFILLMENT,
} from "../graphql/deliverySettings";

export const loader = async ({ request }) => {
  try {
    const { admin } = await authenticate.admin(request);

    const res = await admin.graphql(FULFILLMENT_QUERY);
    const jsonRes = await res.json();
    const metafieldValue = jsonRes.data?.shop?.metafield?.value;

    let settings = { ...DEFAULT_FULFILLMENT };
    if (metafieldValue) {
      try {
        const parsed = JSON.parse(metafieldValue);
        settings = {
        standardShipping: { ...DEFAULT_FULFILLMENT.standardShipping, ...parsed.standardShipping },
        pickup: {
          ...DEFAULT_FULFILLMENT.pickup,
          ...parsed.pickup,
          locations: parsed.pickup?.locations || DEFAULT_FULFILLMENT.pickup.locations || [],
          hours: {
            ...DEFAULT_FULFILLMENT.pickup.hours,
            ...(parsed.pickup?.hours || {}),
          },
        },
          delivery: {
            ...DEFAULT_FULFILLMENT.delivery,
            ...parsed.delivery,
            workingDays: {
              ...DEFAULT_FULFILLMENT.delivery.workingDays,
              ...(parsed.delivery?.workingDays || {}),
            },
            restrictions: {
              ...DEFAULT_FULFILLMENT.delivery.restrictions,
              ...(parsed.delivery?.restrictions || {}),
            },
          },
          advanced: { ...DEFAULT_FULFILLMENT.advanced, ...parsed.advanced },
        };
      } catch {
        // keep defaults
      }
    }

    return json({ settings });
  } catch (error) {
    console.error("Fulfillment loader error:", error);
    return json({ settings: { ...DEFAULT_FULFILLMENT } });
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

    const res = await admin.graphql(FULFILLMENT_MUTATION, {
      variables: {
        ownerId: shopId,
        value: JSON.stringify(settings),
      },
    });

    const jsonRes = await res.json();

    if (jsonRes.errors) {
      return json({ error: "Failed to save settings", details: jsonRes.errors }, { status: 400 });
    }
    if (jsonRes.data?.metafieldsSet?.userErrors?.length > 0) {
      return json({ error: jsonRes.data.metafieldsSet.userErrors[0].message }, { status: 400 });
    }

    return json({ success: true, settings });
  } catch (error) {
    console.error("Fulfillment action error:", error);
    return json({ error: "An error occurred while saving settings" }, { status: 500 });
  }
};

/* ── Day pill toggle (reused pattern) ────────────────────── */
function DayPill({ label, active, onClick }) {
  return (
    <Tooltip content={active ? "Click to disable" : "Click to enable"}>
      <button
        type="button"
        onClick={onClick}
        style={{
          padding: "8px 16px",
          borderRadius: "8px",
          border: active ? "2px solid #16a34a" : "1px solid #d1d5db",
          background: active ? "#f0fdf4" : "#fff",
          color: active ? "#15803d" : "#9ca3af",
          fontWeight: "600",
          fontSize: "13px",
          cursor: "pointer",
          transition: "all 0.15s",
          minWidth: "56px",
          textAlign: "center",
        }}
      >
        {label}
      </button>
    </Tooltip>
  );
}

/* ── Status Header Card ──────────────────────────────────── */
function MethodHeader({ title, description, enabled, onToggle, icon }) {
  return (
    <Card>
      <InlineStack align="space-between" blockAlign="center" wrap={false}>
        <InlineStack gap="400" blockAlign="center">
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
          <BlockStack gap="100">
            <Text variant="headingMd" as="h2">{title}</Text>
            <Text variant="bodySm" tone="subdued">{description}</Text>
          </BlockStack>
        </InlineStack>
        <InlineStack gap="300" blockAlign="center">
          <Badge tone={enabled ? "success" : "enabled"}>
            {enabled ? "Active" : "Inactive"}
          </Badge>
          <Button
            onClick={onToggle}
            variant={enabled ? "primary" : "secondary"}
            tone={enabled ? "critical" : undefined}
            size="slim"
          >
            {enabled ? "Disable" : "Enable"}
          </Button>
        </InlineStack>
      </InlineStack>
    </Card>
  );
}

/* ── Main Component ──────────────────────────────────────── */
export default function FulfillmentSchedule() {
  const loaderData = useLoaderData();
  const fetcher = useFetcher();
  const [formData, setFormData] = useState(loaderData?.settings || DEFAULT_FULFILLMENT);
  const [selectedTab, setSelectedTab] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [newTag, setNewTag] = useState("");
  const [newBlackoutDate, setNewBlackoutDate] = useState("");
  const [blackoutRangeStart, setBlackoutRangeStart] = useState("");
  const [blackoutRangeEnd, setBlackoutRangeEnd] = useState("");
  const [expandedPickupLocation, setExpandedPickupLocation] = useState(null);

  useEffect(() => {
    if (loaderData?.settings) {
      setFormData({
        standardShipping: { ...DEFAULT_FULFILLMENT.standardShipping, ...loaderData.settings.standardShipping },
        pickup: {
          ...DEFAULT_FULFILLMENT.pickup,
          ...loaderData.settings.pickup,
          locations: loaderData.settings.pickup?.locations || DEFAULT_FULFILLMENT.pickup.locations || [],
          hours: { ...DEFAULT_FULFILLMENT.pickup.hours, ...(loaderData.settings.pickup?.hours || {}) },
        },
        delivery: {
          ...DEFAULT_FULFILLMENT.delivery,
          ...loaderData.settings.delivery,
          workingDays: { ...DEFAULT_FULFILLMENT.delivery.workingDays, ...(loaderData.settings.delivery?.workingDays || {}) },
          restrictions: {
            ...DEFAULT_FULFILLMENT.delivery.restrictions,
            ...(loaderData.settings.delivery?.restrictions || {}),
          },
        },
        advanced: { ...DEFAULT_FULFILLMENT.advanced, ...loaderData.settings.advanced },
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
    fd.append("settingsJson", JSON.stringify(formData));
    fetcher.submit(fd, { method: "POST" });
  }, [formData, fetcher]);

  const updateShipping = (field, value) => {
    setFormData((p) => ({
      ...p,
      standardShipping: { ...p.standardShipping, [field]: value },
    }));
  };

  const updatePickup = (field, value) => {
    setFormData((p) => ({
      ...p,
      pickup: { ...p.pickup, [field]: value },
    }));
  };

  const updatePickupLocation = (index, field, value) => {
    setFormData((p) => {
      const locations = [...(p.pickup.locations || [])];
      locations[index] = { ...locations[index], [field]: value };
      return { ...p, pickup: { ...p.pickup, locations } };
    });
  };

  const updatePickupLocationHour = (index, day, field, value) => {
    setFormData((p) => {
      const locations = [...(p.pickup.locations || [])];
      const hours = {
        ...(locations[index].hours || DEFAULT_FULFILLMENT.pickup.hours),
        [day]: {
          ...(locations[index].hours?.[day] || DEFAULT_FULFILLMENT.pickup.hours[day]),
          [field]: value,
        },
      };
      locations[index] = { ...locations[index], hours };
      return { ...p, pickup: { ...p.pickup, locations } };
    });
  };

  const addPickupLocation = () => {
    setFormData((p) => ({
      ...p,
      pickup: {
        ...p.pickup,
        locations: [
          ...(p.pickup.locations || []),
          {
            name: "",
            address: "",
            enabled: true,
            leadTimeHours: p.pickup.leadTimeHours || 2,
            instructions: "",
            blackoutDates: "",
            hours: { ...DEFAULT_FULFILLMENT.pickup.hours },
          },
        ],
      },
    }));
  };

  const removePickupLocation = (index) => {
    setFormData((p) => ({
      ...p,
      pickup: {
        ...p.pickup,
        locations: (p.pickup.locations || []).filter((_, i) => i !== index),
      },
    }));
  };

  const addPickupBlackoutDate = (index) => {
    const date = newBlackoutDate.trim();
    if (!date) return;
    setFormData((p) => {
      const locations = [...(p.pickup.locations || [])];
      const existing = String(locations[index].blackoutDates || "")
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean);
      if (!existing.includes(date)) existing.push(date);
      locations[index] = { ...locations[index], blackoutDates: existing.join(", ") };
      return { ...p, pickup: { ...p.pickup, locations } };
    });
    setNewBlackoutDate("");
  };

  const addPickupBlackoutRange = (index) => {
    if (!blackoutRangeStart || !blackoutRangeEnd) return;
    const start = new Date(blackoutRangeStart);
    const end = new Date(blackoutRangeEnd);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return;
    if (end < start) return;
    const dates = [];
    const cur = new Date(start);
    while (cur <= end) {
      const y = cur.getFullYear();
      const m = String(cur.getMonth() + 1).padStart(2, "0");
      const d = String(cur.getDate()).padStart(2, "0");
      dates.push(`${y}-${m}-${d}`);
      cur.setDate(cur.getDate() + 1);
    }
    setFormData((p) => {
      const locations = [...(p.pickup.locations || [])];
      const existing = String(locations[index].blackoutDates || "")
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean);
      dates.forEach((dt) => {
        if (!existing.includes(dt)) existing.push(dt);
      });
      locations[index] = { ...locations[index], blackoutDates: existing.join(", ") };
      return { ...p, pickup: { ...p.pickup, locations } };
    });
    setBlackoutRangeStart("");
    setBlackoutRangeEnd("");
  };

  const removePickupBlackoutDate = (index, date) => {
    setFormData((p) => {
      const locations = [...(p.pickup.locations || [])];
      const existing = String(locations[index].blackoutDates || "")
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean);
      locations[index] = {
        ...locations[index],
        blackoutDates: existing.filter((d) => d !== date).join(", "),
      };
      return { ...p, pickup: { ...p.pickup, locations } };
    });
  };

  const updatePickupHour = (day, field, value) => {
    setFormData((p) => ({
      ...p,
      pickup: {
        ...p.pickup,
        hours: {
          ...p.pickup.hours,
          [day]: { ...p.pickup.hours[day], [field]: value },
        },
      },
    }));
  };

  const updateDelivery = (field, value) => {
    setFormData((p) => ({
      ...p,
      delivery: { ...p.delivery, [field]: value },
    }));
  };

  const updateDeliveryRestriction = (field, value) => {
    setFormData((p) => ({
      ...p,
      delivery: {
        ...p.delivery,
        restrictions: { ...p.delivery.restrictions, [field]: value },
      },
    }));
  };

  const toggleDeliveryDay = (day) => {
    setFormData((p) => ({
      ...p,
      delivery: {
        ...p.delivery,
        workingDays: {
          ...p.delivery.workingDays,
          [day]: !p.delivery.workingDays[day],
        },
      },
    }));
  };

  const addTag = () => {
    const tag = newTag.trim().toLowerCase();
    if (tag && !formData.advanced.excludedTags.includes(tag)) {
      setFormData((p) => ({
        ...p,
        advanced: {
          ...p.advanced,
          excludedTags: [...p.advanced.excludedTags, tag],
        },
      }));
      setNewTag("");
    }
  };

  const removeTag = (tag) => {
    setFormData((p) => ({
      ...p,
      advanced: {
        ...p.advanced,
        excludedTags: p.advanced.excludedTags.filter((t) => t !== tag),
      },
    }));
  };

  const tabs = [
    { id: "shipping", content: "Standard Shipping" },
    { id: "pickup", content: "Pickup" },
    { id: "delivery", content: "Delivery" },
    { id: "advanced", content: "Advanced" },
  ];

  const dayLabels = {
    monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu",
    friday: "Fri", saturday: "Sat", sunday: "Sun",
  };

  const pickupDayLabels = {
    mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday",
    fri: "Friday", sat: "Saturday", sun: "Sunday",
  };

  const activeMethodCount = [
    formData.standardShipping.enabled,
    formData.pickup.enabled,
    formData.delivery.enabled,
  ].filter(Boolean).length;

  return (
    <Page
      title="Fulfillment Schedule"
      subtitle="Manage how customers receive their orders"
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
                Fulfillment settings are now live.
              </Banner>
            )}
          </BlockStack>
        </Layout.Section>

        {/* Overview Cards */}
        <Layout.Section>
          <InlineGrid columns={{ xs: 1, sm: 3 }} gap="400">
            <Card>
              <BlockStack gap="200">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={DeliveryIcon} tone="base" />
                  <Text variant="bodySm" tone="subdued">Standard Shipping</Text>
                </InlineStack>
                <Badge tone={formData.standardShipping.enabled ? "success" : "enabled"}>
                  {formData.standardShipping.enabled ? "Active" : "Inactive"}
                </Badge>
                <Text variant="bodySm" tone="subdued">
                  {formData.standardShipping.estimatedDaysMin}-{formData.standardShipping.estimatedDaysMax} business days
                </Text>
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="200">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={LocationIcon} tone="base" />
                  <Text variant="bodySm" tone="subdued">Pickup</Text>
                </InlineStack>
                <Badge tone={formData.pickup.enabled ? "success" : "enabled"}>
                  {formData.pickup.enabled ? "Active" : "Inactive"}
                </Badge>
                <Text variant="bodySm" tone="subdued">
                  {formData.pickup.locationName || "No location set"}
                </Text>
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="200">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={CartIcon} tone="base" />
                  <Text variant="bodySm" tone="subdued">Local Delivery</Text>
                </InlineStack>
                <Badge tone={formData.delivery.enabled ? "success" : "enabled"}>
                  {formData.delivery.enabled ? "Active" : "Inactive"}
                </Badge>
                <Text variant="bodySm" tone="subdued">
                  {formData.delivery.zoneName || "No zone set"}
                </Text>
              </BlockStack>
            </Card>
          </InlineGrid>
        </Layout.Section>

        {/* Tabs */}
        <Layout.Section>
          <Card padding="0">
            <Tabs tabs={tabs} selected={selectedTab} onSelect={setSelectedTab} fitted>
              <Box padding="400">
                {/* ── Tab 0: Standard Shipping ── */}
                {selectedTab === 0 && (
                  <BlockStack gap="500">
                    <MethodHeader
                      title="Standard Shipping"
                      description="Configure standard shipping options for your store"
                      enabled={formData.standardShipping.enabled}
                      onToggle={() => updateShipping("enabled", !formData.standardShipping.enabled)}
                      icon={DeliveryIcon}
                    />

                    {formData.standardShipping.enabled && (
                      <Card>
                        <BlockStack gap="400">
                          <InlineStack gap="200" blockAlign="center">
                            <Icon source={ClockIcon} tone="base" />
                            <Text variant="headingMd" as="h2">Shipping Settings</Text>
                          </InlineStack>
                          <Divider />

                          <TextField
                            label="Rate Label"
                            value={formData.standardShipping.rateLabel}
                            onChange={(v) => updateShipping("rateLabel", v)}
                            helpText="Displayed to customers at checkout"
                            autoComplete="off"
                          />

                          <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
                            <TextField
                              label="Estimated Days (Min)"
                              type="number"
                              min="1"
                              value={String(formData.standardShipping.estimatedDaysMin)}
                              onChange={(v) => updateShipping("estimatedDaysMin", parseInt(v) || 1)}
                              helpText="Minimum business days for delivery"
                              autoComplete="off"
                            />
                            <TextField
                              label="Estimated Days (Max)"
                              type="number"
                              min="1"
                              value={String(formData.standardShipping.estimatedDaysMax)}
                              onChange={(v) => updateShipping("estimatedDaysMax", parseInt(v) || 1)}
                              helpText="Maximum business days for delivery"
                              autoComplete="off"
                            />
                          </InlineGrid>

                          <TextField
                            label="Free Shipping Threshold"
                            type="number"
                            min="0"
                            prefix="$"
                            value={String(formData.standardShipping.freeShippingThreshold)}
                            onChange={(v) => updateShipping("freeShippingThreshold", parseFloat(v) || 0)}
                            helpText="Orders above this amount get free shipping. 0 = no free shipping."
                            autoComplete="off"
                          />

                          <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
                            <TextField
                              label="Shipping Fee Amount"
                              type="number"
                              min="0"
                              step="0.01"
                              prefix="$"
                              value={String(formData.standardShipping.feeAmount || "0.00")}
                              onChange={(v) => updateShipping("feeAmount", v)}
                              helpText="Applied when order subtotal is below the free shipping threshold."
                              autoComplete="off"
                            />
                            <TextField
                              label="Fee Product Variant ID"
                              value={formData.standardShipping.feeVariantId || ""}
                              onChange={(v) => updateShipping("feeVariantId", v)}
                              placeholder="e.g. 1234567890"
                              helpText="Variant used to add the shipping fee line item to cart."
                              autoComplete="off"
                            />
                          </InlineGrid>
                        </BlockStack>
                      </Card>
                    )}
                  </BlockStack>
                )}

                {/* ── Tab 1: Pickup ── */}
                {selectedTab === 1 && (
                  <BlockStack gap="500">
                    <MethodHeader
                      title="Store Pickup"
                      description="Let customers pick up their orders at your location"
                      enabled={formData.pickup.enabled}
                      onToggle={() => updatePickup("enabled", !formData.pickup.enabled)}
                      icon={LocationIcon}
                    />

                    {formData.pickup.enabled && (
                      <>
                        <Card>
                          <BlockStack gap="400">
                            <InlineStack align="space-between" blockAlign="center">
                              <InlineStack gap="200" blockAlign="center">
                                <Icon source={LocationIcon} tone="base" />
                                <Text variant="headingMd" as="h2">Multiple Pickup Locations</Text>
                              </InlineStack>
                              <Button onClick={addPickupLocation} variant="secondary" size="slim">
                                Add location
                              </Button>
                            </InlineStack>
                            <Text variant="bodySm" tone="subdued">
                              Add multiple pickup addresses so customers can choose on the widget.
                            </Text>
                            <Divider />
                            {(formData.pickup.locations || []).length === 0 ? (
                              <Text variant="bodySm" tone="subdued">
                                No additional locations added.
                              </Text>
                            ) : (
                              <BlockStack gap="300">
                                {(formData.pickup.locations || []).map((loc, index) => (
                                  <Box key={`${index}`} padding="300" borderWidth="025" borderRadius="200">
                                    <BlockStack gap="200">
                                      <InlineStack align="space-between" blockAlign="center" wrap={false}>
                                        <InlineStack gap="300" blockAlign="center">
                                          <Checkbox
                                            label=""
                                            checked={loc.enabled !== false}
                                            onChange={(v) => updatePickupLocation(index, "enabled", v)}
                                          />
                                          <BlockStack gap="050">
                                            <Text variant="headingSm" as="h3">
                                              {loc.name || "Pickup location"}
                                            </Text>
                                            <Text variant="bodySm" tone="subdued">
                                              {loc.address || "Address not set"}
                                            </Text>
                                          </BlockStack>
                                        </InlineStack>
                                        <InlineStack gap="300" blockAlign="center">
                                          <Badge tone={loc.enabled !== false ? "success" : "enabled"}>
                                            {loc.enabled !== false ? "Enabled" : "Disabled"}
                                          </Badge>
                                          <Button
                                            size="slim"
                                            variant="tertiary"
                                            icon={EditIcon}
                                            onClick={() =>
                                              setExpandedPickupLocation(
                                                expandedPickupLocation === index ? null : index
                                              )
                                            }
                                          >
                                            Edit settings
                                          </Button>
                                        </InlineStack>
                                      </InlineStack>

                                      {expandedPickupLocation === index && (
                                        <BlockStack gap="300">
                                          <Divider />
                                          <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
                                            <TextField
                                              label="Location name"
                                              value={loc.name || ""}
                                              onChange={(v) => updatePickupLocation(index, "name", v)}
                                              placeholder="e.g. Uptown Store"
                                              autoComplete="off"
                                            />
                                            <TextField
                                              label="Address"
                                              value={loc.address || ""}
                                              onChange={(v) => updatePickupLocation(index, "address", v)}
                                              placeholder="123 Main St, City, Country"
                                              autoComplete="off"
                                            />
                                          </InlineGrid>
                                          <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
                                            <TextField
                                              label="Preparation time (hours)"
                                              type="number"
                                              min="0"
                                              value={String(loc.leadTimeHours ?? formData.pickup.leadTimeHours ?? 0)}
                                              onChange={(v) => updatePickupLocation(index, "leadTimeHours", parseFloat(v) || 0)}
                                              autoComplete="off"
                                            />
                                            <TextField
                                              label="Pickup instructions"
                                              value={loc.instructions || ""}
                                              onChange={(v) => updatePickupLocation(index, "instructions", v)}
                                              placeholder="e.g. Bring your order confirmation email"
                                              autoComplete="off"
                                            />
                                          </InlineGrid>
                                          <BlockStack gap="200">
                                            <Text variant="headingSm" as="h4">Blackout dates</Text>
                                            <InlineStack gap="200" blockAlign="end">
                                              <div style={{ flex: 1 }}>
                                                <TextField
                                                  label="Add blackout date"
                                                  type="date"
                                                  value={newBlackoutDate}
                                                  onChange={setNewBlackoutDate}
                                                  autoComplete="off"
                                                />
                                              </div>
                                              <Button onClick={() => addPickupBlackoutDate(index)} size="slim">
                                                Add
                                              </Button>
                                            </InlineStack>
                                            <InlineStack gap="200" blockAlign="end">
                                              <div style={{ flex: 1 }}>
                                                <TextField
                                                  label="Range start"
                                                  type="date"
                                                  value={blackoutRangeStart}
                                                  onChange={setBlackoutRangeStart}
                                                  autoComplete="off"
                                                />
                                              </div>
                                              <div style={{ flex: 1 }}>
                                                <TextField
                                                  label="Range end"
                                                  type="date"
                                                  value={blackoutRangeEnd}
                                                  onChange={setBlackoutRangeEnd}
                                                  autoComplete="off"
                                                />
                                              </div>
                                              <Button onClick={() => addPickupBlackoutRange(index)} size="slim">
                                                Add range
                                              </Button>
                                            </InlineStack>
                                            {(loc.blackoutDates || "")
                                              .split(",")
                                              .map((d) => d.trim())
                                              .filter(Boolean).length > 0 ? (
                                              <InlineStack gap="200" wrap>
                                                {(loc.blackoutDates || "")
                                                  .split(",")
                                                  .map((d) => d.trim())
                                                  .filter(Boolean)
                                                  .map((d) => (
                                                    <Tag key={d} onRemove={() => removePickupBlackoutDate(index, d)}>
                                                      {d}
                                                    </Tag>
                                                  ))}
                                              </InlineStack>
                                            ) : (
                                              <Text variant="bodySm" tone="subdued">No blackout dates added.</Text>
                                            )}
                                            <Text variant="bodySm" tone="subdued">
                                              Customers cannot select these dates for pickup.
                                            </Text>
                                          </BlockStack>
                                          <Text variant="headingSm" as="h4">
                                            Pickup time slots
                                          </Text>
                                          <BlockStack gap="300">
                                            {Object.entries(pickupDayLabels).map(([day, label]) => (
                                              <Box key={day} padding="300" background="bg-surface-secondary" borderRadius="200">
                                                <InlineStack gap="400" blockAlign="center" wrap>
                                                  <div style={{ minWidth: "140px" }}>
                                                    <Checkbox
                                                      label={label}
                                                      checked={
                                                        (loc.hours?.[day]?.enabled ??
                                                          DEFAULT_FULFILLMENT.pickup.hours[day].enabled) || false
                                                      }
                                                      onChange={(v) => updatePickupLocationHour(index, day, "enabled", v)}
                                                    />
                                                  </div>
                                                  {(loc.hours?.[day]?.enabled ??
                                                    DEFAULT_FULFILLMENT.pickup.hours[day].enabled) && (
                                                    <InlineStack gap="200" blockAlign="center">
                                                      <div style={{ width: "120px" }}>
                                                        <TextField
                                                          label="Open"
                                                          labelHidden
                                                          type="time"
                                                          value={loc.hours?.[day]?.open || DEFAULT_FULFILLMENT.pickup.hours[day].open}
                                                          onChange={(v) => updatePickupLocationHour(index, day, "open", v)}
                                                          autoComplete="off"
                                                        />
                                                      </div>
                                                      <Text variant="bodySm" tone="subdued">to</Text>
                                                      <div style={{ width: "120px" }}>
                                                        <TextField
                                                          label="Close"
                                                          labelHidden
                                                          type="time"
                                                          value={loc.hours?.[day]?.close || DEFAULT_FULFILLMENT.pickup.hours[day].close}
                                                          onChange={(v) => updatePickupLocationHour(index, day, "close", v)}
                                                          autoComplete="off"
                                                        />
                                                      </div>
                                                    </InlineStack>
                                                  )}
                                                  {!((loc.hours?.[day]?.enabled ??
                                                    DEFAULT_FULFILLMENT.pickup.hours[day].enabled)) && (
                                                    <Text variant="bodySm" tone="subdued">Closed</Text>
                                                  )}
                                                </InlineStack>
                                              </Box>
                                            ))}
                                          </BlockStack>
                                          <InlineStack align="end">
                                            <Button
                                              size="slim"
                                              tone="critical"
                                              variant="tertiary"
                                              onClick={() => removePickupLocation(index)}
                                            >
                                              Remove location
                                            </Button>
                                          </InlineStack>
                                        </BlockStack>
                                      )}
                                    </BlockStack>
                                  </Box>
                                ))}
                              </BlockStack>
                            )}
                          </BlockStack>
                        </Card>
                      </>
                    )}
                  </BlockStack>
                )}

                {/* ── Tab 2: Delivery ── */}
                {selectedTab === 2 && (
                  <BlockStack gap="500">
                    <MethodHeader
                      title="Local Delivery"
                      description="Deliver orders directly to customers in your area"
                      enabled={formData.delivery.enabled}
                      onToggle={() => updateDelivery("enabled", !formData.delivery.enabled)}
                      icon={CartIcon}
                    />

                    {formData.delivery.enabled && (
                      <>
                        <Card>
                          <BlockStack gap="400">
                            <Text variant="headingMd" as="h2">Delivery Zone</Text>
                            <Divider />

                            <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
                              <TextField
                                label="Zone Name"
                                value={formData.delivery.zoneName}
                                onChange={(v) => updateDelivery("zoneName", v)}
                                placeholder="e.g. Downtown, City Center"
                                autoComplete="off"
                              />
                              <TextField
                                label="Delivery Radius"
                                value={formData.delivery.radius}
                                onChange={(v) => updateDelivery("radius", v)}
                                placeholder="e.g. 10 km, 5 miles"
                                autoComplete="off"
                              />
                            </InlineGrid>

                            <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
                              <TextField
                                label="Delivery Fee"
                                type="number"
                                min="0"
                                step="0.01"
                                prefix="$"
                                value={formData.delivery.fee}
                                onChange={(v) => updateDelivery("fee", v)}
                                helpText="Charge for local delivery"
                                autoComplete="off"
                              />
                              <TextField
                                label="Fee Product Variant ID"
                                value={formData.delivery.feeVariantId || ""}
                                onChange={(v) => updateDelivery("feeVariantId", v)}
                                placeholder="e.g. 1234567890"
                                helpText="Variant used to add the delivery fee line item to cart."
                                autoComplete="off"
                              />
                              <TextField
                                label="Minimum Order Amount"
                                type="number"
                                min="0"
                                step="0.01"
                                prefix="$"
                                value={formData.delivery.minOrderAmount}
                                onChange={(v) => updateDelivery("minOrderAmount", v)}
                                helpText="Minimum cart total for delivery. 0 = no minimum."
                                autoComplete="off"
                              />
                            </InlineGrid>

                            <TextField
                              label="Lead Time (days)"
                              type="number"
                              min="0"
                              value={String(formData.delivery.leadTimeDays)}
                              onChange={(v) => updateDelivery("leadTimeDays", parseInt(v) || 0)}
                              helpText="Minimum days before delivery is available"
                              autoComplete="off"
                            />
                          </BlockStack>
                        </Card>

                        <Card>
                          <BlockStack gap="400">
                            <Text variant="headingMd" as="h2">Delivery Days</Text>
                            <Text variant="bodySm" tone="subdued">
                              Select days when local delivery is available
                            </Text>
                            <Divider />
                            <InlineStack gap="200" wrap>
                              {Object.entries(dayLabels).map(([day, label]) => (
                                <DayPill
                                  key={day}
                                  label={label}
                                  active={formData.delivery.workingDays[day]}
                                  onClick={() => toggleDeliveryDay(day)}
                                />
                              ))}
                            </InlineStack>
                          </BlockStack>
                        </Card>

                        <Card>
                          <BlockStack gap="400">
                            <InlineStack gap="300" blockAlign="center">
                              <Icon source={LocationIcon} tone="base" />
                              <BlockStack gap="050">
                                <Text variant="headingMd" as="h2">Delivery restrictions</Text>
                                <Text variant="bodySm" tone="subdued">
                                  Set rule to control where your store can deliver orders.
                                </Text>
                              </BlockStack>
                            </InlineStack>

                            <Box
                              padding="300"
                              background="bg-surface-info"
                              borderRadius="200"
                              style={{ border: "1px solid #cfe7ff" }}
                            >
                              <InlineStack align="space-between" blockAlign="center">
                                <InlineStack gap="200" blockAlign="center">
                                  <Icon source={DeliveryIcon} tone="info" />
                                  <Text variant="bodySm">
                                    {formData.delivery.restrictions.mode === "none"
                                      ? "Customers can schedule without checking their address"
                                      : "Customers must match the delivery rule to schedule"}
                                  </Text>
                                </InlineStack>
                                <Text variant="bodySm" tone="subdued">✕</Text>
                              </InlineStack>
                            </Box>

                            <InlineGrid columns={{ xs: 1, sm: 2, md: 3, lg: 5 }} gap="300">
                              {[
                                {
                                  id: "none",
                                  title: "No validation",
                                  description: "Customers can schedule without checking their address",
                                  disabled: false,
                                },
                                {
                                  id: "zip_postal",
                                  title: "Zip/Postal Code",
                                  description: "Eg. SWA 1AA",
                                  disabled: false,
                                },
                                {
                                  id: "radius",
                                  title: "Customer within maximum radius",
                                  description: "Eg. Within 5 miles",
                                  disabled: false,
                                },
                                {
                                  id: "state_city",
                                  title: "Delivery by state/city",
                                  description: "Eg. USA or Canada",
                                  smart: true,
                                },
                                {
                                  id: "country",
                                  title: "Country",
                                  description: "Eg. USA or Canada",
                                  disabled: false,
                                },
                              ].map((option) => {
                                const isActive = formData.delivery.restrictions.mode === option.id;
                                return (
                                  <Box
                                    key={option.id}
                                    padding="400"
                                    borderWidth="025"
                                    borderRadius="300"
                                    background="bg-surface"
                                    borderColor={isActive ? "border" : "border-subdued"}
                                    onClick={() => updateDeliveryRestriction("mode", option.id)}
                                    style={{
                                      cursor: "pointer",
                                      minHeight: "170px",
                                      border: isActive ? "2px solid #111827" : "1px solid #d1d5db",
                                    }}
                                  >
                                    <BlockStack gap="200">
                                      <InlineStack gap="200" blockAlign="center">
                                        <div
                                          style={{
                                            width: "24px",
                                            height: "24px",
                                            borderRadius: "999px",
                                            border: isActive ? "2px solid #111827" : "1px solid #9ca3af",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            background: "#fff",
                                          }}
                                        >
                                          <div
                                            style={{
                                              width: "10px",
                                              height: "10px",
                                              borderRadius: "999px",
                                              background: isActive ? "#111827" : "transparent",
                                            }}
                                          />
                                        </div>
                                        <Text variant="bodySm" fontWeight="semibold">
                                          {option.title}
                                        </Text>
                                      </InlineStack>
                                      <Text variant="bodySm" tone="subdued">
                                        {option.description}
                                      </Text>
                                      {option.smart && (
                                        <Box
                                          paddingInline="200"
                                          paddingBlock="100"
                                          borderRadius="200"
                                          borderWidth="025"
                                          borderColor="border-subdued"
                                          background="bg-surface"
                                          style={{ width: "fit-content" }}
                                        >
                                          <InlineStack gap="100" blockAlign="center">
                                            <Text variant="bodySm" fontWeight="semibold">
                                              Smart →
                                            </Text>
                                          </InlineStack>
                                        </Box>
                                      )}
                                    </BlockStack>
                                  </Box>
                                );
                              })}
                            </InlineGrid>

                            {formData.delivery.restrictions.mode !== "none" && (
                              <TextField
                                label="Validation details"
                                value={
                                  formData.delivery.restrictions.mode === "zip_postal"
                                    ? formData.delivery.restrictions.zipPostal
                                    : formData.delivery.restrictions.mode === "radius"
                                    ? formData.delivery.restrictions.maxRadius
                                    : formData.delivery.restrictions.mode === "state_city"
                                    ? formData.delivery.restrictions.stateCity
                                    : formData.delivery.restrictions.country
                                }
                                onChange={(v) => {
                                  if (formData.delivery.restrictions.mode === "zip_postal") {
                                    updateDeliveryRestriction("zipPostal", v);
                                  } else if (formData.delivery.restrictions.mode === "radius") {
                                    updateDeliveryRestriction("maxRadius", v);
                                  } else if (formData.delivery.restrictions.mode === "state_city") {
                                    updateDeliveryRestriction("stateCity", v);
                                  } else if (formData.delivery.restrictions.mode === "country") {
                                    updateDeliveryRestriction("country", v);
                                  }
                                }}
                                placeholder={
                                  formData.delivery.restrictions.mode === "zip_postal"
                                    ? "Enter zip/postal codes (comma separated)"
                                    : formData.delivery.restrictions.mode === "radius"
                                    ? "Enter max radius (e.g. 5 miles)"
                                    : formData.delivery.restrictions.mode === "state_city"
                                    ? "Enter states/cities (comma separated)"
                                    : "Enter countries (comma separated)"
                                }
                                autoComplete="off"
                              />
                            )}

                            <Text variant="bodySm" tone="subdued">
                              Note: You only can choose 1 validation mode to apply all delivery rules.
                            </Text>
                          </BlockStack>
                        </Card>
                      </>
                    )}
                  </BlockStack>
                )}

                {/* ── Tab 3: Advanced ── */}
                {selectedTab === 3 && (
                  <BlockStack gap="500">
                    <Card>
                      <BlockStack gap="400">
                        <InlineStack gap="200" blockAlign="center">
                          <Icon source={SettingsIcon} tone="base" />
                          <Text variant="headingMd" as="h2">Product Tag Exclusions</Text>
                        </InlineStack>
                        <Text variant="bodySm" tone="subdued">
                          When a product in the cart has any of these tags, the delivery date picker widget will be hidden.
                          This is useful for digital products, gift cards, or items that don't require delivery scheduling.
                        </Text>
                        <Divider />

                        <InlineStack gap="200" blockAlign="end">
                          <div style={{ flex: 1 }}>
                            <TextField
                              label="Add product tag"
                              value={newTag}
                              onChange={setNewTag}
                              placeholder="e.g. digital, gift-card, no-delivery"
                              autoComplete="off"
                              onKeyPress={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  addTag();
                                }
                              }}
                            />
                          </div>
                          <Button onClick={addTag} disabled={!newTag.trim()}>
                            Add
                          </Button>
                        </InlineStack>

                        {formData.advanced.excludedTags.length > 0 ? (
                          <BlockStack gap="300">
                            <InlineStack align="space-between" blockAlign="center">
                              <Text variant="bodySm" fontWeight="semibold">
                                Excluded tags ({formData.advanced.excludedTags.length})
                              </Text>
                              <Button
                                variant="plain"
                                tone="critical"
                                onClick={() =>
                                  setFormData((p) => ({
                                    ...p,
                                    advanced: { ...p.advanced, excludedTags: [] },
                                  }))
                                }
                                size="micro"
                              >
                                Clear all
                              </Button>
                            </InlineStack>
                            <InlineStack gap="200" wrap>
                              {formData.advanced.excludedTags.map((tag) => (
                                <Tag key={tag} onRemove={() => removeTag(tag)}>
                                  {tag}
                                </Tag>
                              ))}
                            </InlineStack>
                          </BlockStack>
                        ) : (
                          <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                            <Text variant="bodySm" tone="subdued" alignment="center">
                              No excluded tags. The delivery picker will show for all products.
                            </Text>
                          </Box>
                        )}
                      </BlockStack>
                    </Card>

                    <Card>
                      <BlockStack gap="400">
                        <Text variant="headingMd" as="h2">How Tag Exclusions Work</Text>
                        <Divider />
                        <BlockStack gap="200">
                          <InlineStack gap="200" blockAlign="start">
                            <div style={{ minWidth: "20px", color: "#6b7280" }}>1.</div>
                            <Text variant="bodySm">
                              Add product tags above (e.g. "digital", "gift-card")
                            </Text>
                          </InlineStack>
                          <InlineStack gap="200" blockAlign="start">
                            <div style={{ minWidth: "20px", color: "#6b7280" }}>2.</div>
                            <Text variant="bodySm">
                              Tag your products in Shopify admin with the matching tags
                            </Text>
                          </InlineStack>
                          <InlineStack gap="200" blockAlign="start">
                            <div style={{ minWidth: "20px", color: "#6b7280" }}>3.</div>
                            <Text variant="bodySm">
                              When any cart item has an excluded tag, the delivery picker is automatically hidden
                            </Text>
                          </InlineStack>
                        </BlockStack>
                      </BlockStack>
                    </Card>
                  </BlockStack>
                )}
              </Box>
            </Tabs>
          </Card>
        </Layout.Section>

        {/* Bottom Save */}
        <Layout.Section>
          <InlineStack align="end">
            <Button variant="primary" onClick={handleSubmit} loading={isSaving} size="large">
              Save Settings
            </Button>
          </InlineStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
