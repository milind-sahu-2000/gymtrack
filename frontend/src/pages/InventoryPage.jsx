import { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import InventoryTable from '../components/InventoryTable';
import InventoryAdmin from '../components/InventoryAdmin';
import { api } from '../services/api';
import { getSession } from '../services/auth';

// Everyone allowed here can see what the gym has and what is under maintenance.
// Owner and receptionist can also manage maintenance, orders and stock. Customers are view-only.
export default function InventoryPage() {
  const canManage = getSession().role !== 'customer';
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');

  const load = () => api('/inventory').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function remove(item) {
    if (!window.confirm('Remove ' + item.name + ' from the inventory?')) return;
    try {
      await api('/inventory/' + item.id, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  const units = items.reduce((n, i) => n + i.quantity, 0);
  const down = items.reduce((n, i) => n + i.in_maintenance, 0);
  const stats = [['Equipment types', items.length], ['Units available', units - down], ['Under maintenance', down]];

  return (
    <Layout>
      <PageHead title="Inventory"
        sub={canManage ? 'Everything in the gym, what is being repaired, and what is on order.' : 'See what equipment is available today and what is being repaired.'} />
      {error && <p className="error c-12">{error}</p>}
      <div className="stats">
        {stats.map(([label, value]) => <div className="stat" key={label}><span>{label}</span><b>{value}</b></div>)}
      </div>
      <InventoryTable items={items} span="c-12" onRemove={canManage ? remove : undefined} />
      {canManage && <InventoryAdmin items={items} onChange={load} />}
    </Layout>
  );
}
