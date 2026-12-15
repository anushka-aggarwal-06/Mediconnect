// CANCELLATION / REFUND POLICY (pure function).
//   patient cancels >= 24h before start  -> 100% refund
//   patient cancels 2h..24h before start -> 50% refund
//   patient cancels < 2h before start    -> no refund
//   doctor / admin cancels               -> always 100% refund
const HOUR = 3600 * 1000;
const POLICY = [
  { minHours: 24, percent: 100, label: 'More than 24 hours before the visit: full refund' },
  { minHours: 2, percent: 50, label: '2 to 24 hours before the visit: 50% refund' },
  { minHours: 0, percent: 0, label: 'Less than 2 hours before the visit: no refund' },
];

function refundQuote({ startAt, amount = 0, cancelledBy = 'patient', now = Date.now() }) {
  const paid = Math.max(Number(amount) || 0, 0);
  if (cancelledBy !== 'patient') return { percent: 100, refundAmount: paid, rule: 'Cancelled by the doctor/clinic: full refund' };
  const hoursLeft = (new Date(startAt).getTime() - now) / HOUR;
  const rule = POLICY.find((p) => hoursLeft >= p.minHours) || POLICY[POLICY.length - 1];
  return { percent: rule.percent, refundAmount: Math.round((paid * rule.percent) / 100), rule: rule.label };
}

module.exports = { POLICY, refundQuote };
