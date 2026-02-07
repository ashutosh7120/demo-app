/**
 * Delivery Picker Embed
 * Standalone section/app embed for cart drawer
 */

(function () {
  function init() {
    const settingsEl = document.getElementById('delivery-settings');
    if (!settingsEl) return;

    let settings = {};
    try {
      settings = JSON.parse(settingsEl.textContent);
    } catch (e) {
      console.error('Failed to parse delivery settings', e);
      return;
    }

    const dateInput = document.getElementById('delivery-date');
    const timeInput = document.getElementById('delivery-time');
    const messageDiv = document.getElementById('delivery-picker-message');

    if (!dateInput || !timeInput) return;

    // Set minimum date
    const today = new Date();
    const minDate = new Date(today);
    const leadTime = settings.leadTime || 1;
    minDate.setDate(minDate.getDate() + leadTime);

    function formatDate(d) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }

    dateInput.min = formatDate(minDate);

    function isWorkingDay(d) {
      const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      const dayName = dayNames[d.getDay()];
      return !!(settings.workingDays || {})[dayName];
    }

    function showMessage(msg, type) {
      if (!messageDiv) return;
      messageDiv.textContent = msg;
      messageDiv.className = `delivery-picker-embed__message ${type}`;
      if (type === 'success') {
        setTimeout(() => {
          messageDiv.className = 'delivery-picker-embed__message';
        }, 3000);
      }
    }

    async function handleChange() {
      const dateStr = dateInput.value;
      const timeStr = timeInput.value;

      if (!dateStr || !timeStr) return;

      const selected = new Date(dateStr + 'T00:00:00');
      const todayStr = formatDate(today);
      const selectedStr = formatDate(selected);

      // Validate
      if (selected < minDate) {
        showMessage('Date is before minimum lead time', 'error');
        dateInput.value = '';
        timeInput.value = '';
        return;
      }

      if (!isWorkingDay(selected)) {
        showMessage('This date is not available', 'error');
        dateInput.value = '';
        timeInput.value = '';
        return;
      }

      const blackout = settings.blackoutDates || [];
      if (blackout.includes(selectedStr)) {
        showMessage('This date is blocked', 'error');
        dateInput.value = '';
        timeInput.value = '';
        return;
      }

      // Check cutoff
      const cutoff = settings.cutoffHour || 15;
      if (selectedStr === todayStr && timeStr) {
        const h = parseInt(timeStr.split(':')[0], 10);
        if (h > cutoff) {
          showMessage(`Must be before ${cutoff}:00 for today`, 'error');
          timeInput.value = '';
          return;
        }
      }

      // Save to cart
      try {
        const resp = await fetch('/cart/update.js', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            attributes: {
              'Delivery Date': dateStr,
              'Delivery Time': timeStr,
            },
          }),
        });

        if (resp.ok) {
          showMessage('✓ Delivery saved!', 'success');
        } else {
          showMessage('Error saving delivery', 'error');
        }
      } catch (err) {
        showMessage('Error: ' + err.message, 'error');
      }
    }

    dateInput.addEventListener('change', handleChange);
    timeInput.addEventListener('change', handleChange);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
