'use client';
// "Add a buyer": the short form used from the Buyers page, the Dashboard and anywhere else.
import { useAdmin, findDuplicate } from './store';
import { Modal, RecordForm, ask } from './ui';
import { BUYER_QUICK_FIELDS } from './forms';

export default function AddBuyer({ onClose, onAdded, openAfter = true }) {
  const { data, create, say, go } = useAdmin();
  return (
    <Modal title="Add a buyer" onClose={onClose}>
      <p className="muted small">Just the basics. Add what they want and the rest on their page whenever you have it.</p>
      <RecordForm fields={BUYER_QUICK_FIELDS} initial={{ status: 'Active' }} onCancel={onClose} submitLabel="Add buyer"
        onSubmit={async (v) => {
          const dup = findDuplicate(data.buyers, v);
          if (dup && await ask({ title: `${dup.name} is already a buyer`, body: `${dup.phone ? `${dup.phone}. ` : ''}Open their page instead of adding them twice?`, ok: 'Open their page', cancel: 'Add anyway' })) { onClose(); go(`/admin/buyers/${dup.id}`); return; }
          const b = await create('buyers', { referrer: 'None', pays: 'New', status: 'Active', ...v });
          say(`${b.name} added. They'll show up when you record a sale.`);
          onClose();
          if (onAdded) onAdded(b); else if (openAfter) go(`/admin/buyers/${b.id}`);
        }} />
    </Modal>
  );
}
