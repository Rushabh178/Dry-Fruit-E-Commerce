import { accounting } from '../../services/admin/accountingApi.js';
import ReasonDialog from './ReasonDialog.jsx';

export default function UnpostDialog({ rec, onClose, onDone }) {
  return (
    <ReasonDialog title={`Unpost ${rec.number}?`} confirm="Unpost" danger success={`${rec.number} is open again.`} run={(reason) => accounting.reconUnpost(rec._id, reason)} onClose={onClose} onDone={onDone}>
      <p className="text-sm text-stone-600">The reconciliation goes back to “In progress” so it can be corrected and posted again. Journal entries it posted for bank fees or interest are removed until you post it again. The figures as posted stay in the change history.</p>
    </ReasonDialog>
  );
}
