// The manager lives in the layout so it stays mounted while you move between pages:
// no re-login check, no reloading every table, no flash.
import AdminApp from '@/components/admin/AdminApp';
import './admin.css';

export const dynamic = 'force-dynamic';

export default function AdminLayout({ children }) {
  return (
    <>
      <AdminApp />
      {children}
    </>
  );
}
