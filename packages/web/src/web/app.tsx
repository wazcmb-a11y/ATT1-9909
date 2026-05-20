import { Switch, Route, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProtectedRoute } from "./components/protected-route";
import SignInPage from "./pages/sign-in";
import DashboardPage from "./pages/dashboard";
import CustomersPage from "./pages/customers";
import PassportsPage from "./pages/passports";
import PurchaseOrdersPage from "./pages/purchase-orders";
import InvoicesPage from "./pages/invoices";
import SalesLedgerPage from "./pages/sales-ledger";
import RefundsPage from "./pages/refunds";
import ChequesPage from "./pages/cheques";

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30000 } } });

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <Switch>
        <Route path="/sign-in" component={SignInPage} />
        <Route path="/">
          <ProtectedRoute><DashboardPage /></ProtectedRoute>
        </Route>
        <Route path="/customers">
          <ProtectedRoute><CustomersPage /></ProtectedRoute>
        </Route>
        <Route path="/passports">
          <ProtectedRoute><PassportsPage /></ProtectedRoute>
        </Route>
        <Route path="/purchase-orders">
          <ProtectedRoute><PurchaseOrdersPage /></ProtectedRoute>
        </Route>
        <Route path="/invoices">
          <ProtectedRoute><InvoicesPage /></ProtectedRoute>
        </Route>
        <Route path="/sales-ledger">
          <ProtectedRoute><SalesLedgerPage /></ProtectedRoute>
        </Route>
        <Route path="/refunds">
          <ProtectedRoute><RefundsPage /></ProtectedRoute>
        </Route>
        <Route path="/cheques">
          <ProtectedRoute><ChequesPage /></ProtectedRoute>
        </Route>
        <Route><Redirect to="/" /></Route>
      </Switch>
    </QueryClientProvider>
  );
}
