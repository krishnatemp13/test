import { useState, type FormEvent } from "react";
import {
  editVariant,
  type OptionDefinition,
  type Product,
  type Variant,
  type VariantFields,
} from "./catalogueApi";
import {
  Action,
  Badge,
  Panel,
  SelectField,
  TextField,
  cell,
  formGrid,
  hint,
  nonnegativeInteger,
  sortOrderLimit,
  tableClass,
  tableHead,
  tableRow,
  useEditorGuard,
} from "./controls";
import { moveItem } from "./MediaEditor";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
export const formatPrice = (paise: number) => inr.format(paise / 100);
const inputPrice = (paise?: number | null) =>
  paise == null ? "" : (paise / 100).toFixed(2);
const orderStep = 10;

function parsePrice(value: string, label: string, optional = false): number | null {
  const text = value.trim();
  if (!text && optional) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(text))
    throw new Error(`${label} must be in rupees with up to two decimal places.`);
  const [rupees, fraction = ""] = text.split(".");
  const paise = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(paise) || paise <= 0 || paise > 2_147_483_647)
    throw new Error(`${label} must be between ₹0.01 and ₹2,14,74,836.47.`);
  return paise;
}

export const orderedVariants = (variants: Variant[]) =>
  [...variants].sort((a, b) => a.sortOrder - b.sortOrder);
export const nextVariantSortOrder = (variants: Variant[]) =>
  Math.min(
    sortOrderLimit,
    Math.max(-orderStep, ...variants.map(({ sortOrder }) => sortOrder)) + orderStep,
  );

export async function moveVariant(
  product: Product,
  id: string,
  direction: -1 | 1,
  accept: (product: Product) => void,
) {
  const variants = orderedVariants(product.variants);
  const from = variants.findIndex((variant) => variant.id === id);
  const next = moveItem(variants, from, from + direction);
  if (next === variants) return;
  const to = from + direction;
  const moved = next[to]!;
  const lower = next[to - 1]?.sortOrder ?? -1;
  const upper = next[to + 1]?.sortOrder ?? sortOrderLimit + 1;
  if (lower + 1 < upper) {
    // Use one write if there is a free position between the two new neighbours.
    const sortOrder = Math.min(lower + orderStep, Math.floor((lower + upper) / 2));
    accept(await editVariant(product.id, moved, { sortOrder }));
    return;
  }
  // Tied or consecutive sort orders need new ranks; use each latest response for version checks.
  let latest = product;
  for (const [index, variant] of next.entries()) {
    const current = latest.variants.find((item) => item.id === variant.id);
    if (!current)
      throw new Error(
        "A variant changed while ordering. Reopen the product and try again.",
      );
    const sortOrder = index * orderStep;
    if (current.sortOrder === sortOrder) continue;
    latest = await editVariant(product.id, current, { sortOrder });
    accept(latest);
  }
}

export function VariantList({
  variants,
  disabled,
  onAdd,
  onEdit,
  onMove,
  onArchive,
}: {
  variants: Variant[];
  disabled: boolean;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onArchive: (variant: Variant) => void;
}) {
  const ordered = orderedVariants(variants);
  return (
    <Panel
      title="Variants"
      description="Set prices, options and low-stock thresholds for each SKU."
    >
      <Action onClick={onAdd} disabled={disabled}>
        Add variant
      </Action>
      {!ordered.length ? (
        <p className={hint}>No variants yet. Add a variant before publishing.</p>
      ) : (
        <div
          className="overflow-x-auto rounded-sm border border-brand-sand focus-visible:outline-green-600"
          tabIndex={0}
          role="region"
          aria-label="Variants table"
        >
          <table className={tableClass}>
            <thead className={tableHead}>
              <tr>
                <th scope="col" className={cell}>
                  SKU
                </th>
                <th scope="col" className={`${cell} whitespace-nowrap text-right`}>
                  Retail
                </th>
                <th scope="col" className={`${cell} whitespace-nowrap text-right`}>
                  Wholesale / MOQ
                </th>
                <th scope="col" className={`${cell} whitespace-nowrap text-right`}>
                  Low-stock level
                </th>
                <th scope="col" className={cell}>
                  Status
                </th>
                <th scope="col" className={cell}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((variant, index) => (
                <tr key={variant.id} className={tableRow}>
                  <th scope="row" className={cell}>
                    <span className="block min-w-[6rem] break-words font-mono text-[13px] font-medium">
                      {variant.sku}
                    </span>
                    {Object.entries(variant.options ?? {}).map(([name, value]) => (
                      <span key={name} className="block text-xs font-normal text-ink-600">
                        {name}: {value}
                      </span>
                    ))}
                  </th>
                  <td className={`${cell} whitespace-nowrap text-right tabular-nums`}>
                    {formatPrice(variant.retailPricePaise)}
                  </td>
                  <td className={`${cell} whitespace-nowrap text-right tabular-nums`}>
                    {variant.wholesalePricePaise == null
                      ? "—"
                      : `${formatPrice(variant.wholesalePricePaise)} / ${variant.wholesaleMinQty}`}
                  </td>
                  <td className={`${cell} text-right tabular-nums`}>
                    {variant.lowStockLevel}
                  </td>
                  <td className={cell}>
                    <Badge status={variant.status} />
                  </td>
                  <td className={cell}>
                    <div className="flex min-w-[9rem] flex-wrap gap-x-1">
                      <Action
                        tone="text"
                        aria-label={`Edit ${variant.sku}`}
                        disabled={disabled}
                        onClick={() => onEdit(variant.id)}
                      >
                        Edit
                      </Action>
                      {variant.status !== "ARCHIVED" && (
                        <Action
                          tone="text"
                          aria-label={`Archive ${variant.sku}`}
                          disabled={disabled}
                          onClick={() => onArchive(variant)}
                        >
                          Archive
                        </Action>
                      )}
                      <Action
                        tone="text"
                        aria-label={`Move ${variant.sku} earlier`}
                        disabled={disabled || index === 0}
                        onClick={() => onMove(variant.id, -1)}
                      >
                        Earlier
                      </Action>
                      <Action
                        tone="text"
                        aria-label={`Move ${variant.sku} later`}
                        disabled={disabled || index === ordered.length - 1}
                        onClick={() => onMove(variant.id, 1)}
                      >
                        Later
                      </Action>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export function VariantEditor({
  variant,
  definitions,
  nextOrder,
  busy,
  onSave,
  onCancel,
  onGuard,
}: {
  variant?: Variant;
  definitions: OptionDefinition[];
  nextOrder: number;
  busy: boolean;
  onSave: (data: () => VariantFields) => void;
  onCancel: (dirty: boolean) => void;
  onGuard: (dirty: boolean) => void;
}) {
  const [draft, setDraft] = useState(() => ({
    sku: variant?.sku ?? "",
    options: variant?.options ?? {},
    retail: inputPrice(variant?.retailPricePaise),
    compareAt: inputPrice(variant?.compareAtPricePaise),
    wholesale: inputPrice(variant?.wholesalePricePaise),
    minimum: String(variant?.wholesaleMinQty ?? 1),
    lowStock: String(variant?.lowStockLevel ?? 5),
    weight: variant?.weightGrams == null ? "" : String(variant.weightGrams),
    order: String(variant?.sortOrder ?? nextOrder),
    status: variant?.status ?? "ACTIVE",
  }));
  const [baseline] = useState(() => JSON.stringify(draft));
  const dirty = JSON.stringify(draft) !== baseline;
  useEditorGuard(dirty, onGuard);

  const options = new Map(definitions.map(({ name, values }) => [name, values]));
  for (const name of Object.keys(draft.options))
    if (!options.has(name)) options.set(name, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || (variant && !dirty)) return;
    if (
      variant?.status === "ACTIVE" &&
      draft.status === "ARCHIVED" &&
      !window.confirm(`Archive variant ${variant.sku}?`)
    )
      return;
    onSave(() => {
      const sku = draft.sku.trim();
      if (!sku) throw new Error("Enter a SKU.");
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(sku))
        throw new Error(
          "A SKU must start with a letter or number and contain only letters, numbers, periods, underscores or hyphens.",
        );
      const retailPricePaise = parsePrice(draft.retail, "Retail price")!;
      const compareAtPricePaise = parsePrice(draft.compareAt, "Compare-at price", true);
      const wholesalePricePaise = parsePrice(draft.wholesale, "Wholesale price", true);
      if (compareAtPricePaise !== null && compareAtPricePaise < retailPricePaise)
        throw new Error("Compare-at price cannot be lower than retail price.");
      if (wholesalePricePaise !== null && wholesalePricePaise > retailPricePaise)
        throw new Error("Wholesale price cannot be higher than retail price.");
      return {
        sku,
        options: Object.fromEntries(
          Object.entries(draft.options)
            .map(([name, value]) => [name, value.trim()])
            .filter(([, value]) => value),
        ),
        retailPricePaise,
        compareAtPricePaise,
        wholesalePricePaise,
        wholesaleMinQty: nonnegativeInteger(
          draft.minimum,
          "Wholesale minimum quantity",
          1,
        ),
        lowStockLevel: nonnegativeInteger(draft.lowStock, "Low-stock threshold"),
        weightGrams: draft.weight.trim()
          ? nonnegativeInteger(draft.weight, "Weight")
          : null,
        sortOrder: nonnegativeInteger(draft.order, "Sort order", 0, sortOrderLimit),
        status: draft.status,
      };
    });
  }

  return (
    <form onSubmit={submit}>
      <Panel title={variant ? `Edit variant ${variant.sku}` : "New variant"}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div className={formGrid}>
            <TextField
              label="SKU"
              required
              autoFocus
              value={draft.sku}
              onChange={(event) => setDraft({ ...draft, sku: event.target.value })}
            />
            <SelectField
              label="Variant status"
              value={draft.status}
              onChange={(event) =>
                setDraft({ ...draft, status: event.target.value as Variant["status"] })
              }
            >
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </SelectField>
            {[...options].map(([name, values]) => {
              const value = Object.hasOwn(draft.options, name)
                ? (draft.options[name] ?? "")
                : "";
              const change = (next: string) =>
                setDraft({ ...draft, options: { ...draft.options, [name]: next } });
              return values.length ? (
                <SelectField
                  key={name}
                  label={name}
                  value={value}
                  onChange={(event) => change(event.target.value)}
                  required
                >
                  <option value="">Choose a value</option>
                  {value && !values.includes(value) && (
                    <option value={value}>{value} (previous value)</option>
                  )}
                  {values.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </SelectField>
              ) : (
                <TextField
                  key={name}
                  label={name}
                  value={value}
                  onChange={(event) => change(event.target.value)}
                />
              );
            })}
            <TextField
              label="Retail price (₹)"
              inputMode="decimal"
              required
              value={draft.retail}
              onChange={(event) => setDraft({ ...draft, retail: event.target.value })}
            />
            <TextField
              label="Compare-at price (₹)"
              inputMode="decimal"
              value={draft.compareAt}
              onChange={(event) => setDraft({ ...draft, compareAt: event.target.value })}
            />
            <TextField
              label="Wholesale price (₹)"
              inputMode="decimal"
              value={draft.wholesale}
              onChange={(event) => setDraft({ ...draft, wholesale: event.target.value })}
            />
            <TextField
              label="Wholesale minimum quantity"
              type="number"
              min="1"
              step="1"
              required
              value={draft.minimum}
              onChange={(event) => setDraft({ ...draft, minimum: event.target.value })}
            />
            <TextField
              label="Low-stock threshold"
              type="number"
              min="0"
              step="1"
              required
              value={draft.lowStock}
              onChange={(event) => setDraft({ ...draft, lowStock: event.target.value })}
            />
            <TextField
              label="Weight (g)"
              type="number"
              min="0"
              step="1"
              value={draft.weight}
              onChange={(event) => setDraft({ ...draft, weight: event.target.value })}
            />
            <TextField
              label="Variant sort order"
              type="number"
              min="0"
              max={sortOrderLimit}
              step="1"
              required
              value={draft.order}
              onChange={(event) => setDraft({ ...draft, order: event.target.value })}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Action tone="primary" type="submit" disabled={!!variant && !dirty}>
              {busy ? "Saving variant…" : variant ? "Save variant" : "Create variant"}
            </Action>
            <Action onClick={() => onCancel(dirty)}>Cancel variant edit</Action>
          </div>
        </fieldset>
      </Panel>
    </form>
  );
}
