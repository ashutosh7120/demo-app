/**
 * Cart Utilities for Delivery Date & Time
 * Handles applying delivery date/time to cart items and attributes
 */

/**
 * Apply delivery date and time to all cart line items
 * Attempts line-item properties first, falls back to cart attributes
 * @param {string} date - Date in YYYY-MM-DD format
 * @param {string} time - Time in HH:MM format
 */
export async function applyDateToCart(date, time) {
  if (!date || !time) {
    throw new Error('Both date and time are required');
  }

  try {
    // Step 1: Fetch current cart
    const cartRes = await fetch('/cart.js');
    if (!cartRes.ok) throw new Error('Failed to fetch cart');
    const cart = await cartRes.json();

    if (!cart.items || cart.items.length === 0) {
      throw new Error('Cart is empty');
    }

    // Step 2: Update each line item with delivery properties
    const updatePromises = cart.items.map((item) =>
      updateLineItemProperties(item.id, {
        'Delivery Date': date,
        'Delivery Time': time,
      })
    );

    const results = await Promise.all(updatePromises);
    const anyFailed = results.some((result) => !result.success);

    if (anyFailed) {
      // Fallback: Save as cart attributes
      console.warn(
        'Some line items failed to update. Saving as cart attributes instead.'
      );
      await saveAsCartAttributes(date, time);
    }

    return {
      success: true,
      message: 'Delivery date and time applied to cart',
    };
  } catch (error) {
    console.error('Error applying date to cart:', error);
    // Final fallback
    try {
      await saveAsCartAttributes(date, time);
      return {
        success: true,
        message: 'Delivery info saved as cart attributes',
      };
    } catch (fallbackError) {
      console.error('Fallback also failed:', fallbackError);
      return {
        success: false,
        error: fallbackError.message,
      };
    }
  }
}

/**
 * Update a specific line item with properties
 * @param {number} lineItemId - The line item ID
 * @param {object} properties - Properties to add
 */
async function updateLineItemProperties(lineItemId, properties) {
  try {
    const response = await fetch('/cart/change.js', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        id: lineItemId,
        properties: properties,
      }),
    });

    if (!response.ok) {
      return { success: false, itemId: lineItemId };
    }

    return { success: true, itemId: lineItemId };
  } catch (error) {
    console.error(`Failed to update line item ${lineItemId}:`, error);
    return { success: false, itemId: lineItemId };
  }
}

/**
 * Save delivery info as cart attributes (fallback method)
 * Cart attributes are visible in the order notes
 * @param {string} date - Date in YYYY-MM-DD format
 * @param {string} time - Time in HH:MM format
 */
export async function saveAsCartAttributes(date, time) {
  try {
    const response = await fetch('/cart/update.js', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        attributes: {
          'Delivery Date': date,
          'Delivery Time': time,
        },
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to save cart attributes');
    }

    return {
      success: true,
      message: 'Delivery info saved as cart attributes',
    };
  } catch (error) {
    console.error('Error saving cart attributes:', error);
    throw error;
  }
}

/**
 * Get current cart data
 */
export async function getCart() {
  const response = await fetch('/cart.js');
  if (!response.ok) {
    throw new Error('Failed to fetch cart');
  }
  return response.json();
}

/**
 * Get delivery info from cart (either from line items or attributes)
 */
export async function getDeliveryInfo() {
  const cart = await getCart();

  // Try to get from first line item's properties
  if (cart.items && cart.items.length > 0) {
    const firstItem = cart.items[0];
    if (
      firstItem.properties &&
      firstItem.properties['Delivery Date'] &&
      firstItem.properties['Delivery Time']
    ) {
      return {
        date: firstItem.properties['Delivery Date'],
        time: firstItem.properties['Delivery Time'],
        source: 'lineItem',
      };
    }
  }

  // Fallback to cart attributes
  if (
    cart.attributes &&
    cart.attributes['Delivery Date'] &&
    cart.attributes['Delivery Time']
  ) {
    return {
      date: cart.attributes['Delivery Date'],
      time: cart.attributes['Delivery Time'],
      source: 'attributes',
    };
  }

  return null;
}

/**
 * Clear delivery info from cart
 */
export async function clearDeliveryInfo() {
  try {
    // Clear cart attributes
    await fetch('/cart/update.js', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        attributes: {
          'Delivery Date': '',
          'Delivery Time': '',
        },
      }),
    });

    return { success: true };
  } catch (error) {
    console.error('Error clearing delivery info:', error);
    return { success: false, error: error.message };
  }
}
