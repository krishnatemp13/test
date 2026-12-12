import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  detailKey,
  getMaster,
  listKey,
  lookupKey,
  saveMaster,
  useMasterLookup,
  type Attribute,
  type AttributeFields,
  type Category,
  type MasterKind,
  type Media,
  type Parent,
  type Status,
} from "./catalogueApi";
import { MediaLibraryPicker, MediaUpload, mediaUrl } from "./MediaEditor";
import {
  Action,
  ActionFeedback,
  CheckField,
  Panel,
  QueryFailure,
  SelectField,
  StatusOptions,
  TextArea,
  TextField,
  catalogueKey,
  formGrid,
  hint,
  nonnegativeInteger,
  sortOrderLimit,
  splitLines,
  useAction,
  useEditorGuard,
  type EditorGuard,
} from "./controls";

export interface EditorProps {
  id: string | null;
  initialParentId?: string;
  onSaved: (id: string, message: string) => void;
  onGuard: EditorGuard;
}

type MasterProps = EditorProps & { kind: MasterKind };

export function MasterEditor({ kind, id, ...props }: MasterProps) {
  const details = useQuery({
    queryKey: detailKey(kind, id),
    queryFn: ({ signal }) => getMaster(kind, id!, signal),
    enabled: id !== null,
    staleTime: 0,
  });
  if (id && (details.isPending || (details.isFetching && !details.isFetchedAfterMount)))
    return (
      <p role="status" className={hint}>
        Loading record…
      </p>
    );
  if (id && details.isError)
    return <QueryFailure error={details.error} retry={() => void details.refetch()} />;
  if (kind === "attributes")
    return <AttributeForm initial={details.data as Attribute | undefined} {...props} />;
  return (
    <TaxonomyForm
      kind={kind}
      initial={details.data as Parent | Category | undefined}
      {...props}
    />
  );
}

function TaxonomyForm({
  kind,
  initial,
  initialParentId,
  onSaved,
  onGuard,
}: Omit<EditorProps, "id"> & {
  kind: "parents" | "categories";
  initial?: Parent | Category;
}) {
  const client = useQueryClient();
  const parents = useMasterLookup("parents", kind === "categories");
  const attributes = useMasterLookup("attributes", kind === "categories");
  const action = useAction();
  const [record, setRecord] = useState(initial);
  const [draft, setDraft] = useState(() => ({
    name: initial?.name ?? "",
    slug: initial?.slug ?? "",
    description: initial?.description ?? "",
    seoTitle: initial?.seoTitle ?? "",
    seoDescription: initial?.seoDescription ?? "",
    imageId: initial?.imageId ?? null,
    status: initial?.status ?? ("DRAFT" as Status),
    order: String(initial?.sortOrder ?? 0),
    showInMenu: initial && "showInMenu" in initial ? initial.showInMenu : true,
    parentId:
      initial && "parentId" in initial ? initial.parentId : (initialParentId ?? ""),
    filterKeys: initial && "filterKeys" in initial ? (initial.filterKeys ?? []) : [],
  }));
  const [baseline, setBaseline] = useState(() => JSON.stringify(draft));
  const [image, setImage] = useState<Media | null>(null);
  const [editingImage, setEditingImage] = useState(false);
  const [uploading, setUploading] = useState(false);
  const dirty = JSON.stringify(draft) !== baseline;
  useEditorGuard(dirty || editingImage, onGuard, !!action.pending || uploading);

  function field<K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (editingImage || action.pending || (record && !dirty)) return;
    if (
      draft.status === "ARCHIVED" &&
      record?.status !== "ARCHIVED" &&
      !window.confirm(
        `Archive this ${kind === "parents" ? "parent category" : "category"}?`,
      )
    )
      return;
    void action.run("Saving record…", async () => {
      const name = draft.name.trim();
      if (!name) throw new Error("Enter a name.");
      if (kind === "categories" && !draft.parentId)
        throw new Error("Choose a parent category.");
      const common = {
        name,
        ...(draft.slug.trim() ? { slug: draft.slug.trim() } : {}),
        ...(draft.description.trim() || record
          ? { description: draft.description.trim() }
          : {}),
        ...(draft.seoTitle.trim() || record
          ? { seoTitle: draft.seoTitle.trim() || null }
          : {}),
        ...(draft.seoDescription.trim() || record
          ? { seoDescription: draft.seoDescription.trim() || null }
          : {}),
        ...(draft.imageId || record ? { imageId: draft.imageId } : {}),
        status: draft.status,
        sortOrder: nonnegativeInteger(draft.order, "Sort order", 0, sortOrderLimit),
      };
      const saved =
        kind === "parents"
          ? await saveMaster(
              "parents",
              { ...common, showInMenu: draft.showInMenu },
              record && "showInMenu" in record ? record : undefined,
            )
          : await saveMaster(
              "categories",
              { ...common, parentId: draft.parentId, filterKeys: draft.filterKeys },
              record && "parentId" in record ? record : undefined,
            );
      client.setQueryData(detailKey(kind, saved.id), saved);
      void client.invalidateQueries({ queryKey: listKey(kind) });
      void client.invalidateQueries({ queryKey: lookupKey(kind) });
      void client.invalidateQueries({
        queryKey: listKey(kind === "parents" ? "categories" : "products"),
      });
      if (kind === "parents")
        void client.invalidateQueries({ queryKey: lookupKey("categories") });
      const message = `${kind === "parents" ? "Parent category" : "Category"} ${record ? "saved" : "created"}.`;
      if (!record) onSaved(saved.id, message);
      else {
        const next = {
          ...draft,
          name: saved.name,
          slug: saved.slug,
          status: saved.status,
          order: String(saved.sortOrder),
          imageId: saved.imageId ?? null,
        };
        setRecord(saved);
        setDraft(next);
        setBaseline(JSON.stringify(next));
        return message;
      }
    });
  }

  const availableFilters = new Map(
    (attributes.data ?? []).map((attribute) => [attribute.key, attribute.label]),
  );
  for (const key of draft.filterKeys)
    if (!availableFilters.has(key)) availableFilters.set(key, key);

  return (
    <form onSubmit={submit} className="space-y-4">
      <ActionFeedback {...action} />
      <fieldset disabled={!!action.pending} className="min-w-0 space-y-4">
        <Panel title="Details">
          {kind === "categories" && (
            <>
              <SelectField
                label="Parent category"
                value={draft.parentId}
                onChange={(event) => field("parentId", event.target.value)}
                required
              >
                <option value="">Choose a parent category</option>
                {draft.parentId &&
                  !parents.data?.some(({ id }) => id === draft.parentId) && (
                    <option value={draft.parentId}>
                      {initial && "parent" in initial
                        ? initial.parent?.name
                        : "Current parent category"}
                    </option>
                  )}
                {parents.data?.map(({ id, name, status }) => (
                  <option key={id} value={id}>
                    {name}
                    {status === "ARCHIVED" ? " (archived)" : ""}
                  </option>
                ))}
              </SelectField>
              {parents.isPending && (
                <p role="status" className={hint}>
                  Loading parent categories…
                </p>
              )}
              {parents.isError && (
                <QueryFailure
                  error={parents.error}
                  retry={() => void parents.refetch()}
                />
              )}
              {parents.data?.length === 0 && (
                <p className={hint}>Create a parent category before adding a category.</p>
              )}
            </>
          )}
          <div className={formGrid}>
            <TextField
              label="Name"
              value={draft.name}
              onChange={(event) => field("name", event.target.value)}
              required
            />
            <TextField
              label="Slug"
              value={draft.slug}
              onChange={(event) => field("slug", event.target.value)}
              placeholder={record ? undefined : "Generated from the name if left blank"}
              required={!!record}
            />
          </div>
          <TextArea
            label="Description"
            value={draft.description}
            onChange={(event) => field("description", event.target.value)}
          />
          <div className={formGrid}>
            <SelectField
              label="Status"
              value={draft.status}
              onChange={(event) => field("status", event.target.value as Status)}
            >
              <StatusOptions />
            </SelectField>
            <TextField
              label="Sort order"
              type="number"
              min="0"
              max={sortOrderLimit}
              step="1"
              value={draft.order}
              onChange={(event) => field("order", event.target.value)}
              required
            />
          </div>
          <p className={hint}>Lower sort numbers appear first.</p>
          {kind === "parents" && (
            <CheckField
              checked={draft.showInMenu}
              onChange={(event) => field("showInMenu", event.target.checked)}
            >
              Show in navigation menu
            </CheckField>
          )}
        </Panel>
        {kind === "categories" && (
          <Panel
            title="Product filters"
            description="Choose the attribute masters customers can use to filter products in this category."
          >
            {attributes.isPending && (
              <p role="status" className={hint}>
                Loading attribute masters…
              </p>
            )}
            {attributes.isError && (
              <QueryFailure
                error={attributes.error}
                retry={() => void attributes.refetch()}
              />
            )}
            {attributes.isSuccess && !availableFilters.size && (
              <p className={hint}>Create an attribute master to enable a filter here.</p>
            )}
            <div className="grid gap-x-4 sm:grid-cols-2">
              {[...availableFilters].map(([key, label]) => (
                <CheckField
                  key={key}
                  checked={draft.filterKeys.includes(key)}
                  onChange={(event) =>
                    field(
                      "filterKeys",
                      event.target.checked
                        ? [...draft.filterKeys, key]
                        : draft.filterKeys.filter((item) => item !== key),
                    )
                  }
                >
                  {label}
                </CheckField>
              ))}
            </div>
          </Panel>
        )}
        <Panel title="Category image">
          {draft.imageId && (
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {image?.id === draft.imageId && image.url && (
                <img
                  src={mediaUrl(image.url)}
                  alt={image.alt ?? ""}
                  className="h-16 w-16 rounded-sm bg-ink-100 object-cover"
                />
              )}
              <span className={hint}>Image attached</span>
              <Action
                tone="text"
                disabled={editingImage}
                onClick={() => field("imageId", null)}
              >
                Remove image
              </Action>
            </div>
          )}
          <MediaUpload
            onUploaded={(next) => {
              setImage(next);
              field("imageId", next.id);
            }}
            onEditingChange={setEditingImage}
            onBusyChange={setUploading}
          />
          <MediaLibraryPicker
            label="Choose category image from library"
            onPick={(next) => {
              setImage(next);
              field("imageId", next.id);
            }}
          />
        </Panel>
        <Panel title="Search metadata">
          <TextField
            label="SEO title"
            value={draft.seoTitle}
            onChange={(event) => field("seoTitle", event.target.value)}
          />
          <TextArea
            label="SEO description"
            value={draft.seoDescription}
            onChange={(event) => field("seoDescription", event.target.value)}
          />
        </Panel>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Action
          tone="primary"
          type="submit"
          disabled={editingImage || !!action.pending || (!!record && !dirty)}
        >
          {action.pending ??
            (record
              ? "Save changes"
              : kind === "parents"
                ? "Create parent category"
                : "Create category")}
        </Action>
        {editingImage && (
          <p className={hint}>
            Upload the selected image or clear its selection before saving.
          </p>
        )}
      </div>
    </form>
  );
}

function AttributeForm({
  initial,
  onSaved,
  onGuard,
}: Omit<EditorProps, "id"> & { initial?: Attribute }) {
  const client = useQueryClient();
  const action = useAction();
  const [record, setRecord] = useState(initial);
  const [draft, setDraft] = useState(() => ({
    key: initial?.key ?? "",
    label: initial?.label ?? "",
    type: initial?.type ?? "TEXT",
    values: (initial?.values ?? []).join("\n"),
  }));
  const [baseline, setBaseline] = useState(() => JSON.stringify(draft));
  const dirty = JSON.stringify(draft) !== baseline;
  useEditorGuard(dirty || !!action.pending, onGuard);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (action.pending || (record && !dirty)) return;
    void action.run("Saving attribute…", async () => {
      const values = draft.type === "SELECT" ? splitLines(draft.values) : [];
      const data: AttributeFields = {
        key: catalogueKey(draft.key, "Attribute key"),
        label: draft.label.trim(),
        type: draft.type,
        values,
      };
      if (!data.key || !data.label) throw new Error("Enter a key and label.");
      if (data.type === "SELECT" && !data.values.length)
        throw new Error("Enter at least one choice for a select attribute.");
      const saved = await saveMaster("attributes", data, record);
      client.setQueryData(detailKey("attributes", saved.id), saved);
      void client.invalidateQueries({ queryKey: listKey("attributes") });
      void client.invalidateQueries({ queryKey: lookupKey("attributes") });
      if (!record) onSaved(saved.id, "Attribute created.");
      else {
        const next = {
          key: saved.key,
          label: saved.label,
          type: saved.type,
          values: (saved.values ?? []).join("\n"),
        };
        setRecord(saved);
        setDraft(next);
        setBaseline(JSON.stringify(next));
        return "Attribute saved.";
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ActionFeedback {...action} />
      <fieldset disabled={!!action.pending} className="min-w-0">
        <Panel title="Attribute definition">
          <div className={formGrid}>
            <TextField
              label="Label"
              required
              value={draft.label}
              onChange={(event) => setDraft({ ...draft, label: event.target.value })}
            />
            <TextField
              label="Key"
              required
              value={draft.key}
              onChange={(event) => setDraft({ ...draft, key: event.target.value })}
            />
          </div>
          <SelectField
            label="Type"
            value={draft.type}
            onChange={(event) =>
              setDraft({ ...draft, type: event.target.value as AttributeFields["type"] })
            }
          >
            <option value="TEXT">Text</option>
            <option value="SELECT">Select</option>
          </SelectField>
          {draft.type === "SELECT" && (
            <>
              <TextArea
                label="Choices (one per line)"
                required
                value={draft.values}
                onChange={(event) => setDraft({ ...draft, values: event.target.value })}
              />
              <p className={hint}>Product editors can choose one of these values.</p>
            </>
          )}
        </Panel>
      </fieldset>
      <Action
        tone="primary"
        type="submit"
        disabled={!!action.pending || (!!record && !dirty)}
      >
        {action.pending ?? (record ? "Save changes" : "Create attribute")}
      </Action>
    </form>
  );
}
