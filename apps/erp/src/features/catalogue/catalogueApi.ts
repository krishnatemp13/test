import { useQuery } from "@tanstack/react-query";
import type {
  AttributeCreate,
  AttributeDto,
  CategoryCreate,
  CategoryDto,
  CatalogueProductPreview,
  MediaListResponse,
  MediaUploadResponse,
  ParentCategoryCreate,
  ParentCategoryDto,
  ProductCreate,
  ProductDto,
  ProductSummaryDto,
  VariantCreate,
} from "@shopbns/types";
import { api } from "../../lib/api";

export const statuses = [
  "DRAFT",
  "PUBLISHED",
  "ARCHIVED",
] as const satisfies readonly ProductDto["status"][];
export type Status = ProductDto["status"];
export type VariantStatus = Variant["status"];
export type MasterKind = "parents" | "categories" | "attributes";
export type CatalogueKind = MasterKind | "products";

interface Versioned {
  id: string;
  version: number;
}

export type Parent = ParentCategoryDto;
export type Category = CategoryDto;
export type Attribute = AttributeDto;
export type AttributeFields = AttributeCreate;
export type Product = ProductDto;
export type ProductFields = ProductCreate;
export type Media = Product["media"][number];
export type OptionDefinition = Product["optionDefinitions"][number];
export type Variant = Product["variants"][number];
export type VariantFields = VariantCreate;

export interface PublicationProblem {
  code: string;
  message: string;
}

type Masters = { parents: Parent; categories: Category; attributes: Attribute };
type CatalogueItems = Masters & { products: ProductSummaryDto };
type MasterWrite = {
  parents: ParentCategoryCreate;
  categories: CategoryCreate;
  attributes: AttributeCreate;
};

export function changedFields<T extends object>(before: T, after: T): Partial<T> {
  return Object.fromEntries(
    (Object.keys(after) as (keyof T)[])
      .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      .map((key) => [key, after[key]]),
  ) as Partial<T>;
}

interface ListParams {
  q?: string;
  status?: Status | "";
  page: number;
  pageSize: number;
  parentId?: string;
  categoryId?: string;
}

interface Results<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

const root = "/admin/catalogue";
const idPart = encodeURIComponent;
const json = (method: "POST" | "PATCH", data: object): RequestInit => ({
  method,
  body: JSON.stringify(data),
});

export const listKey = (kind: CatalogueKind) => ["catalogue", kind, "list"] as const;
export const lookupKey = (kind: MasterKind) => ["catalogue", kind, "lookup"] as const;
export const detailKey = (kind: CatalogueKind, id: string | null) =>
  ["catalogue", kind, "detail", id] as const;

export function listCatalogue<K extends CatalogueKind>(
  kind: K,
  params: ListParams,
  signal?: AbortSignal,
) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  return api<Results<CatalogueItems[K]>>(`${root}/${kind}?${search}`, { signal });
}

export function useMasterLookup<K extends MasterKind>(kind: K, enabled = true) {
  return useQuery({
    queryKey: lookupKey(kind),
    enabled,
    queryFn: async ({ signal }) => {
      const items = new Map<string, Masters[K]>();
      let page = 1;
      while (true) {
        const result = await listCatalogue(kind, { page, pageSize: 100 }, signal);
        for (const item of result.items) items.set(item.id, item);
        if (!result.items.length || page * result.pageSize >= result.total) break;
        page += 1;
      }
      return [...items.values()];
    },
  });
}

export function getMaster<K extends MasterKind>(
  kind: K,
  id: string,
  signal?: AbortSignal,
) {
  return api<Masters[K]>(`${root}/${kind}/${idPart(id)}`, { signal });
}

export function saveMaster<K extends MasterKind>(
  kind: K,
  data: MasterWrite[K],
  existing?: Versioned & Partial<MasterWrite[K]>,
) {
  return existing
    ? api<Masters[K]>(
        `${root}/${kind}/${idPart(existing.id)}`,
        json("PATCH", {
          ...changedFields<Partial<MasterWrite[K]>>(existing, data),
          version: existing.version,
        }),
      )
    : api<Masters[K]>(`${root}/${kind}`, json("POST", data));
}

const productPath = (id: string) => `${root}/products/${idPart(id)}`;

export const getProduct = (id: string, signal?: AbortSignal) =>
  api<Product>(productPath(id), { signal });
export const getRetailPreview = (id: string, signal?: AbortSignal) =>
  api<CatalogueProductPreview>(`${productPath(id)}/preview`, { signal });

export const mediaListKey = ["catalogue", "media", "list"] as const;
export function listMedia(q: string, cursor: string | null, signal?: AbortSignal) {
  const params = new URLSearchParams({ limit: "12" });
  if (q) params.set("q", q);
  if (cursor) params.set("cursor", cursor);
  return api<MediaListResponse>(`/admin/media?${params}`, { signal });
}
export const saveProduct = (data: ProductFields, existing?: Product) =>
  existing
    ? api<Product>(
        productPath(existing.id),
        json("PATCH", { ...changedFields(existing, data), version: existing.version }),
      )
    : api<Product>(`${root}/products`, json("POST", data));
export const getPublicationProblems = (id: string) =>
  api<{ problems: PublicationProblem[] }>(`${productPath(id)}/publish-check`);
export const setProductStatus = (product: Versioned, status: Status) =>
  api<Product>(
    `${productPath(product.id)}/status`,
    json("POST", { version: product.version, status }),
  );
export const duplicateProduct = (id: string) =>
  api<Product>(`${productPath(id)}/duplicate`, json("POST", {}));

export const createVariant = (id: string, data: VariantFields) =>
  api<Product>(`${productPath(id)}/variants`, json("POST", data));
export const editVariant = (
  id: string,
  variant: Versioned,
  data: Partial<VariantFields>,
) =>
  api<Product>(
    `${productPath(id)}/variants/${idPart(variant.id)}`,
    json("PATCH", { ...data, version: variant.version }),
  );

export function uploadMedia(file: File, alt: string) {
  const form = new FormData();
  form.append("file", file);
  form.append("alt", alt.trim());
  // The ERP API client lets the browser set the multipart boundary for FormData.
  return api<MediaUploadResponse>("/admin/media", { method: "POST", body: form });
}
