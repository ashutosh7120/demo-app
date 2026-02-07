import { json } from "@remix-run/node";
import { useLoaderData, Form, useFetcher } from "react-router";
import { useState, useEffect } from "react";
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
  Tag,
  Select,
  Tooltip,
} from "@shopify/polaris";
import {
  CalendarIcon,
  ClockIcon,
  ColorIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DeliveryIcon,
  SettingsIcon,
  StatusActiveIcon,
  AlertCircleIcon,
} from "@shopify/polaris-icons";
import { authenticate } from "../shopify.server";
import { boundary } from "@shopify/shopify-app-react-router/server";

/* ── Compact Blackout Calendar ─────────────────────────────── */
function BlackoutCalendar({ selectedDates, onDatesChange }) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [rangeStart, setRangeStart] = useState(null);

  const pad = (n) => String(n).padStart(2, "0");
  const toDateStr = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const selectedSet = new Set(selectedDates);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const monthLabel = new Date(viewYear, viewMonth).toLocaleString("default", {
    month: "long",
    year: "numeric",
  });

  const prevMonth = () => {
    setViewMonth((m) => {
      if (m === 0) { setViewYear((y) => y - 1); return 11; }
      return m - 1;
    });
  };
  const nextMonth = () => {
    setViewMonth((m) => {
      if (m === 11) { setViewYear((y) => y + 1); return 0; }
      return m + 1;
    });
  };

  const handleDayClick = (dayNum) => {
    const dateStr = toDateStr(viewYear, viewMonth, dayNum);
    if (rangeStart) {
      const start = new Date(rangeStart + "T00:00:00");
      const end = new Date(dateStr + "T00:00:00");
      const from = start < end ? start : end;
      const to = start < end ? end : start;
      const newDates = new Set(selectedDates);
      const cursor = new Date(from);
      while (cursor <= to) {
        newDates.add(toDateStr(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()));
        cursor.setDate(cursor.getDate() + 1);
      }
      onDatesChange([...newDates].sort());
      setRangeStart(null);
      return;
    }
    if (selectedSet.has(dateStr)) {
      onDatesChange(selectedDates.filter((d) => d !== dateStr));
    } else {
      onDatesChange([...selectedDates, dateStr].sort());
    }
  };

  const weekDays = ["S", "M", "T", "W", "T", "F", "S"];
  const todayStr = toDateStr(today.getFullYear(), today.getMonth(), today.getDate());
  const cells = [];

  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push(<div key={`e${i}`} />);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = toDateStr(viewYear, viewMonth, d);
    const isSelected = selectedSet.has(dateStr);
    const isToday = dateStr === todayStr;
    const isPast = dateStr < todayStr;
    const isRangeStart = rangeStart === dateStr;

    let bg = "transparent";
    let border = "1px solid transparent";
    let color = "#202223";
    let fw = "500";

    if (isSelected) { bg = "#fee2e2"; border = "1px solid #dc2626"; color = "#991b1b"; fw = "700"; }
    else if (isRangeStart) { bg = "#dbeafe"; border = "1px solid #2563eb"; fw = "700"; }
    else if (isToday) { border = "1px solid #2563eb"; fw = "700"; }
    if (isPast && !isSelected) { color = "#d1d5db"; }

    cells.push(
      <button
        key={d}
        type="button"
        onClick={() => handleDayClick(d)}
        onContextMenu={(e) => { e.preventDefault(); setRangeStart(dateStr); }}
        style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          width: "28px", height: "28px", borderRadius: "6px",
          border, background: bg, color, fontWeight: fw,
          fontSize: "11px", cursor: "pointer", padding: 0,
          transition: "all 0.1s",
        }}
      >
        {d}
      </button>,
    );
  }

  return (
    <BlockStack gap="300">
      <InlineStack align="space-between" blockAlign="center">
        <Button icon={ChevronLeftIcon} onClick={prevMonth} variant="plain" size="micro" accessibilityLabel="Previous" />
        <Text variant="bodySm" fontWeight="semibold">{monthLabel}</Text>
        <Button icon={ChevronRightIcon} onClick={nextMonth} variant="plain" size="micro" accessibilityLabel="Next" />
      </InlineStack>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 28px)", gap: "3px", justifyContent: "center" }}>
        {weekDays.map((wd, i) => (
          <div key={i} style={{ textAlign: "center", fontSize: "10px", fontWeight: "600", color: "#9ca3af", lineHeight: "28px" }}>
            {wd}
          </div>
        ))}
        {cells}
      </div>

      {rangeStart && (
        <Banner tone="info" onDismiss={() => setRangeStart(null)}>
          <Text variant="bodySm">Click another date to block range from <strong>{rangeStart}</strong></Text>
        </Banner>
      )}

      {!rangeStart && (
        <Text variant="bodySm" tone="subdued">
          Click to toggle. Right-click to start range.
        </Text>
      )}

      {selectedDates.length > 0 && (
        <BlockStack gap="200">
          <InlineStack align="space-between" blockAlign="center">
            <Text variant="bodySm" fontWeight="semibold">
              Blocked ({selectedDates.length})
            </Text>
            <Button variant="plain" tone="critical" onClick={() => { onDatesChange([]); setRangeStart(null); }} size="micro">
              Clear all
            </Button>
          </InlineStack>
          <div style={{ maxHeight: "80px", overflowY: "auto" }}>
            <InlineStack gap="100" wrap>
              {selectedDates.map((d) => (
                <Tag key={d} onRemove={() => onDatesChange(selectedDates.filter((x) => x !== d))}>
                  {d}
                </Tag>
              ))}
            </InlineStack>
          </div>
        </BlockStack>
      )}
    </BlockStack>
  );
}
/* ── End Calendar ──────────────────────────────────────────── */

const DEFAULT_SETTINGS = {
  workingDays: {
    monday: true, tuesday: true, wednesday: true, thursday: true,
    friday: true, saturday: false, sunday: false,
  },
  blackoutDates: [],
  cutoffHour: 14,
  leadTime: 1,
  labelText: "Select your delivery date",
  accentColor: "#008060",
  timeSlots: [],
  maxOrdersPerDay: 0,
};

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => ({
  label: `${String(i).padStart(2, "0")}:00 ${i < 12 ? "AM" : "PM"}`,
  value: String(i),
}));

export const loader = async ({ request }) => {
  try {
    const { admin, session } = await authenticate.admin(request);
    const shop = session?.shop;

    let settings = { ...DEFAULT_SETTINGS };

    try {
      const METAFIELD_QUERY = `#graphql
        query GetShopMetafield {
          shop {
            metafield(namespace: "delivery_app", key: "settings") {
              value
            }
          }
        }
      `;
      const res = await admin.graphql(METAFIELD_QUERY);
      const jsonRes = await res.json();

      if (!jsonRes.errors) {
        const metafieldValue = jsonRes.data?.shop?.metafield?.value;
        if (metafieldValue) {
          try {
            settings = { ...DEFAULT_SETTINGS, ...JSON.parse(metafieldValue) };
          } catch (parseError) {
            console.error("Failed to parse metafield:", parseError);
          }
        }
      }
    } catch (graphqlError) {
      console.error("Error fetching metafield:", graphqlError);
    }

    return json({ settings, shop }, { status: 200 });
  } catch (error) {
    console.error("Loader error:", error);
    return json({ settings: { ...DEFAULT_SETTINGS }, shop: null }, { status: 200 });
  }
};

export const action = async ({ request }) => {
  if (request.method !== "POST") return null;

  try {
    const { admin } = await authenticate.admin(request);
    const formData = await request.formData();

    const settings = {
      workingDays: JSON.parse(formData.get("workingDaysJson") || "{}"),
      blackoutDates: JSON.parse(formData.get("blackoutDatesJson") || "[]"),
      cutoffHour: parseInt(formData.get("cutoffHour") || "14"),
      leadTime: parseInt(formData.get("leadTime") || "1"),
      labelText: formData.get("labelText") || "Select your delivery date",
      accentColor: formData.get("accentColor") || "#008060",
      timeSlots: JSON.parse(formData.get("timeSlotsJson") || "[]"),
      maxOrdersPerDay: parseInt(formData.get("maxOrdersPerDay") || "0"),
    };

    const SHOP_QUERY = `#graphql
      query GetShop { shop { id } }
    `;
    const shopRes = await admin.graphql(SHOP_QUERY);
    const shopData = await shopRes.json();
    const shopId = shopData.data?.shop?.id;

    if (!shopId) {
      return json({ error: "Failed to get shop information" }, { status: 500 });
    }

    const METAFIELD_MUTATION = `#graphql
      mutation SetShopMetafield($namespace: String!, $key: String!, $value: String!, $type: String!, $ownerId: ID!) {
        metafieldsSet(metafields: [{ ownerId: $ownerId, namespace: $namespace, key: $key, value: $value, type: $type }]) {
          metafields { id namespace key value }
          userErrors { field message }
        }
      }
    `;

    const res = await admin.graphql(METAFIELD_MUTATION, {
      variables: {
        ownerId: shopId, namespace: "delivery_app",
        key: "settings", value: JSON.stringify(settings), type: "json",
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
    console.error("Action error:", error);
    return json({ error: "An error occurred while saving settings", details: error.message }, { status: 500 });
  }
};

export default function AdminDashboard() {
  const loaderData = useLoaderData();
  const fetcher = useFetcher();
  const [formData, setFormData] = useState(loaderData?.settings || DEFAULT_SETTINGS);
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    if (loaderData?.settings) setFormData({ ...DEFAULT_SETTINGS, ...loaderData.settings });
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

  const handleDayChange = (day) => {
    setFormData((prev) => ({
      ...prev,
      workingDays: { ...prev.workingDays, [day]: !prev.workingDays[day] },
    }));
  };

  const handleSubmit = (e) => {
    if (e?.preventDefault) e.preventDefault();
    const fd = new FormData();
    fd.append("workingDaysJson", JSON.stringify(formData.workingDays));
    fd.append("blackoutDatesJson", JSON.stringify(formData.blackoutDates));
    fd.append("cutoffHour", String(formData.cutoffHour));
    fd.append("leadTime", String(formData.leadTime));
    fd.append("labelText", formData.labelText);
    fd.append("accentColor", formData.accentColor);
    fd.append("timeSlotsJson", JSON.stringify(formData.timeSlots || []));
    fd.append("maxOrdersPerDay", String(formData.maxOrdersPerDay || 0));
    fetcher.submit(fd, { method: "POST" });
  };

  const addTimeSlot = () => {
    setFormData((prev) => ({
      ...prev,
      timeSlots: [...(prev.timeSlots || []), { from: "09:00", to: "17:00", label: "" }],
    }));
  };

  const updateTimeSlot = (index, field, value) => {
    setFormData((prev) => {
      const slots = [...(prev.timeSlots || [])];
      slots[index] = { ...slots[index], [field]: value };
      return { ...prev, timeSlots: slots };
    });
  };

  const removeTimeSlot = (index) => {
    setFormData((prev) => ({
      ...prev,
      timeSlots: (prev.timeSlots || []).filter((_, i) => i !== index),
    }));
  };

  const dayLabels = {
    monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu",
    friday: "Fri", saturday: "Sat", sunday: "Sun",
  };

  const activeDays = Object.values(formData.workingDays).filter(Boolean).length;
  const blockedDates = formData.blackoutDates?.length || 0;
  const timeSlotCount = formData.timeSlots?.length || 0;

  return (
    <Page
      title="Delivery Date Picker"
      subtitle="Configure delivery scheduling for your store"
      primaryAction={{
        content: "Save Settings",
        onAction: handleSubmit,
        loading: isSaving,
      }}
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
                Your settings are now live on your storefront.
              </Banner>
            )}
          </BlockStack>
        </Layout.Section>

        {/* Status Overview */}
        <Layout.Section>
          <InlineGrid columns={{ xs: 1, sm: 2, md: 4 }} gap="400">
            <Card>
              <BlockStack gap="200">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={CalendarIcon} tone="base" />
                  <Text variant="bodySm" tone="subdued">Working Days</Text>
                </InlineStack>
                <Text variant="headingLg" as="p">{activeDays}/7</Text>
                <Badge tone={activeDays > 0 ? "success" : "critical"}>
                  {activeDays > 0 ? "Active" : "None set"}
                </Badge>
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="200">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={AlertCircleIcon} tone="base" />
                  <Text variant="bodySm" tone="subdued">Blackout Dates</Text>
                </InlineStack>
                <Text variant="headingLg" as="p">{blockedDates}</Text>
                <Badge tone={blockedDates > 0 ? "warning" : "info"}>
                  {blockedDates > 0 ? `${blockedDates} blocked` : "None"}
                </Badge>
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="200">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={ClockIcon} tone="base" />
                  <Text variant="bodySm" tone="subdued">Lead Time</Text>
                </InlineStack>
                <Text variant="headingLg" as="p">{formData.leadTime}d</Text>
                <Badge tone="info">
                  Cutoff {String(formData.cutoffHour).padStart(2, "0")}:00
                </Badge>
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="200">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={DeliveryIcon} tone="base" />
                  <Text variant="bodySm" tone="subdued">Time Slots</Text>
                </InlineStack>
                <Text variant="headingLg" as="p">{timeSlotCount}</Text>
                <Badge tone={timeSlotCount > 0 ? "success" : "info"}>
                  {timeSlotCount > 0 ? "Configured" : "Open"}
                </Badge>
              </BlockStack>
            </Card>
          </InlineGrid>
        </Layout.Section>

        {/* Main Content + Sidebar */}
        <Layout.Section>
          <form onSubmit={(e) => e.preventDefault()}>
            <BlockStack gap="500">

              {/* Working Days */}
              <Card>
                <BlockStack gap="400">
                  <InlineStack align="space-between" blockAlign="center">
                    <InlineStack gap="200" blockAlign="center">
                      <Icon source={CalendarIcon} tone="base" />
                      <Text variant="headingMd" as="h2">Working Days</Text>
                    </InlineStack>
                    <Badge tone="info">{activeDays} active</Badge>
                  </InlineStack>
                  <Text variant="bodySm" tone="subdued">
                    Select days when delivery is available. Customers cannot choose disabled days.
                  </Text>
                  <Divider />
                  <InlineStack gap="200" wrap>
                    {Object.entries(dayLabels).map(([day, label]) => (
                      <Tooltip key={day} content={formData.workingDays[day] ? "Click to disable" : "Click to enable"}>
                        <button
                          type="button"
                          onClick={() => handleDayChange(day)}
                          style={{
                            padding: "8px 16px",
                            borderRadius: "8px",
                            border: formData.workingDays[day] ? "2px solid #16a34a" : "1px solid #d1d5db",
                            background: formData.workingDays[day] ? "#f0fdf4" : "#fff",
                            color: formData.workingDays[day] ? "#15803d" : "#9ca3af",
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
                    ))}
                  </InlineStack>
                </BlockStack>
              </Card>

              {/* Time Settings + Blackout in 2-column layout */}
              <InlineGrid columns={{ xs: 1, md: 2 }} gap="500">
                {/* Time Settings */}
                <Card>
                  <BlockStack gap="400">
                    <InlineStack gap="200" blockAlign="center">
                      <Icon source={ClockIcon} tone="base" />
                      <Text variant="headingMd" as="h2">Time Settings</Text>
                    </InlineStack>
                    <Text variant="bodySm" tone="subdued">
                      Set lead time and same-day cutoff
                    </Text>
                    <Divider />
                    <TextField
                      label="Lead Time (days)"
                      type="number"
                      min="0"
                      max="30"
                      value={String(formData.leadTime)}
                      onChange={(v) => setFormData((p) => ({ ...p, leadTime: parseInt(v) || 0 }))}
                      helpText="Minimum days before first available date"
                      autoComplete="off"
                    />
                    <Select
                      label="Same-day Cutoff Hour"
                      options={HOUR_OPTIONS}
                      value={String(formData.cutoffHour)}
                      onChange={(v) => setFormData((p) => ({ ...p, cutoffHour: parseInt(v) }))}
                      helpText="Orders after this hour skip to next day"
                    />
                    <Divider />
                    <TextField
                      label="Max Orders Per Day"
                      type="number"
                      min="0"
                      value={String(formData.maxOrdersPerDay || 0)}
                      onChange={(v) => setFormData((p) => ({ ...p, maxOrdersPerDay: parseInt(v) || 0 }))}
                      helpText="0 = unlimited. Limits how many orders per delivery date."
                      autoComplete="off"
                    />
                  </BlockStack>
                </Card>

                {/* Blackout Dates */}
                <Card>
                  <BlockStack gap="400">
                    <InlineStack align="space-between" blockAlign="center">
                      <InlineStack gap="200" blockAlign="center">
                        <Icon source={AlertCircleIcon} tone="base" />
                        <Text variant="headingMd" as="h2">Blackout Dates</Text>
                      </InlineStack>
                      {blockedDates > 0 && (
                        <Badge tone="warning">{blockedDates}</Badge>
                      )}
                    </InlineStack>
                    <Text variant="bodySm" tone="subdued">
                      Block holidays, maintenance days, etc.
                    </Text>
                    <Divider />
                    <BlackoutCalendar
                      selectedDates={formData.blackoutDates || []}
                      onDatesChange={(dates) => setFormData((p) => ({ ...p, blackoutDates: dates }))}
                    />
                  </BlockStack>
                </Card>
              </InlineGrid>

              {/* Delivery Time Slots */}
              <Card>
                <BlockStack gap="400">
                  <InlineStack align="space-between" blockAlign="center">
                    <InlineStack gap="200" blockAlign="center">
                      <Icon source={DeliveryIcon} tone="base" />
                      <Text variant="headingMd" as="h2">Delivery Time Slots</Text>
                    </InlineStack>
                    <Button onClick={addTimeSlot} size="micro">
                      Add slot
                    </Button>
                  </InlineStack>
                  <Text variant="bodySm" tone="subdued">
                    Define specific time windows customers can choose. If none are added, customers pick any time.
                  </Text>
                  <Divider />

                  {(!formData.timeSlots || formData.timeSlots.length === 0) ? (
                    <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                      <BlockStack gap="200" inlineAlign="center">
                        <Text variant="bodySm" tone="subdued" alignment="center">
                          No time slots configured. Customers will select any time.
                        </Text>
                        <Button onClick={addTimeSlot} size="slim">
                          Add your first time slot
                        </Button>
                      </BlockStack>
                    </Box>
                  ) : (
                    <BlockStack gap="300">
                      {formData.timeSlots.map((slot, i) => (
                        <Box key={i} padding="300" background="bg-surface-secondary" borderRadius="200">
                          <InlineStack gap="300" blockAlign="end" wrap>
                            <Box minWidth="140px">
                              <TextField
                                label="From"
                                type="time"
                                value={slot.from}
                                onChange={(v) => updateTimeSlot(i, "from", v)}
                                autoComplete="off"
                              />
                            </Box>
                            <Box minWidth="140px">
                              <TextField
                                label="To"
                                type="time"
                                value={slot.to}
                                onChange={(v) => updateTimeSlot(i, "to", v)}
                                autoComplete="off"
                              />
                            </Box>
                            <Box minWidth="160px">
                              <TextField
                                label="Label (optional)"
                                value={slot.label || ""}
                                onChange={(v) => updateTimeSlot(i, "label", v)}
                                placeholder="e.g. Morning"
                                autoComplete="off"
                              />
                            </Box>
                            <Button tone="critical" onClick={() => removeTimeSlot(i)} size="slim">
                              Remove
                            </Button>
                          </InlineStack>
                        </Box>
                      ))}
                    </BlockStack>
                  )}
                </BlockStack>
              </Card>

              {/* Widget Appearance */}
              <Card>
                <BlockStack gap="400">
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={ColorIcon} tone="base" />
                    <Text variant="headingMd" as="h2">Widget Appearance</Text>
                  </InlineStack>
                  <Text variant="bodySm" tone="subdued">
                    Customize how the delivery picker looks on your storefront
                  </Text>
                  <Divider />

                  <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
                    <TextField
                      label="Widget Heading"
                      value={formData.labelText}
                      onChange={(v) => setFormData((p) => ({ ...p, labelText: v }))}
                      placeholder="Pick a delivery date that works best for you"
                      helpText="Displayed above the date picker"
                      autoComplete="off"
                    />
                    <BlockStack gap="200">
                      <Text variant="bodySm" fontWeight="semibold">Accent Color</Text>
                      <InlineStack gap="300" blockAlign="center">
                        <input
                          type="color"
                          value={formData.accentColor}
                          onChange={(e) => setFormData((p) => ({ ...p, accentColor: e.target.value }))}
                          style={{
                            width: "44px", height: "36px",
                            border: "1px solid #d1d5db", borderRadius: "8px",
                            cursor: "pointer", padding: "2px",
                          }}
                        />
                        <div style={{ maxWidth: "120px" }}>
                          <TextField
                            value={formData.accentColor}
                            onChange={(v) => setFormData((p) => ({ ...p, accentColor: v }))}
                            autoComplete="off"
                          />
                        </div>
                      </InlineStack>
                      <Text variant="bodySm" tone="subdued">
                        Focus ring and selected state color
                      </Text>
                    </BlockStack>
                  </InlineGrid>

                  {/* Live preview */}
                  <Divider />
                  <Text variant="bodySm" fontWeight="semibold">Preview</Text>
                  <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                    <BlockStack gap="300">
                      <Text variant="bodyMd" fontWeight="bold">
                        {formData.labelText || "Select your delivery date"}
                      </Text>
                      <div style={{
                        display: "inline-flex", flexDirection: "column", alignItems: "center",
                        gap: "4px", border: "1px solid #d1d5db", borderRadius: "8px",
                        padding: "12px 16px", width: "80px",
                      }}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16v-2"/>
                          <polyline points="3.29 7 12 12 20.71 7"/>
                          <line x1="12" y1="22" x2="12" y2="12"/>
                        </svg>
                        <span style={{ fontSize: "11px", fontWeight: "600" }}>Shipping</span>
                      </div>
                      <InlineGrid columns={2} gap="200">
                        <div style={{
                          padding: "10px 12px", border: "1px solid #d1d5db", borderRadius: "6px",
                          fontSize: "13px", color: "#9ca3af",
                        }}>
                          Shipping date
                        </div>
                        <div style={{
                          padding: "10px 12px", border: "1px solid #d1d5db", borderRadius: "6px",
                          fontSize: "13px", color: "#9ca3af",
                        }}>
                          Shipping time
                        </div>
                      </InlineGrid>
                    </BlockStack>
                  </Box>
                </BlockStack>
              </Card>

              {/* Bottom Save */}
              <InlineStack align="end">
                <Button variant="primary" onClick={handleSubmit} loading={isSaving} size="large">
                  Save Settings
                </Button>
              </InlineStack>

            </BlockStack>
          </form>
        </Layout.Section>

        {/* Sidebar */}
        <Layout.Section variant="oneThird">
          <BlockStack gap="500">
            {/* Setup Guide */}
            <Card>
              <BlockStack gap="300">
                <InlineStack gap="200" blockAlign="center">
                  <Icon source={SettingsIcon} tone="base" />
                  <Text variant="headingMd" as="h2">Setup Guide</Text>
                </InlineStack>
                <Divider />
                <BlockStack gap="200">
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={StatusActiveIcon} tone="success" />
                    <Text variant="bodySm">Configure working days</Text>
                  </InlineStack>
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={StatusActiveIcon} tone={formData.leadTime > 0 ? "success" : "subdued"} />
                    <Text variant="bodySm">Set lead time & cutoff</Text>
                  </InlineStack>
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={StatusActiveIcon} tone={blockedDates > 0 ? "success" : "subdued"} />
                    <Text variant="bodySm">Add blackout dates</Text>
                  </InlineStack>
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={StatusActiveIcon} tone={timeSlotCount > 0 ? "success" : "subdued"} />
                    <Text variant="bodySm">Configure time slots</Text>
                  </InlineStack>
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={StatusActiveIcon} tone="subdued" />
                    <Text variant="bodySm">Enable in Theme Editor</Text>
                  </InlineStack>
                </BlockStack>
              </BlockStack>
            </Card>

            {/* How it works */}
            <Card>
              <BlockStack gap="300">
                <Text variant="headingMd" as="h2">How It Works</Text>
                <Divider />
                <BlockStack gap="200">
                  <Text variant="bodySm">
                    <strong>Cart Drawer:</strong> Enable the "Delivery Picker" app embed in your theme's App Embeds section.
                  </Text>
                  <Text variant="bodySm">
                    <strong>Product Page:</strong> Add the "Delivery Date Picker" block to your product template.
                  </Text>
                  <Text variant="bodySm">
                    <strong>Validation:</strong> Customers can only select valid dates based on your rules.
                  </Text>
                  <Text variant="bodySm">
                    <strong>Data:</strong> Selections are saved as cart attributes visible in orders.
                  </Text>
                </BlockStack>
              </BlockStack>
            </Card>

            {/* Quick stats */}
            <Card>
              <BlockStack gap="300">
                <Text variant="headingMd" as="h2">Configuration Summary</Text>
                <Divider />
                <BlockStack gap="100">
                  <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued">Active days</Text>
                    <Text variant="bodySm" fontWeight="semibold">{activeDays}</Text>
                  </InlineStack>
                  <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued">Lead time</Text>
                    <Text variant="bodySm" fontWeight="semibold">{formData.leadTime} day{formData.leadTime !== 1 ? 's' : ''}</Text>
                  </InlineStack>
                  <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued">Cutoff</Text>
                    <Text variant="bodySm" fontWeight="semibold">{String(formData.cutoffHour).padStart(2, "0")}:00</Text>
                  </InlineStack>
                  <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued">Blocked dates</Text>
                    <Text variant="bodySm" fontWeight="semibold">{blockedDates}</Text>
                  </InlineStack>
                  <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued">Time slots</Text>
                    <Text variant="bodySm" fontWeight="semibold">{timeSlotCount || "Open"}</Text>
                  </InlineStack>
                  <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued">Max orders/day</Text>
                    <Text variant="bodySm" fontWeight="semibold">{formData.maxOrdersPerDay || "Unlimited"}</Text>
                  </InlineStack>
                </BlockStack>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}

export const ErrorBoundary = boundary.error;
