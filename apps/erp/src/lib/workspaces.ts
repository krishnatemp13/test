export const workspaces = [
  {
    to: "/catalogue",
    label: "Catalogue",
    description:
      "Maintain category masters, edit variants and prepare products for publication.",
  },
  {
    to: "/inventory",
    label: "Inventory",
    description: "Adjust quantities, review movements and preview CSV changes.",
  },
  {
    to: "/customers",
    label: "Customers",
    description: "Find customer records, manage access and keep internal notes.",
  },
  {
    to: "/wholesale",
    label: "Wholesale",
    description: "Review applications and find variants without a wholesale price.",
  },
  {
    to: "/content",
    label: "Store content",
    description: "Edit banners, menus and pages, and preview what customers will see.",
  },
  {
    to: "/search",
    label: "Search",
    description: "Test a product search, edit synonyms and check indexing progress.",
  },
  {
    to: "/settings",
    label: "Settings",
    description:
      "Manage business details, delivery, payment options and wholesale switches.",
  },
  {
    to: "/audit",
    label: "Audit history",
    description: "Review recorded changes by administrator, action or record.",
  },
] as const;
