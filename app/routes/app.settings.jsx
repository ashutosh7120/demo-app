import { json } from "@remix-run/node";
import { useLoaderData } from "react-router";
import { useState, useCallback } from "react";
import {
  Page,
  Layout,
  Card,
  BlockStack,
  InlineStack,
  Checkbox,
  TextField,
  Button,
  Banner,
  Text,
  Box,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import {
  DELIVERY_SETTINGS_QUERY,
  DELIVERY_SETTINGS_MUTATION,
  DEFAULT_SETTINGS,
} from "../graphql/deliverySettings";

export const loader = async ({ request }) => {
  const { admin } = await authenticate.admin(request);

  const metafieldRes = await admin.graphql(DELIVERY_SETTINGS_QUERY);
  const metafieldJson = await metafieldRes.json();
  const metafield = metafieldJson.data?.shop?.metafield;

  let settings;
  if (metafield?.value) {
    try {
      settings = JSON.parse(metafield.value);
    } catch {
      settings = null;
    }
  }

  const defaultSettings = {
    workingDays: {
      mon: true,
      tue: true,
      wed: true,
      thu: true,
      fri: true,
      sat: false,
      sun: false,
    },
    blackoutDates: [],
    cutoffHour: 15,
    leadTime: 1,
    labelText: "Select your delivery date",
    accentColor: "#2c6ecb",
  };

  const mergedSettings = { ...defaultSettings, ...(settings || {}) };

  // No DB: settings are stored only in the shop metafield
  return json({ settings: mergedSettings });
};

export const action = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();

  const workingDays = {
    mon: formData.get("mon") === "on",
    tue: formData.get("tue") === "on",
    wed: formData.get("wed") === "on",
    thu: formData.get("thu") === "on",
    fri: formData.get("fri") === "on",
    sat: formData.get("sat") === "on",
    sun: formData.get("sun") === "on",
  };

  const blackoutRaw = (formData.get("blackoutDates") || "").toString();
  const blackoutDates = blackoutRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const cutoffHour = parseInt(formData.get("cutoffHour") || "0", 10);
  const leadTime = parseInt(formData.get("leadTime") || "0", 10);
  const labelText = (formData.get("labelText") || "Select your delivery date").toString();
  const accentColor = (formData.get("accentColor") || "#2c6ecb").toString();

  const settings = {
    workingDays,
    blackoutDates,
    cutoffHour,
    leadTime,
    labelText,
    accentColor,
  };

  const shopRes = await admin.graphql(`#graphql
    query ShopId {
      shop { id }
    }
  `);
  const shopJson = await shopRes.json();
  const ownerId = shopJson.data.shop.id;

  const mutationRes = await admin.graphql(DELIVERY_SETTINGS_MUTATION, {
    variables: {
      value: JSON.stringify(settings),
      ownerId,
    },
  });
  const mutationJson = await mutationRes.json();

  const userErrors = mutationJson.data?.metafieldsSet?.userErrors || [];
  if (userErrors.length > 0) {
    return json(
      { error: userErrors.map((e) => e.message).join(", ") },
      { status: 400 },
    );
  }

  return redirect("/app/settings?saved=1");
};

export default function AppSettingsPage() {
  const { settings } = useLoaderData();
  const [searchParams] = useSearchParams();
  const saved = searchParams.get("saved") === "1";

  const [workingDays, setWorkingDays] = useState(settings.workingDays);
  const [blackoutDates, setBlackoutDates] = useState(
    settings.blackoutDates.join(", "),
  );
  const [cutoffHour, setCutoffHour] = useState(String(settings.cutoffHour));
  const [leadTime, setLeadTime] = useState(String(settings.leadTime));
  const [labelText, setLabelText] = useState(settings.labelText);
  const [accentColor, setAccentColor] = useState(settings.accentColor);

  const toggleDay = (day) => (value) => {
    setWorkingDays((prev) => ({ ...prev, [day]: value }));
  };

  return (
    <Page title="Delivery Date &amp; Time Settings">
      <Layout>
        <Layout.Section>
          {saved && (
            <Banner status="success" title="Settings saved">
              Your delivery settings were updated.
            </Banner>
          )}
        </Layout.Section>

        <Layout.Section>
          <Form method="post">
            <BlockStack gap="400">
              <Card sectioned title="Availability Rules">
                <BlockStack gap="400">
                  <InlineGrid columns={3}>
                    <Checkbox
                      label="Monday"
                      name="mon"
                      checked={workingDays.mon}
                      onChange={toggleDay("mon")}
                    />
                    <Checkbox
                      label="Tuesday"
                      name="tue"
                      checked={workingDays.tue}
                      onChange={toggleDay("tue")}
                    />
                    <Checkbox
                      label="Wednesday"
                      name="wed"
                      checked={workingDays.wed}
                      onChange={toggleDay("wed")}
                    />
                    <Checkbox
                      label="Thursday"
                      name="thu"
                      checked={workingDays.thu}
                      onChange={toggleDay("thu")}
                    />
                    <Checkbox
                      label="Friday"
                      name="fri"
                      checked={workingDays.fri}
                      onChange={toggleDay("fri")}
                    />
                    <Checkbox
                      label="Saturday"
                      name="sat"
                      checked={workingDays.sat}
                      onChange={toggleDay("sat")}
                    />
                    <Checkbox
                      label="Sunday"
                      name="sun"
                      checked={workingDays.sun}
                      onChange={toggleDay("sun")}
                    />
                  </InlineGrid>

                  <TextField
                    label="Blackout Dates (comma-separated, YYYY-MM-DD)"
                    name="blackoutDates"
                    value={blackoutDates}
                    onChange={setBlackoutDates}
                    autoComplete="off"
                  />

                  <TextField
                    label="Cutoff Hour (0–23)"
                    type="number"
                    name="cutoffHour"
                    min={0}
                    max={23}
                    value={cutoffHour}
                    onChange={setCutoffHour}
                  />

                  <TextField
                    label="Lead Time (minimum days before delivery)"
                    type="number"
                    name="leadTime"
                    min={0}
                    value={leadTime}
                    onChange={setLeadTime}
                  />
                </BlockStack>
              </Card>

              <Card sectioned title="Widget Customization">
                <BlockStack gap="400">
                  <TextField
                    label="Label Text"
                    name="labelText"
                    value={labelText}
                    onChange={setLabelText}
                    autoComplete="off"
                  />

                  <div>
                    <label
                      htmlFor="accentColor"
                      style={{ display: "block", marginBottom: 4 }}
                    >
                      Accent Color
                    </label>
                    <input
                      id="accentColor"
                      name="accentColor"
                      type="color"
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                    />
                  </div>
                </BlockStack>
              </Card>

              <Button submit primary>
                Save
              </Button>
            </BlockStack>
          </Form>
        </Layout.Section>
      </Layout>
    </Page>
  );
}

