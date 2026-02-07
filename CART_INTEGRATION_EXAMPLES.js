/**
 * Example: How to integrate the delivery date picker on a custom checkout button
 * 
 * This shows how to use the applyDateToCart() function in your theme
 */

// Example 1: Wire to a "Proceed to Checkout" button
// Add this to your cart page theme template

/*
<button id="checkout-btn" type="button">Proceed to Checkout</button>

<script>
  document.getElementById('checkout-btn').addEventListener('click', async () => {
    const date = document.getElementById('delivery-date-input').value;
    const time = document.getElementById('delivery-time-input').value;
    
    if (!date || !time) {
      alert('Please select delivery date and time');
      return;
    }
    
    // Call the function exposed by datepicker.js
    if (window.applyDeliveryDateToCart) {
      await window.applyDeliveryDateToCart(date, time);
      // Redirect to checkout
      window.location.href = '/checkout';
    }
  });
</script>
*/

// Example 2: Use cartUtils in a custom React component
import { applyDateToCart } from '~/utils/cartUtils.js';

export function CheckoutButton() {
  const [loading, setLoading] = useState(false);
  
  const handleCheckout = async (date, time) => {
    setLoading(true);
    try {
      const result = await applyDateToCart(date, time);
      if (result.success) {
        // Redirect to checkout
        window.location.href = '/checkout';
      }
    } catch (error) {
      alert(`Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };
  
  return <button onClick={() => handleCheckout('2025-02-14', '14:30')}>Checkout</button>;
}

// Example 3: Retrieve delivery info from cart
import { getDeliveryInfo } from '~/utils/cartUtils.js';

async function displayDeliveryInfo() {
  const info = await getDeliveryInfo();
  if (info) {
    console.log(`Delivery: ${info.date} at ${info.time}`);
    console.log(`Source: ${info.source}`); // 'lineItem' or 'attributes'
  } else {
    console.log('No delivery info in cart');
  }
}

// Example 4: Clear delivery info
import { clearDeliveryInfo } from '~/utils/cartUtils.js';

function handleReset() {
  clearDeliveryInfo().then(() => {
    console.log('Delivery info cleared');
  });
}
