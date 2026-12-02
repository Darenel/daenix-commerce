import { Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/Dashboard';
import { InventoryPage } from './pages/Inventory';
import { NewOrderPage } from './pages/NewOrder';
import { NotificationsPage } from './pages/Notifications';
import { OrderDetailPage } from './pages/OrderDetail';
import { OrdersPage } from './pages/Orders';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="orders/new" element={<NewOrderPage />} />
        <Route path="orders/:id" element={<OrderDetailPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route
          path="*"
          element={
            <section className="page">
              <h1>Page not found</h1>
              <p><Link to="/">Back to dashboard</Link></p>
            </section>
          }
        />
      </Route>
    </Routes>
  );
}
