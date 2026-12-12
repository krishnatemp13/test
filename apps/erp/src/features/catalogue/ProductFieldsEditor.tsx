import { useId, useRef } from "react";
import { MediaLibraryPicker } from "./MediaEditor";
import { useMasterLookup, type Product, type ProductFields } from "./catalogueApi";
import {
  Action,
  CheckField,
  Panel,
  QueryFailure,
  SelectField,
  TextArea,
  TextField,
  catalogueKey,
  formGrid,
  hint,
  splitLines,
} from "./controls";

export function makeProductDraft(product?: Product) {
  return {
    name: product?.name ?? "",
    slug: product?.slug ?? "",
    description: product?.description ?? "",
    shortDescription: product?.shortDescription ?? "",
    tags: (product?.tags ?? []).join("\n"),
    attributes: product?.attributes ?? {},
    options: (product?.optionDefinitions ?? []).map(({ name, values }, index) => ({
      id: index,
      name,
      values: values.join("\n"),
    })),
    seoTitle: product?.seoTitle ?? "",
    seoDescription: product?.seoDescription ?? "",
    youtubeUrl: product?.youtubeUrl ?? "",
    sizeGuideId: product?.sizeGuideId ?? "",
    categoryIds: product?.categoryIds ?? [],
    primaryCategoryId: product?.primaryCategoryId ?? null,
    mediaIds: product?.mediaIds ?? [],
  };
}

export type ProductDraft = ReturnType<typeof makeProductDraft>;
type Change = <K extends keyof ProductDraft>(field: K, value: ProductDraft[K]) => void;

export function productPayload(draft: ProductDraft, existing?: Product): ProductFields {
  const name = draft.name.trim();
  const slug = draft.slug.trim();
  if (!name) throw new Error("Enter a product name.");
  if (existing && !slug) throw new Error("Enter a slug.");
  if (
    draft.categoryIds.length &&
    (!draft.primaryCategoryId || !draft.categoryIds.includes(draft.primaryCategoryId))
  )
    throw new Error(
      "Choose a primary category from the categories assigned to this product.",
    );
  const optionDefinitions = draft.options.map((row, index) => ({
    name: catalogueKey(row.name, `Option ${index + 1} name`),
    values: splitLines(row.values),
  }));
  if (optionDefinitions.some((row) => !row.name || !row.values.length))
    throw new Error(
      "Enter a name and at least one value for every option, or remove the empty option.",
    );
  if (
    new Set(optionDefinitions.map((row) => row.name.toLowerCase())).size !==
    optionDefinitions.length
  )
    throw new Error("Give each option a different name.");
  return {
    name,
    ...(slug ? { slug } : {}),
    ...(draft.description.trim() || existing
      ? { description: draft.description.trim() }
      : {}),
    ...(draft.shortDescription.trim() || existing
      ? { shortDescription: draft.shortDescription.trim() }
      : {}),
    tags: splitLines(draft.tags),
    attributes: Object.fromEntries(
      Object.entries(draft.attributes)
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value),
    ),
    optionDefinitions,
    ...(draft.seoTitle.trim() || existing
      ? { seoTitle: draft.seoTitle.trim() || null }
      : {}),
    ...(draft.seoDescription.trim() || existing
      ? { seoDescription: draft.seoDescription.trim() || null }
      : {}),
    ...(draft.youtubeUrl.trim() || existing
      ? { youtubeUrl: draft.youtubeUrl.trim() || null }
      : {}),
    ...(draft.sizeGuideId.trim() || existing
      ? { sizeGuideId: draft.sizeGuideId.trim() || null }
      : {}),
    categoryIds: draft.categoryIds,
    primaryCategoryId: draft.primaryCategoryId,
    mediaIds: draft.mediaIds,
  };
}

export function ProductFieldsEditor({
  draft,
  change,
  editing,
  onRemoveCategory,
}: {
  draft: ProductDraft;
  change: Change;
  editing: boolean;
  onRemoveCategory: (id: string) => void;
}) {
  const nextOptionId = useRef(draft.options.length);
  // The draft can be refreshed after a save; reserve a key not in the refreshed rows.
  nextOptionId.current = Math.max(
    nextOptionId.current,
    ...draft.options.map((item) => item.id + 1),
  );
  return (
    <>
      <Panel title="Product details">
        <div className={formGrid}>
          <TextField
            label="Product name"
            required
            value={draft.name}
            onChange={(event) => change("name", event.target.value)}
          />
          <TextField
            label="Slug"
            value={draft.slug}
            onChange={(event) => change("slug", event.target.value)}
            required={editing}
            placeholder={editing ? undefined : "Generated from the name if left blank"}
          />
        </div>
        <TextArea
          label="Short description"
          rows={2}
          value={draft.shortDescription}
          onChange={(event) => change("shortDescription", event.target.value)}
        />
        <TextArea
          label="Full description"
          value={draft.description}
          onChange={(event) => change("description", event.target.value)}
        />
        <TextArea
          label="Tags (one per line)"
          rows={2}
          value={draft.tags}
          onChange={(event) => change("tags", event.target.value)}
        />
        <div className={formGrid}>
          <TextField
            label="YouTube URL"
            type="url"
            value={draft.youtubeUrl}
            onChange={(event) => change("youtubeUrl", event.target.value)}
          />
          <TextField
            label="Size guide media ID"
            value={draft.sizeGuideId}
            onChange={(event) => change("sizeGuideId", event.target.value)}
          />
        </div>
        <MediaLibraryPicker
          label="Choose size guide from library"
          onPick={(item) => change("sizeGuideId", item.id)}
        />
      </Panel>
      <CategoryAssignments draft={draft} change={change} onRemove={onRemoveCategory} />
      <ProductAttributes
        values={draft.attributes}
        onChange={(values) => change("attributes", values)}
      />
      <Panel
        title="Variant options"
        description="Define option names and choices here, then assign a choice to each SKU in Variants."
      >
        {draft.options.length === 0 && (
          <p className={hint}>
            No options defined. A simple product can have a variant without options.
          </p>
        )}
        {draft.options.map((option, index) => (
          <fieldset
            key={option.id}
            className="min-w-0 rounded-sm border border-brand-sand p-3"
          >
            <legend className="px-1 text-sm font-semibold text-ink-800">
              Option {index + 1}
            </legend>
            <div className={formGrid}>
              <TextField
                label="Option name"
                placeholder="For example, size"
                maxLength={48}
                required
                value={option.name}
                onChange={(event) =>
                  change(
                    "options",
                    draft.options.map((row) =>
                      row.id === option.id ? { ...row, name: event.target.value } : row,
                    ),
                  )
                }
              />
              <TextArea
                label="Option values (one per line)"
                required
                rows={2}
                value={option.values}
                onChange={(event) =>
                  change(
                    "options",
                    draft.options.map((row) =>
                      row.id === option.id ? { ...row, values: event.target.value } : row,
                    ),
                  )
                }
              />
            </div>
            <Action
              tone="text"
              className="mt-2"
              aria-label={`Remove option ${index + 1}`}
              onClick={() =>
                change(
                  "options",
                  draft.options.filter(({ id }) => id !== option.id),
                )
              }
            >
              Remove option
            </Action>
          </fieldset>
        ))}
        <Action
          onClick={() =>
            change("options", [
              ...draft.options,
              { id: nextOptionId.current++, name: "", values: "" },
            ])
          }
        >
          Add option
        </Action>
      </Panel>
      <Panel title="Search metadata">
        <TextField
          label="SEO title"
          value={draft.seoTitle}
          onChange={(event) => change("seoTitle", event.target.value)}
        />
        <TextArea
          label="SEO description"
          value={draft.seoDescription}
          onChange={(event) => change("seoDescription", event.target.value)}
        />
      </Panel>
    </>
  );
}

function CategoryAssignments({
  draft,
  change,
  onRemove,
}: {
  draft: ProductDraft;
  change: Change;
  onRemove: (id: string) => void;
}) {
  const categories = useMasterLookup("categories");
  const radioName = useId();
  const byId = new Map((categories.data ?? []).map((item) => [item.id, item]));
  function categoryName(id: string) {
    const item = byId.get(id);
    if (!item) return `Category ${id}`;
    return `${item.parent?.name ? `${item.parent.name} / ` : ""}${item.name}${item.status === "ARCHIVED" ? " (archived)" : ""}`;
  }
  const available = (categories.data ?? []).filter(
    ({ id }) => !draft.categoryIds.includes(id),
  );
  return (
    <Panel
      title="Categories"
      description="Choose one primary category from the categories assigned to this product."
    >
      {categories.isPending && (
        <p className={hint} role="status">
          Loading categories…
        </p>
      )}
      {categories.isError && (
        <QueryFailure error={categories.error} retry={() => void categories.refetch()} />
      )}
      {!draft.categoryIds.length ? (
        <p className={hint}>No categories assigned.</p>
      ) : (
        <fieldset className="min-w-0 rounded-sm border border-brand-sand px-3 pb-1">
          <legend className="px-1 text-sm font-semibold text-ink-800">
            Primary category
          </legend>
          <ul className="divide-y divide-ink-100">
            {draft.categoryIds.map((id) => (
              <li
                key={id}
                className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 py-1"
              >
                <CheckField
                  type="radio"
                  name={radioName}
                  checked={draft.primaryCategoryId === id}
                  onChange={() => change("primaryCategoryId", id)}
                >
                  {categoryName(id)}
                </CheckField>
                <Action
                  tone="text"
                  aria-label={`Remove ${categoryName(id)}`}
                  onClick={() => onRemove(id)}
                >
                  Remove
                </Action>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <SelectField
        label="Add category"
        value=""
        disabled={!available.length}
        onChange={(event) => {
          if (event.target.value)
            change("categoryIds", [...draft.categoryIds, event.target.value]);
        }}
      >
        <option value="">
          {available.length ? "Choose a category" : "No additional categories"}
        </option>
        {available.map(({ id }) => (
          <option key={id} value={id}>
            {categoryName(id)}
          </option>
        ))}
      </SelectField>
    </Panel>
  );
}

function ProductAttributes({
  values,
  onChange,
}: {
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
}) {
  const attributes = useMasterLookup("attributes");
  const masters = new Map((attributes.data ?? []).map((item) => [item.key, item]));
  const keys = new Set([...masters.keys(), ...Object.keys(values)]);
  return (
    <Panel
      title="Attributes"
      description="Set product values using the catalogue’s attribute masters."
    >
      {attributes.isPending && (
        <p className={hint} role="status">
          Loading attribute masters…
        </p>
      )}
      {attributes.isError && (
        <QueryFailure error={attributes.error} retry={() => void attributes.refetch()} />
      )}
      {attributes.isSuccess && !keys.size && (
        <p className={hint}>Create an attribute master to add an attribute value.</p>
      )}
      <div className={formGrid}>
        {[...keys].map((key) => {
          const attribute = masters.get(key);
          const value = Object.hasOwn(values, key) ? (values[key] ?? "") : "";
          const label = attribute?.label ?? key;
          if (attribute?.type === "SELECT")
            return (
              <SelectField
                key={key}
                label={label}
                value={value}
                onChange={(event) => onChange({ ...values, [key]: event.target.value })}
              >
                <option value="">Not set</option>
                {value && !attribute.values.includes(value) && (
                  <option value={value}>{value} (previous value)</option>
                )}
                {attribute.values.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </SelectField>
            );
          return (
            <TextField
              key={key}
              label={label}
              value={value}
              onChange={(event) => onChange({ ...values, [key]: event.target.value })}
            />
          );
        })}
      </div>
    </Panel>
  );
}
