import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import CustomerPayments from '../components/CustomerPayments';
import StaffPayments from '../components/StaffPayments';
import OwnerPayments from '../components/OwnerPayments';
import CashApprovals from '../components/CashApprovals';
import { getSession } from '../services/auth';

const SUB = {
  customer: 'Pay for your membership and Personal Training, and see your payment history.',
  owner: 'Who has paid, staff payroll, and every transaction.',
  trainer: 'Your compensation, payslips and the Personal Training payments customers have made.',
  receptionist: 'Your compensation, salary history and payslips.',
  cleaner: 'Your compensation, salary history and payslips.',
};

export default function PaymentsPage() {
  const role = getSession().role;
  return (
    <Layout>
      <PageHead title="Payments" sub={SUB[role]} />
      {role === 'customer' && <CustomerPayments />}
      {role === 'owner' && <OwnerPayments />}
      {role === 'receptionist' && <CashApprovals />}
      {['receptionist', 'trainer', 'cleaner'].includes(role) && <StaffPayments />}
    </Layout>
  );
}
