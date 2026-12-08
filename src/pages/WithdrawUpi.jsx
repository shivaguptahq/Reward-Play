import WithdrawPage from '../components/WithdrawPage.jsx';

export default function WithdrawUpi() {
  return (
    <WithdrawPage
      method="upi"
      title="UPI Withdrawal"
      destinationLabel="UPI ID"
      destinationPlaceholder="example@upi"
      submitLabel="Withdraw"
    />
  );
}
