import WithdrawPage from '../components/WithdrawPage.jsx';
import playStoreLogo from '../images/playstore.jpg';

export default function WithdrawPlayStore() {
  return (
    <WithdrawPage
      method="playstore"
      title="Play Store Redeem"
      submitLabel="Generate Play Store Redeem Code"
      topLogo={playStoreLogo}
      topLogoAlt="Google Play Store"
    />
  );
}
