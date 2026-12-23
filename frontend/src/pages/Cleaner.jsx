import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import LeaveApply from '../components/LeaveApply';
import MyAccount from '../components/MyAccount';

export default function Cleaner() {
  return (
    <Layout>
      <PageHead title="My account" sub="Your profile, pay and leave." />
      <MyAccount />
      <LeaveApply />
    </Layout>
  );
}
