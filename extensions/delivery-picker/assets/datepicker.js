(function () {
  function parseSettings() {
    var script = document.getElementById("delivery-app-settings-json");
    if (!script) return null;
    try {
      return JSON.parse(script.textContent || script.innerText || "{}");
    } catch (e) {
      console.warn("Invalid delivery settings JSON", e);
      return null;
    }
  }

  function formatDate(date) {
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1).padStart(2, "0");
    var d = String(date.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  async function saveAsCartAttributes(date, time) {
    await fetch("/cart/update.js", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        attributes: {
          "Delivery Date": date,
          "Delivery Time": time,
        },
      }),
    });
  }

  async function applyDateToCart(date, time) {
    try {
      const cartRes = await fetch("/cart.js");
      if (!cartRes.ok) throw new Error("Failed to load cart");
      const cart = await cartRes.json();

      const properties = {
        "Delivery Date": date,
        "Delivery Time": time,
      };

      const changes = cart.items.map((item, index) => {
        const line = index + 1;
        return fetch("/cart/change.js", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            line,
            properties: {
              ...(item.properties || {}),
              ...properties,
            },
          }),
        });
      });

      const results = await Promise.all(changes);
      const anyFailed = results.some((r) => !r.ok);
      if (anyFailed) {
        await saveAsCartAttributes(date, time);
      }

      window.location.reload();
    } catch (err) {
      // Fallback to cart attributes if line-item updates fail
      console.error(
        "Failed to apply date to cart, falling back to attributes",
        err,
      );
      await saveAsCartAttributes(date, time);
      window.location.reload();
    }
  }

  function init() {
    var dateInput = document.getElementById("delivery-date-input");
    var timeInput = document.getElementById("delivery-time-input");
    if (!dateInput || !timeInput) return;

    var settings = parseSettings() || {};
    var workingDays = settings.workingDays || {
      monday: true,
      tuesday: true,
      wednesday: true,
      thursday: true,
      friday: true,
      saturday: false,
      sunday: false,
    };
    var blackoutDates = settings.blackoutDates || [];
    var cutoffHour =
      typeof settings.cutoffHour === "number" ? settings.cutoffHour : 15;
    var leadTime =
      typeof settings.leadTime === "number" ? settings.leadTime : 1;

    var today = new Date();
    var minDate = new Date(today);
    minDate.setDate(minDate.getDate() + leadTime);
    dateInput.min = formatDate(minDate);

    function isWorkingDay(date) {
      var index = date.getDay(); // 0 Sun -> 6 Sat
      var dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
      var dayName = dayNames[index];
      return !!workingDays[dayName];
    }

    function isBlackout(dateStr) {
      return blackoutDates.indexOf(dateStr) !== -1;
    }

    function validateSelection() {
      var dateStr = dateInput.value;
      var timeStr = timeInput.value;

      dateInput.setCustomValidity("");
      timeInput.setCustomValidity("");

      if (!dateStr) return;

      var selected = new Date(dateStr + "T00:00:00");
      var selectedStr = formatDate(selected);

      if (selected < minDate) {
        dateInput.setCustomValidity(
          "This date is before the allowed lead time.",
        );
        dateInput.reportValidity();
        return;
      }

      if (!isWorkingDay(selected)) {
        dateInput.setCustomValidity("This date is not available for delivery.");
        dateInput.reportValidity();
        return;
      }

      if (isBlackout(selectedStr)) {
        dateInput.setCustomValidity("This date is blocked for delivery.");
        dateInput.reportValidity();
        return;
      }

      if (timeStr && selectedStr === formatDate(today)) {
        var hour = parseInt(timeStr.split(":")[0], 10);
        if (!isNaN(hour) && hour > cutoffHour) {
          timeInput.setCustomValidity(
            "Selected time is past the same-day cutoff hour.",
          );
          timeInput.reportValidity();
        }
      }
    }

    dateInput.addEventListener("change", validateSelection);
    timeInput.addEventListener("change", validateSelection);

    // Example hook: call applyDateToCart when the customer leaves the cart page
    // or wire this to a specific button in your theme.
    window.applyDeliveryDateToCart = function () {
      if (!dateInput.value || !timeInput.value) return;
      applyDateToCart(dateInput.value, timeInput.value);
    };
  }

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    init();
  } else {
    document.addEventListener("DOMContentLoaded", init);
  }
})();

