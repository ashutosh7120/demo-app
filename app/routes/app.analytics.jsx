import { json } from "@remix-run/node";
import { useLoaderData, useFetcher, useSearchParams } from "react-router";
import { useEffect, useMemo } from "react";
import {
  Page,
  Layout,
  Card,
  BlockStack,
  InlineStack,
  InlineGrid,
  Text,
  Select,
  Badge,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { FULFILLMENT_QUERY, DEFAULT_FULFILLMENT } from "../graphql/deliverySettings";

const RANGE_OPTIONS = [
  { label: "Last 7 days", value: "7" },
  { label: "Last 30 days", value: "30" },
  { label: "Last 90 days", value: "90" },
];

function getStartDate(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const loader = async ({ request }) => {
  try {
    const { admin } = await authenticate.admin(request);
    const url = new URL(request.url);
    const range = parseInt(url.searchParams.get("range") || "30", 10);
    const days = Number.isNaN(range) ? 30 : range;
    const selectedLocation = url.searchParams.get("location") || "all";
    const startDate = getStartDate(days);

    let pickupLocations = [];
    try {
      const fulfillmentRes = await admin.graphql(FULFILLMENT_QUERY);
      const fulfillmentJson = await fulfillmentRes.json();
      const metaValue = fulfillmentJson.data?.shop?.metafield?.value;
      let settings = { ...DEFAULT_FULFILLMENT };
      if (metaValue) {
        try {
          const parsed = JSON.parse(metaValue);
          settings = {
            ...DEFAULT_FULFILLMENT,
            ...parsed,
            pickup: {
              ...DEFAULT_FULFILLMENT.pickup,
              ...parsed.pickup,
              locations: parsed.pickup?.locations || DEFAULT_FULFILLMENT.pickup.locations || [],
            },
          };
        } catch {
          // keep defaults
        }
      }
      if (settings.pickup?.locations && settings.pickup.locations.length) {
        pickupLocations = settings.pickup.locations
          .filter((loc) => loc && loc.enabled !== false)
          .map((loc, index) => {
            const name = String(loc.name || "").trim();
            const address = String(loc.address || "").trim();
            return {
              name: name || address || `Pickup location ${index + 1}`,
              address,
            };
          });
      } else if (settings.pickup?.locationName || settings.pickup?.address) {
        pickupLocations = [{
          name: String(settings.pickup.locationName || settings.pickup.address || "Pickup location").trim(),
          address: String(settings.pickup.address || "").trim(),
        }];
      }
    } catch (error) {
      console.error("Analytics pickup locations error:", error);
    }

    if (!pickupLocations.length) {
      try {
        const LOCATIONS_QUERY = `#graphql
          query StoreLocations($first: Int!) {
            locations(first: $first) {
              nodes {
                name
                address {
                  address1
                  address2
                  city
                  province
                  country
                  zip
                }
              }
            }
          }
        `;
        const locRes = await admin.graphql(LOCATIONS_QUERY, { variables: { first: 50 } });
        const locJson = await locRes.json();
        const nodes = locJson.data?.locations?.nodes || [];
        pickupLocations = nodes.map((loc, index) => {
          const addr = loc.address || {};
          const address = [addr.address1, addr.address2, addr.city, addr.province, addr.zip, addr.country]
            .filter(Boolean)
            .join(", ");
          return {
            name: String(loc.name || `Location ${index + 1}`),
            address,
          };
        });
      } catch (error) {
        console.error("Analytics store locations error:", error);
      }
    }

    const ORDERS_QUERY = `#graphql
      query OrdersForAnalytics($first: Int!, $query: String!) {
        orders(first: $first, query: $query) {
          edges {
            node {
              id
              createdAt
              totalPriceSet {
                shopMoney {
                  amount
                  currencyCode
                }
              }
              customAttributes {
                key
                value
              }
            }
          }
        }
      }
    `;

    const query = `status:any created_at:>=${startDate}`;
    const res = await admin.graphql(ORDERS_QUERY, { variables: { first: 100, query } });
    const jsonRes = await res.json();
    let orders = jsonRes.data?.orders?.edges?.map((e) => e.node) || [];

    const pickupFromOrders = new Map();
    for (const order of orders) {
      const attrs = order.customAttributes || [];
      const pickupAttr = attrs.find((a) => a.key === "Pickup Location");
      const name = String(pickupAttr?.value || "").trim();
      if (name) pickupFromOrders.set(name, { name, address: "" });
    }

    if (selectedLocation !== "all") {
      orders = orders.filter((order) => {
        const attrs = order.customAttributes || [];
        const pickupAttr = attrs.find((a) => a.key === "Pickup Location");
        return (pickupAttr?.value || "") === selectedLocation;
      });
    }

    let scheduledOrders = 0;
    let scheduledSales = 0;
    let currency = "USD";
    const methodCounts = {
      shipping: 0,
      local_delivery: 0,
      pickup: 0,
    };

    for (const order of orders) {
      const attrs = order.customAttributes || [];
      const hasDeliveryDate = attrs.some((a) => a.key === "Delivery Date" && a.value);
      if (hasDeliveryDate) {
        scheduledOrders += 1;
        const amount = parseFloat(order.totalPriceSet?.shopMoney?.amount || "0");
        scheduledSales += Number.isNaN(amount) ? 0 : amount;
        currency = order.totalPriceSet?.shopMoney?.currencyCode || currency;
      }
      const methodAttr = attrs.find((a) => a.key === "Fulfillment Method");
      const method = (methodAttr?.value || "").toLowerCase();
      if (method.includes("pickup")) methodCounts.pickup += 1;
      else if (method.includes("local")) methodCounts.local_delivery += 1;
      else if (method.includes("shipping")) methodCounts.shipping += 1;
    }

    const locationsByName = new Map();
    pickupLocations.forEach((loc) => {
      const key = String(loc.name || "").trim();
      if (key) locationsByName.set(key, loc);
    });
    pickupFromOrders.forEach((loc, key) => {
      if (!locationsByName.has(key)) locationsByName.set(key, loc);
    });

    return json({
      range: days,
      currency,
      scheduledOrders,
      scheduledSales,
      methodCounts,
      totalOrders: orders.length,
      lastUpdated: new Date().toISOString(),
      pickupLocations: Array.from(locationsByName.values()),
      selectedLocation,
    });
  } catch (error) {
    console.error("Analytics loader error:", error);
    return json({
      range: 30,
      currency: "USD",
      scheduledOrders: 0,
      scheduledSales: 0,
      methodCounts: { shipping: 0, local_delivery: 0, pickup: 0 },
      totalOrders: 0,
      lastUpdated: new Date().toISOString(),
      pickupLocations: [],
      selectedLocation: "all",
    });
  }
};

export default function AnalyticsDashboard() {
  const data = useLoaderData();
  const fetcher = useFetcher();
  const [searchParams, setSearchParams] = useSearchParams();
  const range = searchParams.get("range") || String(data.range || 30);
  const location = searchParams.get("location") || data.selectedLocation || "all";

  useEffect(() => {
    const id = setInterval(() => {
      fetcher.load(`/app/analytics?range=${range}&location=${encodeURIComponent(location)}`);
    }, 30000);
    return () => clearInterval(id);
  }, [fetcher, range, location]);

  const metrics = fetcher.data || data;
  const totalScheduled = metrics.scheduledOrders || 0;
  const totalOrders = metrics.totalOrders || 0;
  const currency = metrics.currency || "USD";
  const scheduledSales = metrics.scheduledSales || 0;

  const shippingPct = totalScheduled ? Math.round((metrics.methodCounts.shipping / totalScheduled) * 100) : 0;
  const localPct = totalScheduled ? Math.round((metrics.methodCounts.local_delivery / totalScheduled) * 100) : 0;
  const pickupPct = totalScheduled ? Math.round((metrics.methodCounts.pickup / totalScheduled) * 100) : 0;

  const locations = metrics.pickupLocations || data.pickupLocations || [];
  const locationOptions = [
    { label: "All locations", value: "all" },
    ...locations.map((loc, index) => {
      const name = loc.name || `Pickup location ${index + 1}`;
      return {
        label: loc.address ? `${name} — ${loc.address}` : name,
        value: name,
      };
    }),
  ];

  return (
    <Page
      title="Analytics"
      subtitle="Real-time delivery scheduling insights"
    >
      <Layout>
        <Layout.Section>
          <InlineStack align="space-between" blockAlign="center">
            <Text variant="bodySm" tone="subdued">
              Updated just now
            </Text>
            <InlineStack gap="200">
              <Select
                label="Date range"
                labelHidden
                options={RANGE_OPTIONS}
                value={range}
                onChange={(v) => {
                  setSearchParams({ range: v, location });
                  fetcher.load(`/app/analytics?range=${v}&location=${encodeURIComponent(location)}`);
                }}
              />
              <Select
                label="Location"
                labelHidden
                options={locationOptions}
                value={location}
                onChange={(v) => {
                  setSearchParams({ range, location: v });
                  fetcher.load(`/app/analytics?range=${range}&location=${encodeURIComponent(v)}`);
                }}
              />
            </InlineStack>
          </InlineStack>
        </Layout.Section>

        <Layout.Section>
          <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
            <Card>
              <BlockStack gap="200">
                <InlineStack align="space-between" blockAlign="center">
                  <Text variant="bodySm" tone="subdued">Sales scheduled through DatePicker</Text>
                  <Badge tone="info">Live</Badge>
                </InlineStack>
                <Text variant="headingLg">{scheduledSales.toFixed(2)} {currency}</Text>
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="200">
                <InlineStack align="space-between" blockAlign="center">
                  <Text variant="bodySm" tone="subdued">Total orders scheduled through DatePicker</Text>
                  <Badge tone="info">Live</Badge>
                </InlineStack>
                <Text variant="headingLg">{totalScheduled} orders</Text>
              </BlockStack>
            </Card>
          </InlineGrid>
        </Layout.Section>

        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <Text variant="headingMd">Order overview</Text>
              <InlineGrid columns={{ xs: 1, md: 3 }} gap="400">
                <Card>
                  <BlockStack gap="200">
                    <Text variant="bodySm" tone="subdued">Shipping</Text>
                    <InlineStack gap="200" blockAlign="center">
                      <Text variant="headingLg">{metrics.methodCounts.shipping}</Text>
                      <Text variant="bodySm" tone="subdued">{shippingPct}%</Text>
                    </InlineStack>
                    <Text variant="bodySm" tone="subdued">Scheduled orders</Text>
                  </BlockStack>
                </Card>
                <Card>
                  <BlockStack gap="200">
                    <Text variant="bodySm" tone="subdued">Local delivery</Text>
                    <InlineStack gap="200" blockAlign="center">
                      <Text variant="headingLg">{metrics.methodCounts.local_delivery}</Text>
                      <Text variant="bodySm" tone="subdued">{localPct}%</Text>
                    </InlineStack>
                    <Text variant="bodySm" tone="subdued">Scheduled orders</Text>
                  </BlockStack>
                </Card>
                <Card>
                  <BlockStack gap="200">
                    <Text variant="bodySm" tone="subdued">Store pickup</Text>
                    <InlineStack gap="200" blockAlign="center">
                      <Text variant="headingLg">{metrics.methodCounts.pickup}</Text>
                      <Text variant="bodySm" tone="subdued">{pickupPct}%</Text>
                    </InlineStack>
                    <Text variant="bodySm" tone="subdued">Scheduled orders</Text>
                  </BlockStack>
                </Card>
              </InlineGrid>
              <Text variant="bodySm" tone="subdued">
                Total orders in range: {totalOrders}
              </Text>
            </BlockStack>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
