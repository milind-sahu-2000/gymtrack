import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import PeopleTiles from '../components/PeopleTiles';
import LeaveApprovals from '../components/LeaveApprovals';
import LeaveApply from '../components/LeaveApply';
import FrontDesk from '../components/FrontDesk';
import MyAccount from '../components/MyAccount';
import CashApprovals from '../components/CashApprovals';
import ExpiringMemberships from '../components/ExpiringMemberships';

export default function Receptionist() {
  return (
    <Layout>
      <PageHead title="Front desk" sub="Book sessions, confirm cash payments, and handle leave." />
      <PeopleTiles />
      <ExpiringMemberships />
      <CashApprovals hideWhenEmpty />
      <FrontDesk />
      <LeaveApprovals />
      <LeaveApply />
      <MyAccount />
    </Layout>
  );
}
