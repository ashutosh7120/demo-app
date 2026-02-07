export const ORDERS_WITH_DELIVERY_QUERY = `#graphql
  query OrdersWithDelivery($first: Int!) {
    orders(first: $first, sortKey: CREATED_AT, reverse: true, query: "status:open") {
      edges {
        node {
          id
          name
          customer {
            displayName
          }
          noteAttributes {
            name
            value
          }
          lineItems(first: 50) {
            edges {
              node {
                id
                title
                customAttributes {
                  key
                  value
                }
              }
            }
          }
        }
      }
    }
  }
`;

