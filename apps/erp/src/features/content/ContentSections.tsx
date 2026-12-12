import type { ReactNode } from "react";
import {
  storeContentLimits as limits,
  type StoreBannerDto,
  type StoreContentUpdate,
  type StoreMenuChildDto,
  type StoreMenuItemDto,
  type StorePageDto,
} from "@shopbns/types";
import {
  EditorInput,
  EditorSelect,
  EditorTextarea,
  EditorToggle,
  secondaryButton,
} from "../settings/editor-ui";
import {
  DestinationEditor,
  moveAt,
  OrderActions,
  PublicationField,
  RecordList,
  referenceKey,
  ReferencePicker,
  removeAt,
  replaceAt,
  type ContentEditorContext,
} from "./ContentEditorParts";

type ContentEdit = (change: (content: StoreContentUpdate) => StoreContentUpdate) => void;
interface Props {
  draft: StoreContentUpdate;
  edit: ContentEdit;
  context: ContentEditorContext;
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 border-t border-brand-sand px-4 py-4 first-of-type:border-t-0 sm:px-5">
      <div>
        <h2 className="font-semibold text-green-800">{title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-600">{description}</p>
      </div>
      {children}
    </section>
  );
}

function toLocalInstant(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function fromLocalInstant(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (
    !Number.isFinite(date.getTime()) ||
    toLocalInstant(date.toISOString()) !== value.slice(0, 16)
  )
    return value;
  return date.toISOString();
}

export function HomepageSection({ draft, edit, context }: Props) {
  const announcement = draft.announcement;
  const changeAnnouncement = (changes: Partial<typeof announcement>) =>
    edit((current) => ({
      ...current,
      announcement: { ...current.announcement, ...changes },
    }));
  return (
    <>
      <Section
        title="Announcement bar"
        description="A short message above the store navigation. Keep it off to hide the message without deleting it."
      >
        <EditorToggle
          label="Show announcement"
          checked={announcement.active}
          change={(active) => changeAnnouncement({ active })}
        />
        <EditorInput
          label="Announcement text"
          value={announcement.text ?? ""}
          maxLength={200}
          onChange={(e) => changeAnnouncement({ text: e.currentTarget.value || null })}
        />
        <DestinationEditor
          target={announcement.target}
          context={context}
          change={(target) => changeAnnouncement({ target })}
        />
      </Section>
      <Section
        title="Homepage banners"
        description={`Add an image from the media library. Start and end are optional and use ${Intl.DateTimeFormat().resolvedOptions().timeZone} time.`}
      >
        <RecordList<StoreBannerDto>
          items={draft.banners}
          change={(banners) => edit((current) => ({ ...current, banners }))}
          limit={limits.banners}
          addLabel="Add banner"
          empty="No banners. Add one to prepare a promotion for the homepage."
          title={(banner) => banner.title || "Untitled banner"}
          create={() => ({
            id: crypto.randomUUID(),
            title: "",
            imageId: null,
            mobileImageId: null,
            target: null,
            startsAt: null,
            endsAt: null,
            status: "DRAFT",
          })}
          render={(banner, change) => (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <EditorInput
                  label="Banner title"
                  value={banner.title}
                  maxLength={120}
                  onChange={(e) => change({ ...banner, title: e.currentTarget.value })}
                />
                <PublicationField
                  value={banner.status}
                  change={(status) => change({ ...banner, status })}
                />
                <EditorInput
                  label="Starts at"
                  type="datetime-local"
                  value={toLocalInstant(banner.startsAt)}
                  onChange={(e) =>
                    change({
                      ...banner,
                      startsAt: fromLocalInstant(e.currentTarget.value),
                    })
                  }
                />
                <EditorInput
                  label="Ends at"
                  type="datetime-local"
                  value={toLocalInstant(banner.endsAt)}
                  onChange={(e) =>
                    change({ ...banner, endsAt: fromLocalInstant(e.currentTarget.value) })
                  }
                />
                <ReferencePicker
                  label="Desktop image"
                  kind="MEDIA"
                  value={banner.imageId}
                  context={context}
                  allowClear
                  select={(imageId) => change({ ...banner, imageId })}
                />
                <ReferencePicker
                  label="Mobile image (optional)"
                  kind="MEDIA"
                  value={banner.mobileImageId}
                  context={context}
                  allowClear
                  select={(mobileImageId) => change({ ...banner, mobileImageId })}
                />
              </div>
              <DestinationEditor
                target={banner.target}
                context={context}
                change={(target) => change({ ...banner, target })}
              />
            </>
          )}
        />
      </Section>
    </>
  );
}

export function FeaturedSection({ draft, edit, context }: Props) {
  const categories = draft.featuredCategories;
  const products = draft.featuredProducts;
  const editCategories = (featuredCategories: typeof categories) =>
    edit((current) => ({ ...current, featuredCategories }));
  const editProducts = (featuredProducts: string[]) =>
    edit((current) => ({ ...current, featuredProducts }));
  const labelFor = (kind: "PARENT_CATEGORY" | "CATEGORY" | "PRODUCT", id: string) => {
    const item = context.references.get(referenceKey(kind, id));
    return item
      ? `${item.label}${item.status && item.status !== "PUBLISHED" ? ` (${item.status.toLowerCase()})` : ""}`
      : `Unavailable (${id})`;
  };
  return (
    <>
      <Section
        title="Featured categories"
        description="Choose parent categories or categories. Only published selections appear in the preview."
      >
        {!categories.length && (
          <p className="text-sm text-ink-600">No featured categories yet.</p>
        )}
        <ol className="divide-y divide-brand-sand">
          {categories.map(({ kind, id }, index) => {
            const label = labelFor(kind, id);
            return (
              <li
                key={referenceKey(kind, id)}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span className="break-all">{label}</span>
                <OrderActions
                  label={label}
                  index={index}
                  count={categories.length}
                  move={(delta) => editCategories(moveAt(categories, index, delta))}
                  remove={() => editCategories(removeAt(categories, index))}
                />
              </li>
            );
          })}
        </ol>
        {categories.length < limits.featuredCategories ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {(["PARENT_CATEGORY", "CATEGORY"] as const).map((kind) => (
              <ReferencePicker
                key={kind}
                context={context}
                kind={kind}
                label={kind === "CATEGORY" ? "Add category" : "Add parent category"}
                select={(id) => {
                  if (
                    id &&
                    !categories.some((item) => item.kind === kind && item.id === id)
                  )
                    editCategories([...categories, { kind, id }]);
                }}
              />
            ))}
          </div>
        ) : (
          <p className="text-xs text-ink-600">Remove a category before adding another.</p>
        )}
      </Section>
      <Section
        title="Featured products"
        description="Pick the products you want to highlight, in display order."
      >
        {!products.length && (
          <p className="text-sm text-ink-600">No featured products yet.</p>
        )}
        <ol className="divide-y divide-brand-sand">
          {products.map((id, index) => {
            const label = labelFor("PRODUCT", id);
            return (
              <li
                key={id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span className="break-all">{label}</span>
                <OrderActions
                  label={label}
                  index={index}
                  count={products.length}
                  move={(delta) => editProducts(moveAt(products, index, delta))}
                  remove={() => editProducts(removeAt(products, index))}
                />
              </li>
            );
          })}
        </ol>
        {products.length < limits.featuredProducts ? (
          <ReferencePicker
            kind="PRODUCT"
            label="Add product"
            context={context}
            select={(id) => {
              if (id && !products.includes(id)) editProducts([...products, id]);
            }}
          />
        ) : (
          <p className="text-xs text-ink-600">Remove a product before adding another.</p>
        )}
      </Section>
    </>
  );
}
export function MenusSection({ draft, edit, context }: Props) {
  return (
    <>
      {(["HEADER", "FOOTER"] as const).map((location) => (
        <Section
          key={location}
          title={location === "HEADER" ? "Header menu" : "Footer menu"}
          description="Add a direct link or a group with child links. Draft links are excluded from the preview."
        >
          <RecordList<StoreMenuItemDto>
            items={draft.menus[location]}
            change={(items) =>
              edit((current) => ({
                ...current,
                menus: { ...current.menus, [location]: items },
              }))
            }
            limit={limits.menuItems}
            addLabel={location === "HEADER" ? "Add header item" : "Add footer item"}
            empty="No menu items in this location."
            title={(item) => item.label || "Untitled menu item"}
            create={() => ({
              id: crypto.randomUUID(),
              label: "",
              target: null,
              status: "DRAFT",
              items: [],
            })}
            render={(item, change) => (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <EditorInput
                    label="Menu label"
                    value={item.label}
                    maxLength={100}
                    onChange={(e) => change({ ...item, label: e.currentTarget.value })}
                  />
                  <PublicationField
                    value={item.status}
                    change={(status) => change({ ...item, status })}
                  />
                </div>
                <DestinationEditor
                  target={item.target}
                  context={context}
                  change={(target) => change({ ...item, target })}
                />
                <div className="space-y-2 border-t border-brand-sand pt-3">
                  <h3 className="text-sm font-semibold text-green-800">Child links</h3>
                  <RecordList<StoreMenuChildDto>
                    items={item.items}
                    change={(items) => change({ ...item, items })}
                    limit={limits.childLinks}
                    addLabel="Add child link"
                    empty="No child links."
                    title={(child) => child.label || "Untitled child link"}
                    create={() => ({
                      id: crypto.randomUUID(),
                      label: "",
                      status: "DRAFT",
                      target: { kind: "URL", value: "" },
                    })}
                    render={(child, changeChild) => (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <EditorInput
                            label="Child link label"
                            value={child.label}
                            maxLength={100}
                            onChange={(e) =>
                              changeChild({ ...child, label: e.currentTarget.value })
                            }
                          />
                          <PublicationField
                            value={child.status}
                            change={(status) => changeChild({ ...child, status })}
                          />
                        </div>
                        <DestinationEditor
                          target={child.target}
                          context={context}
                          required
                          change={(target) => {
                            if (target) changeChild({ ...child, target });
                          }}
                        />
                      </>
                    )}
                  />
                </div>
              </>
            )}
          />
        </Section>
      ))}
    </>
  );
}

export function PagesSection({ draft, edit }: Props) {
  return (
    <Section
      title="Information & policy pages"
      description="Build pages like About, Contact, Shipping and Returns using plain text and headings. Links can target a published page from any content section."
    >
      <RecordList<StorePageDto>
        items={draft.pages}
        change={(pages) => edit((current) => ({ ...current, pages }))}
        limit={limits.pages}
        addLabel="Add page"
        empty="No pages yet. Add a page to write a shop introduction or policy."
        title={(page) => page.title || "Untitled page"}
        create={() => ({
          id: crypto.randomUUID(),
          title: "",
          slug: "",
          kind: "INFO",
          status: "DRAFT",
          blocks: [],
        })}
        render={(page, change) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <EditorInput
                label="Page title"
                value={page.title}
                maxLength={120}
                onChange={(e) => change({ ...page, title: e.currentTarget.value })}
              />
              <EditorInput
                label="Page slug"
                value={page.slug}
                maxLength={80}
                onChange={(e) => change({ ...page, slug: e.currentTarget.value })}
                hint="Lowercase, e.g. shipping-and-returns."
              />
              <EditorSelect
                label="Page type"
                value={page.kind}
                onChange={(e) =>
                  change({ ...page, kind: e.currentTarget.value as StorePageDto["kind"] })
                }
              >
                <option value="INFO">Information</option>
                <option value="POLICY">Policy</option>
              </EditorSelect>
              <PublicationField
                value={page.status}
                change={(status) => change({ ...page, status })}
              />
            </div>
            <div className="space-y-3 border-t border-brand-sand pt-3">
              <h3 className="text-sm font-semibold text-green-800">Page text</h3>
              {!page.blocks.length && (
                <p className="text-xs text-ink-600">
                  A published page needs at least one paragraph.
                </p>
              )}
              <ol className="space-y-3">
                {page.blocks.map((block, index) => {
                  const label = `${block.kind === "HEADING" ? "Heading" : "Paragraph"} ${index + 1}`;
                  const updateText = (text: string) =>
                    change({
                      ...page,
                      blocks: replaceAt(page.blocks, index, { ...block, text }),
                    });
                  return (
                    <li key={index} className="space-y-2">
                      {block.kind === "HEADING" ? (
                        <EditorInput
                          label={label}
                          value={block.text}
                          maxLength={120}
                          onChange={(e) => updateText(e.currentTarget.value)}
                        />
                      ) : (
                        <EditorTextarea
                          label={label}
                          value={block.text}
                          rows={3}
                          maxLength={2000}
                          onChange={(e) => updateText(e.currentTarget.value)}
                        />
                      )}
                      <OrderActions
                        label={label.toLowerCase()}
                        index={index}
                        count={page.blocks.length}
                        move={(delta) =>
                          change({ ...page, blocks: moveAt(page.blocks, index, delta) })
                        }
                        remove={() =>
                          change({ ...page, blocks: removeAt(page.blocks, index) })
                        }
                      />
                    </li>
                  );
                })}
              </ol>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={page.blocks.length >= limits.pageBlocks}
                  onClick={() =>
                    change({
                      ...page,
                      blocks: [...page.blocks, { kind: "HEADING", text: "" }],
                    })
                  }
                >
                  Add heading
                </button>
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={page.blocks.length >= limits.pageBlocks}
                  onClick={() =>
                    change({
                      ...page,
                      blocks: [...page.blocks, { kind: "PARAGRAPH", text: "" }],
                    })
                  }
                >
                  Add paragraph
                </button>
              </div>
            </div>
          </>
        )}
      />
    </Section>
  );
}
