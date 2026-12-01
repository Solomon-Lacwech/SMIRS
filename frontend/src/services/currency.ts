const ugxFormatter = new Intl.NumberFormat('en-UG', {
  maximumFractionDigits: 0,
});

export function formatUGX(amount: number) {
  return `UGX ${ugxFormatter.format(amount)}`;
}