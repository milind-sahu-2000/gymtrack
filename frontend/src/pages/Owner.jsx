import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import PeopleTiles from '../components/PeopleTiles';
import LeaveApprovals from '../components/LeaveApprovals';
import FrontDesk from '../components/FrontDesk';
import MyAccount from '../components/MyAccount';
import CashApprovals from '../components/CashApprovals';
import ExpiringMemberships from '../components/ExpiringMemberships';

export default function Owner() {
  return (
    <Layout>
      <PageHead title="Owner dashboard" sub="Today's sessions, cash payments, leave requests and your team at a glance." />
      <PeopleTiles />
      <ExpiringMemberships />
      <CashApprovals hideWhenEmpty />
      <FrontDesk />
      <LeaveApprovals />
      <MyAccount />
    </Layout>
  );
}
