import { json } from "@remix-run/node";
import { useLoaderData } from "react-router";
import { useMemo, useState } from "react";
import {
  Page,
  Layout,
  Card,
  BlockStack,
  Select,
  IndexTable,
  Text,
  Badge,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
  try {
    const { admin } = await authenticate.admin(request);

    // GraphQL query to fetch orders with custom attributes (delivery info)
    const ORDERS_QUERY = `#graphql
      query GetOrdersWithDelivery($first: Int!) {
        orders(first: $first, query: "status:any") {
          edges {
            node {
              id
              name
              createdAt
              customer {
                displayName
                email
              }
              lineItems(first: 100) {
                edges {
                  node {
                    id
                    title
                    quantity
                    customAttributes {
                      key
                      value
                    }
                  }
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

    const res = await admin.graphql(ORDERS_QUERY, {
      variables: { first: 50 },
    });

    const jsonRes = await res.json();
    
    if (jsonRes.errors) {
      console.warn("GraphQL errors:", jsonRes.errors);
      return json({ orders: [] });
    }

    const orders = jsonRes.data?.orders?.edges?.map((e) => e.node) || [];

    // Parse delivery info from orders
    const deliveryOrders = [];

    for (const order of orders) {
      // First try custom attributes (line item level)
      for (const lineEdge of order.lineItems?.edges || []) {
        const lineItem = lineEdge.node;
        let deliveryDate = null;
        let deliveryTime = null;

        // Check line item custom attributes
        for (const attr of lineItem.customAttributes || []) {
          if (attr.key === "Delivery Date") deliveryDate = attr.value;
          if (attr.key === "Delivery Time") deliveryTime = attr.value;
        }

        // If not found in line item, check order-level custom attributes
        if (!deliveryDate) {
          for (const attr of order.customAttributes || []) {
            if (attr.key === "Delivery Date") deliveryDate = attr.value;
            if (attr.key === "Delivery Time") deliveryTime = attr.value;
          }
        }

        if (deliveryDate) {
          deliveryOrders.push({
            id: order.id,
            orderName: order.name,
            customerName: order.customer?.displayName || "Guest",
            deliveryDate,
            deliveryTime: deliveryTime || "Not specified",
            createdAt: order.createdAt,
          });
        }
      }
    }

    return json({
      orders: deliveryOrders,
    });
  } catch (error) {
    console.error("Loader error:", error);
    return json({ orders: [] });
  }
};

export default function CalendarPage() {
  const { orders } = useLoaderData();
  const [selectedDate, setSelectedDate] = useState(null);

  // Group orders by delivery date
  const groupedByDate = useMemo(() => {
    const groups = {};
    for (const order of orders) {
      if (!groups[order.deliveryDate]) {
        groups[order.deliveryDate] = [];
      }
      groups[order.deliveryDate].push(order);
    }
    return groups;
  }, [orders]);

  const dates = Object.keys(groupedByDate).sort();
  const displayDate = selectedDate || (dates.length > 0 ? dates[0] : null);
  const ordersForDate = displayDate ? groupedByDate[displayDate] : [];

  const rows = ordersForDate.map((order, index) => (
    <IndexTable.Row id={order.id} key={index} position={index}>
      <IndexTable.Cell>{order.orderName}</IndexTable.Cell>
      <IndexTable.Cell>{order.customerName}</IndexTable.Cell>
      <IndexTable.Cell>{displayDate}</IndexTable.Cell>
      <IndexTable.Cell>{order.deliveryTime}</IndexTable.Cell>
      <IndexTable.Cell>
        <Badge>{ordersForDate.length}</Badge>
      </IndexTable.Cell>
    </IndexTable.Row>
  ));

  return (
    <Page title="Delivery Calendar">
      <Layout>
        <Layout.Section>
          <BlockStack gap="400">
            {dates.length > 0 ? (
              <>
                <Card sectioned>
                  <Select
                    label="Select Delivery Date"
                    options={dates.map((date) => ({
                      label: formatDateLabel(date),
                      value: date,
                    }))}
                    value={displayDate}
                    onChange={setSelectedDate}
                  />
                </Card>

                <Card>
                  <IndexTable
                    resourceName={{ singular: "order", plural: "orders" }}
                    itemCount={ordersForDate.length}
                    headings={[
                      { title: "Order" },
                      { title: "Customer" },
                      { title: "Delivery Date" },
                      { title: "Delivery Time" },
                      { title: "Orders" },
                    ]}
                    rows={rows}
                  />
                </Card>
              </>
            ) : (
              <Card sectioned>
                <Text>No orders with delivery dates found.</Text>
              </Card>
            )}
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}

function formatDateLabel(dateStr) {
  const date = new Date(dateStr + "T00:00:00");
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

