import type { ReactNode } from "react";
import {
  StoreSettingsUpdateBody,
  type StoreSettingsDto,
  type StoreSettingsUpdate,
} from "@shopbns/types";
import {
  EditorActions,
  EditorError,
  EditorHeading,
  EditorInput,
  EditorLoadState,
  EditorTextarea,
  EditorToggle,
} from "./editor-ui";
import { useStoreEditor } from "./use-store-editor";

const path = "/admin/settings";
const description =
  "Manage the contact details and rules your store will use across the storefront and checkout.";

type MoneyField =
  | "deliveryFlatFeePaise"
  | "freeDeliveryThresholdPaise"
  | "cashOnDeliveryLimitPaise"
  | "cashOnDeliveryFeePaise";
type Draft = Omit<StoreSettingsUpdate, MoneyField | "blockedPincodes"> &
  Record<MoneyField | "blockedPincodes", string>;
const fieldLabels: Partial<Record<keyof Draft, string>> = {
  shopName: "Shop name",
  address: "Business address",
  phone: "Phone number",
  whatsappNumber: "WhatsApp number",
  email: "Contact email",
  hours: "Shop hours",
  mapUrl: "Map URL",
  deliveryFlatFeePaise: "Flat delivery fee",
  freeDeliveryThresholdPaise: "Free delivery from",
  blockedPincodes: "Blocked pincodes",
  cashOnDeliveryLimitPaise: "COD order limit",
  cashOnDeliveryFeePaise: "COD fee",
};

function rupees(paise: number | null): string {
  return paise === null
    ? ""
    : `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`;
}

function toPaise(value: string, field: MoneyField, optional: true): number | null;
function toPaise(value: string, field: MoneyField, optional?: false): number;
function toPaise(value: string, field: MoneyField, optional = false): number | null {
  const trimmed = value.trim();
  if (optional && trimmed === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed))
    throw new Error(
      `${fieldLabels[field]}: enter rupees with at most two decimal places.`,
    );
  const [whole, fraction = ""] = trimmed.split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(result) || result > 2_147_483_647)
    throw new Error(`${fieldLabels[field]} is too large.`);
  return result;
}

function toDraft({ id: _id, updatedAt: _updatedAt, ...data }: StoreSettingsDto): Draft {
  return {
    ...data,
    blockedPincodes: data.blockedPincodes.join("\n"),
    deliveryFlatFeePaise: rupees(data.deliveryFlatFeePaise),
    freeDeliveryThresholdPaise: rupees(data.freeDeliveryThresholdPaise),
    cashOnDeliveryFeePaise: rupees(data.cashOnDeliveryFeePaise),
    cashOnDeliveryLimitPaise: rupees(data.cashOnDeliveryLimitPaise),
  };
}

function buildBody(draft: Draft): string {
  const blank = (value: string | null) => value?.trim() || null;
  const body = StoreSettingsUpdateBody.safeParse({
    ...draft,
    address: blank(draft.address),
    phone: blank(draft.phone),
    whatsappNumber: blank(draft.whatsappNumber),
    email: blank(draft.email),
    hours: blank(draft.hours),
    mapUrl: blank(draft.mapUrl),
    blockedPincodes: draft.blockedPincodes.split(/[\s,]+/).filter(Boolean),
    deliveryFlatFeePaise: toPaise(draft.deliveryFlatFeePaise, "deliveryFlatFeePaise"),
    freeDeliveryThresholdPaise: toPaise(
      draft.freeDeliveryThresholdPaise,
      "freeDeliveryThresholdPaise",
      true,
    ),
    cashOnDeliveryFeePaise: toPaise(
      draft.cashOnDeliveryFeePaise,
      "cashOnDeliveryFeePaise",
    ),
    cashOnDeliveryLimitPaise: toPaise(
      draft.cashOnDeliveryLimitPaise,
      "cashOnDeliveryLimitPaise",
      true,
    ),
  });
  if (!body.success) {
    const issue = body.error.issues[0];
    const field = fieldLabels[issue?.path[0] as keyof Draft] ?? "Settings";
    throw new Error(`${field}: ${issue?.message ?? "Check the value and try again."}`);
  }
  return JSON.stringify(body.data);
}

function SettingsSection({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-3 border-t border-brand-sand py-5 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-6">
      <div>
        <h2 className="font-semibold text-green-800">{title}</h2>
        <p className="mt-1 max-w-prose text-xs leading-relaxed text-ink-600">{detail}</p>
      </div>
      <div className="grid min-w-0 gap-x-4 gap-y-3 xl:grid-cols-2">{children}</div>
    </section>
  );
}

export function SettingsPage() {
  const editor = useStoreEditor(path, toDraft, buildBody);
  const { draft } = editor;
  if (!draft)
    return (
      <div className="max-w-6xl space-y-4">
        <EditorHeading title="Store settings" description={description} />
        <EditorLoadState {...editor} />
      </div>
    );

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    editor.edit((current) => ({ ...current, [key]: value }));
  const money = (key: MoneyField, hint?: string) => (
    <EditorInput
      label={`${fieldLabels[key]} (₹)`}
      value={draft[key]}
      onChange={(event) => set(key, event.currentTarget.value)}
      inputMode="decimal"
      maxLength={16}
      hint={hint}
    />
  );

  return (
    <form
      className="max-w-6xl space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void editor.save();
      }}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <EditorHeading title="Store settings" description={description} />
        <EditorActions {...editor} />
      </header>
      {editor.error && <EditorError>{editor.error}</EditorError>}
      <fieldset
        disabled={editor.saving}
        className="min-w-0 rounded-md bg-white px-4 sm:px-6 [&>section:first-of-type]:border-t-0"
      >
        <legend className="sr-only">Edit store settings</legend>
        <SettingsSection
          title="Business profile"
          detail="These details appear wherever customers need to find or contact the shop."
        >
          <EditorInput
            label="Shop name"
            value={draft.shopName}
            onChange={(e) => set("shopName", e.currentTarget.value)}
            maxLength={120}
            required
          />
          <EditorInput
            label="Contact email"
            type="email"
            value={draft.email ?? ""}
            onChange={(e) => set("email", e.currentTarget.value)}
            maxLength={254}
          />
          <EditorInput
            label="Phone number"
            type="tel"
            value={draft.phone ?? ""}
            onChange={(e) => set("phone", e.currentTarget.value)}
            hint="Include the country code, e.g. +919876543210."
          />
          <EditorInput
            label="WhatsApp number"
            type="tel"
            value={draft.whatsappNumber ?? ""}
            onChange={(e) => set("whatsappNumber", e.currentTarget.value)}
            hint="Include the country code."
          />
          <EditorTextarea
            label="Business address"
            rows={2}
            value={draft.address ?? ""}
            onChange={(e) => set("address", e.currentTarget.value)}
            maxLength={500}
          />
          <EditorTextarea
            label="Shop hours"
            rows={2}
            value={draft.hours ?? ""}
            onChange={(e) => set("hours", e.currentTarget.value)}
            maxLength={400}
            placeholder="Monday–Saturday, 10 am–7 pm"
          />
          <EditorInput
            label="Map URL"
            type="url"
            value={draft.mapUrl ?? ""}
            onChange={(e) => set("mapUrl", e.currentTarget.value)}
            maxLength={2048}
            hint="Use an HTTPS link to the shop’s map listing."
          />
        </SettingsSection>
        <SettingsSection
          title="Delivery & pickup"
          detail="Set the delivery rate and where orders can be shipped. Pickup is a separate option."
        >
          <EditorToggle
            label="Enable delivery"
            checked={draft.deliveryEnabled}
            change={(value) => set("deliveryEnabled", value)}
          />
          <EditorToggle
            label="Offer store pickup"
            checked={draft.storePickupEnabled}
            change={(value) => set("storePickupEnabled", value)}
          />
          {money("deliveryFlatFeePaise")}
          {money(
            "freeDeliveryThresholdPaise",
            "Leave blank to always charge the flat fee.",
          )}
          <EditorTextarea
            label="Blocked pincodes"
            rows={2}
            value={draft.blockedPincodes}
            onChange={(e) => set("blockedPincodes", e.currentTarget.value)}
            placeholder="Separate six-digit pincodes with spaces, commas or new lines"
          />
        </SettingsSection>
        <SettingsSection
          title="Cash on delivery"
          detail="The order limit and fee apply only when cash on delivery is available."
        >
          <div className="xl:col-span-2">
            <EditorToggle
              label="Enable cash on delivery"
              checked={draft.cashOnDeliveryEnabled}
              change={(value) => set("cashOnDeliveryEnabled", value)}
            />
          </div>
          {money("cashOnDeliveryLimitPaise", "Leave blank for no order limit.")}
          {money("cashOnDeliveryFeePaise")}
        </SettingsSection>
        <SettingsSection
          title="Wholesale"
          detail="Switch the program on or off without changing stored wholesale prices or customer access records."
        >
          <EditorToggle
            label="Enable wholesale program"
            checked={draft.wholesaleProgramEnabled}
            change={(value) => set("wholesaleProgramEnabled", value)}
          />
          <EditorToggle
            label="Show the wholesale application link"
            detail={
              draft.wholesaleProgramEnabled
                ? "Shown only while wholesale is enabled."
                : "The link stays hidden while wholesale is off."
            }
            checked={draft.wholesaleApplyLinkVisible}
            change={(value) => set("wholesaleApplyLinkVisible", value)}
          />
        </SettingsSection>
      </fieldset>
    </form>
  );
}
