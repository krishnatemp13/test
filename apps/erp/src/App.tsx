import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ErpLayout } from "./layouts/ErpLayout";
import { DashboardPage } from "./routes/DashboardPage";
import { LoginPage } from "./routes/LoginPage";
import { SetupTotpPage } from "./routes/SetupTotpPage";
import { VerifyTotpPage } from "./routes/VerifyTotpPage";

const CataloguePage = lazy(() =>
  import("./features/catalogue/CataloguePage").then(({ CataloguePage }) => ({
    default: CataloguePage,
  })),
);
const InventoryPage = lazy(() =>
  import("./features/inventory/InventoryPage").then(({ InventoryPage }) => ({
    default: InventoryPage,
  })),
);
const CustomersPage = lazy(() =>
  import("./features/customers/CustomersPage").then(({ CustomersPage }) => ({
    default: CustomersPage,
  })),
);
const WholesalePage = lazy(() =>
  import("./features/customers/WholesalePage").then(({ WholesalePage }) => ({
    default: WholesalePage,
  })),
);
const ContentPage = lazy(() =>
  import("./features/content/ContentPage").then(({ ContentPage }) => ({
    default: ContentPage,
  })),
);
const SearchPage = lazy(() =>
  import("./features/search/SearchPage").then(({ SearchPage }) => ({
    default: SearchPage,
  })),
);
const SettingsPage = lazy(() =>
  import("./features/settings/SettingsPage").then(({ SettingsPage }) => ({
    default: SettingsPage,
  })),
);
const AuditPage = lazy(() =>
  import("./features/audit/AuditPage").then(({ AuditPage }) => ({ default: AuditPage })),
);

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/setup-2fa" element={<SetupTotpPage />} />
      <Route path="/verify-2fa" element={<VerifyTotpPage />} />
      <Route element={<ErpLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="catalogue" element={<CataloguePage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="wholesale" element={<WholesalePage />} />
        <Route path="content" element={<ContentPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="audit" element={<AuditPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
