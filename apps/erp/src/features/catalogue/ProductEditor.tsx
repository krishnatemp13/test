import { useId, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createVariant,
  detailKey,
  duplicateProduct,
  editVariant,
  getProduct,
  getPublicationProblems,
  listKey,
  saveProduct,
  setProductStatus,
  type Media,
  type Product,
  type PublicationProblem,
  type Status,
  type Variant,
  type VariantFields,
} from "./catalogueApi";
import { ImageOrder, MediaLibraryPicker, MediaUpload } from "./MediaEditor";
import { RetailPreview } from "./RetailPreview";
import type { EditorProps } from "./MasterEditor";
import {
  ProductFieldsEditor,
  makeProductDraft,
  productPayload,
  type ProductDraft,
} from "./ProductFieldsEditor";
import {
  VariantEditor,
  VariantList,
  moveVariant,
  nextVariantSortOrder,
} from "./VariantEditor";
import {
  Action,
  ActionFeedback,
  Badge,
  Banner,
  Panel,
  QueryFailure,
  hint,
  useAction,
  useEditorGuard,
} from "./controls";

export function ProductEditor({ id, ...props }: EditorProps) {
  const details = useQuery({
    queryKey: detailKey("products", id),
    queryFn: ({ signal }) => getProduct(id!, signal),
    enabled: id !== null,
    staleTime: 0,
  });
  if (id && (details.isPending || (details.isFetching && !details.isFetchedAfterMount)))
    return (
      <p role="status" className={hint}>
        Loading product…
      </p>
    );
  if (id && details.isError)
    return <QueryFailure error={details.error} retry={() => void details.refetch()} />;
  return <ProductForm initial={details.data} {...props} />;
}

const indexMedia = (media: Media[] = []) =>
  Object.fromEntries(media.map((item) => [item.id, item]));

function ProductForm({
  initial,
  onGuard,
  onSaved,
}: Omit<EditorProps, "id"> & { initial?: Product }) {
  const client = useQueryClient();
  const action = useAction();
  const previewId = useId();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [product, setProduct] = useState(initial);
  const [draft, setDraft] = useState(() => makeProductDraft(initial));
  const [baseline, setBaseline] = useState(() => JSON.stringify(draft));
  const [media, setMedia] = useState(() => indexMedia(initial?.media));
  const [editingImage, setEditingImage] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [variantEdit, setVariantEdit] = useState<{ id: string | null } | null>(null);
  const [variantDirty, setVariantDirty] = useState(false);
  const [problems, setProblems] = useState<PublicationProblem[] | null>(null);
  const dirty = JSON.stringify(draft) !== baseline;
  const busy = !!action.pending;
  const actionDisabled = dirty || editingImage || uploading || busy || !!variantEdit;
  useEditorGuard(dirty || editingImage || variantDirty, onGuard, busy || uploading);

  function field<K extends keyof ProductDraft>(name: K, value: ProductDraft[K]) {
    setDraft((previous) => ({ ...previous, [name]: value }));
  }

  function remember(next: Product) {
    client.setQueryData(detailKey("products", next.id), next);
    void client.invalidateQueries({ queryKey: listKey("products") });
  }

  function accept(next: Product) {
    remember(next);
    const refreshed = makeProductDraft(next);
    setProduct(next);
    setDraft(refreshed);
    setBaseline(JSON.stringify(refreshed));
    setMedia((previous) => ({ ...previous, ...indexMedia(next.media) }));
    setProblems(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (editingImage || busy || variantEdit || (product && !dirty)) return;
    void action.run("Saving product…", async () => {
      const saved = await saveProduct(productPayload(draft, product), product);
      if (!product) {
        remember(saved);
        onSaved(saved.id, "Product draft created.");
      } else {
        accept(saved);
        return "Product saved.";
      }
    });
  }

  async function check(id: string) {
    setProblems(null);
    const result = await getPublicationProblems(id);
    setProblems(result.problems);
    return result.problems;
  }

  function changeStatus(status: Status) {
    if (!product || actionDisabled) return;
    if (status === "ARCHIVED" && !window.confirm(`Archive ${product.name}?`)) return;
    void action.run(
      status === "PUBLISHED"
        ? "Checking publication requirements…"
        : "Updating product status…",
      async () => {
        if (status === "PUBLISHED" && (await check(product.id)).length) return;
        accept(await setProductStatus(product, status));
        return status === "PUBLISHED"
          ? "Product published."
          : status === "ARCHIVED"
            ? "Product archived."
            : "Product moved to draft.";
      },
    );
  }

  function duplicate() {
    if (!product || actionDisabled) return;
    void action.run("Duplicating product…", async () => {
      const copy = await duplicateProduct(product.id);
      remember(copy);
      onSaved(copy.id, "Draft copy created.");
    });
  }

  function saveVariant(data: () => VariantFields) {
    if (!product || !variantEdit || busy) return;
    void action.run("Saving variant…", async () => {
      const existing = product.variants.find(({ id }) => id === variantEdit.id);
      if (variantEdit.id && !existing)
        throw new Error(
          "This variant is no longer available. Reopen the product and try again.",
        );
      const next = existing
        ? await editVariant(product.id, existing, data())
        : await createVariant(product.id, data());
      accept(next);
      setVariantEdit(null);
      return existing ? "Variant saved." : "Variant created.";
    });
  }

  function archiveVariant(variant: Variant) {
    if (!product || actionDisabled || !window.confirm(`Archive variant ${variant.sku}?`))
      return;
    void action.run("Archiving variant…", async () => {
      accept(await editVariant(product.id, variant, { status: "ARCHIVED" }));
      return "Variant archived.";
    });
  }

  function attachImage(item: Media) {
    setMedia((previous) => ({ ...previous, [item.id]: item }));
    setDraft((previous) =>
      previous.mediaIds.includes(item.id)
        ? previous
        : { ...previous, mediaIds: [...previous.mediaIds, item.id] },
    );
  }

  let publishDate: string | undefined;
  if (product?.publishedAt) {
    const date = new Date(product.publishedAt);
    if (!Number.isNaN(date.valueOf()))
      publishDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(
        date,
      );
  }

  return (
    <div className="space-y-4">
      <ActionFeedback {...action} />
      {product && (
        <Panel title="Publication">
          <div className="flex flex-wrap items-center gap-3">
            <Badge status={product.status} />
            {publishDate && <p className={hint}>Published {publishDate}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {product.status !== "PUBLISHED" && (
              <Action
                tone="primary"
                disabled={actionDisabled}
                onClick={() => changeStatus("PUBLISHED")}
              >
                Publish
              </Action>
            )}
            {product.status === "PUBLISHED" && (
              <Action disabled={actionDisabled} onClick={() => changeStatus("DRAFT")}>
                Unpublish
              </Action>
            )}
            {product.status === "ARCHIVED" && (
              <Action disabled={actionDisabled} onClick={() => changeStatus("DRAFT")}>
                Restore to draft
              </Action>
            )}
            <Action
              disabled={actionDisabled}
              onClick={() =>
                void action.run("Checking publication requirements…", async () => {
                  await check(product.id);
                })
              }
            >
              Check readiness
            </Action>
            <Action disabled={actionDisabled} onClick={duplicate}>
              Duplicate as draft
            </Action>
            <Action
              disabled={busy}
              aria-expanded={previewOpen}
              aria-controls={previewId}
              onClick={() => setPreviewOpen(!previewOpen)}
            >
              {previewOpen ? "Hide retail preview" : "Preview retail details"}
            </Action>
            {product.status !== "ARCHIVED" && (
              <Action
                tone="danger"
                disabled={actionDisabled}
                onClick={() => changeStatus("ARCHIVED")}
              >
                Archive
              </Action>
            )}
          </div>
          {(dirty || editingImage || variantEdit) && (
            <p className={hint}>
              Save or finish your current edit before using publication actions.
            </p>
          )}
          {!dirty &&
            !editingImage &&
            problems !== null &&
            (problems.length ? (
              <Banner tone="warning">
                <p className="font-semibold">Publication is blocked</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {problems.map(({ code, message }, index) => (
                    <li key={`${code}-${index}`}>{message}</li>
                  ))}
                </ul>
              </Banner>
            ) : (
              <Banner tone="success">All publication checks passed.</Banner>
            ))}
          <div id={previewId} hidden={!previewOpen}>
            {previewOpen && <RetailPreview id={product.id} version={product.version} />}
          </div>
        </Panel>
      )}
      <form className="space-y-4" onSubmit={submit}>
        <fieldset className="min-w-0 space-y-4" disabled={busy || !!variantEdit}>
          <ProductFieldsEditor
            draft={draft}
            change={field}
            editing={!!product}
            onRemoveCategory={(id) =>
              setDraft((previous) => ({
                ...previous,
                categoryIds: previous.categoryIds.filter((item) => item !== id),
                primaryCategoryId:
                  previous.primaryCategoryId === id ? null : previous.primaryCategoryId,
              }))
            }
          />
          <Panel
            title="Product images"
            description="The first image is the cover. Drag the grip or use Earlier and Later, then save the product to keep the order."
          >
            <ImageOrder
              ids={draft.mediaIds}
              media={media}
              onChange={(ids) => field("mediaIds", ids)}
            />
            <MediaUpload
              onEditingChange={setEditingImage}
              onBusyChange={setUploading}
              onUploaded={attachImage}
            />
            <MediaLibraryPicker
              label="Add product image from library"
              onPick={attachImage}
              exclude={draft.mediaIds}
            />
          </Panel>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Action
            tone="primary"
            type="submit"
            disabled={busy || editingImage || !!variantEdit || (!!product && !dirty)}
          >
            {action.pending ?? (product ? "Save product" : "Create draft")}
          </Action>
          {editingImage && (
            <p className={hint}>
              Upload the selected image or clear its selection before saving.
            </p>
          )}
          {!product && (
            <p className={hint}>
              Save the draft to add variants and check publication readiness.
            </p>
          )}
        </div>
      </form>
      {product &&
        (variantEdit ? (
          <VariantEditor
            key={variantEdit.id ?? "new"}
            variant={product.variants.find(({ id }) => id === variantEdit.id)}
            definitions={product.optionDefinitions}
            nextOrder={nextVariantSortOrder(product.variants)}
            busy={busy}
            onGuard={setVariantDirty}
            onSave={saveVariant}
            onCancel={(changed) => {
              if (!changed || window.confirm("Discard your unsaved variant changes?"))
                setVariantEdit(null);
            }}
          />
        ) : (
          <>
            <VariantList
              variants={product.variants}
              disabled={actionDisabled || product.status === "ARCHIVED"}
              onAdd={() => setVariantEdit({ id: null })}
              onEdit={(id) => setVariantEdit({ id })}
              onArchive={archiveVariant}
              onMove={(id, direction) => {
                if (actionDisabled) return;
                void action.run("Moving variant…", async () => {
                  await moveVariant(product, id, direction, accept);
                  return "Variant order updated.";
                });
              }}
            />
            {product.status === "ARCHIVED" ? (
              <p className={hint}>Restore this product to draft to edit variants.</p>
            ) : (
              (dirty || editingImage) && (
                <p className={hint}>Save product changes before editing variants.</p>
              )
            )}
          </>
        ))}
    </div>
  );
}
