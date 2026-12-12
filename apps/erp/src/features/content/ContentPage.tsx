import { useState } from "react";
import {
  storeContentLimits,
  StoreContentUpdateBody,
  type ContentReferenceOption,
  type StoreContentDto,
  type StoreContentUpdate,
} from "@shopbns/types";
import {
  EditorActions,
  EditorError,
  EditorHeading,
  EditorLoadState,
  secondaryButton,
} from "../settings/editor-ui";
import { useStoreEditor } from "../settings/use-store-editor";
import { referenceKey } from "./ContentEditorParts";
import { ContentPreview } from "./ContentPreview";
import {
  FeaturedSection,
  HomepageSection,
  MenusSection,
  PagesSection,
} from "./ContentSections";

const description =
  "Prepare the homepage, menus and store pages, then check what customers would see.";
const sections = {
  Homepage: HomepageSection,
  Featured: FeaturedSection,
  Menus: MenusSection,
  Pages: PagesSection,
};
type SectionName = keyof typeof sections;
const labels: Record<string, string> = {
  announcement: "Announcement",
  banners: "Homepage banner",
  featuredCategories: "Featured category",
  featuredProducts: "Featured product",
  menus: "Menus",
  HEADER: "Header",
  FOOTER: "Footer",
  items: "Child link",
  pages: "Pages",
  status: "Publication",
  startsAt: "Start time",
  endsAt: "End time",
  target: "Destination",
  value: "Selection",
  imageId: "Desktop image",
  mobileImageId: "Mobile image",
  title: "Title",
  slug: "Slug",
  label: "Label",
  text: "Text",
  blocks: "Page text",
};

function toDraft({
  id: _id,
  updatedAt: _updatedAt,
  references: _references,
  ...data
}: StoreContentDto): StoreContentUpdate {
  return data;
}

function buildBody(draft: StoreContentUpdate): string {
  const result = StoreContentUpdateBody.safeParse({
    ...draft,
    announcement: {
      ...draft.announcement,
      text: draft.announcement.text?.trim() || null,
    },
  });
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path
      .map((key) => (typeof key === "number" ? String(key + 1) : (labels[key] ?? key)))
      .join(" / ");
    throw new Error(
      `${field ? `${field}: ` : ""}${issue?.message ?? "Check the content and try again."}`,
    );
  }
  const body = JSON.stringify(result.data);
  if (new TextEncoder().encode(body).byteLength > storeContentLimits.bodyBytes)
    throw new Error("Shorten the content before saving (90 KB maximum).");
  return body;
}

export function ContentPage() {
  const editor = useStoreEditor("/admin/content", toDraft, buildBody);
  const [section, setSection] = useState<SectionName>("Homepage");
  const [preview, setPreview] = useState(false);
  const [recent, setRecent] = useState<Record<string, ContentReferenceOption>>({});
  const { draft, saved } = editor;
  if (!draft || !saved)
    return (
      <div className="max-w-7xl space-y-4">
        <EditorHeading title="Store content" description={description} />
        <EditorLoadState {...editor} />
      </div>
    );

  const references = new Map(Object.entries(recent));
  saved.references.forEach((item) =>
    references.set(referenceKey(item.kind, item.id), item),
  );
  const context = {
    references,
    pages: draft.pages,
    remember: (item: ContentReferenceOption) =>
      setRecent((current) => ({ ...current, [referenceKey(item.kind, item.id)]: item })),
  };
  const CurrentSection = sections[section];

  return (
    <form
      className="max-w-7xl space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void editor.save();
      }}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <EditorHeading title="Store content" description={description} />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={secondaryButton}
            aria-expanded={preview}
            onClick={() => setPreview(!preview)}
          >
            {preview ? "Hide preview" : "Preview saved content"}
          </button>
          <EditorActions {...editor} />
        </div>
      </header>
      {editor.error && <EditorError>{editor.error}</EditorError>}
      <div
        className={`grid gap-5 ${preview ? "xl:grid-cols-[minmax(0,1fr)_minmax(18rem,25rem)]" : ""}`}
      >
        <fieldset
          disabled={editor.saving}
          className="min-w-0 rounded-sm border border-brand-sand bg-white"
        >
          <legend className="sr-only">Edit store content</legend>
          <nav
            aria-label="Content sections"
            className="flex flex-wrap border-b border-brand-sand bg-brand-cream px-2 pt-1"
          >
            {(Object.keys(sections) as SectionName[]).map((name) => (
              <button
                key={name}
                type="button"
                className={`min-h-11 border-b-2 px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 ${section === name ? "border-green-700 text-green-800" : "border-transparent text-ink-600 hover:text-green-800"}`}
                aria-pressed={section === name}
                onClick={() => setSection(name)}
              >
                {name}
              </button>
            ))}
          </nav>
          <CurrentSection draft={draft} edit={editor.edit} context={context} />
        </fieldset>
        {preview && <ContentPreview version={saved.version} dirty={editor.dirty} />}
      </div>
    </form>
  );
}
