import WithdrawPage from '../components/WithdrawPage.jsx';

export default function WithdrawPayPal() {
  return (
    <WithdrawPage
      method="paypal"
      title="PayPal Withdrawal"
      destinationLabel="PayPal ID"
      destinationPlaceholder="name@example.com"
      submitLabel="Withdraw"
    />
  );
}
