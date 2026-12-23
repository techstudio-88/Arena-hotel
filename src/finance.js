// Amounts are stored as numeric(12,2) in Postgres. Calculate browser display in paise.
export const paise = value => Math.round(Number(value || 0) * 100);
export const rupees = value => value / 100;
export const formatMoney = value => '₹' + Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function bookingTotals(booking, adjustments, payments, refunds) {
  const nights = Math.round((Date.parse(booking.check_out+'T00:00:00Z') - Date.parse(booking.check_in+'T00:00:00Z')) / 86400000);
  const room = nights * paise(booking.nightly_rate);
  const extra = adjustments.filter(x=>x.booking_id===booking.id && x.kind==='charge').reduce((n,x)=>n+paise(x.amount),0);
  const discounts = adjustments.filter(x=>x.booking_id===booking.id && x.kind==='discount').reduce((n,x)=>n+paise(x.amount),0);
  const received = payments.filter(x=>x.booking_id===booking.id).reduce((n,x)=>n+paise(x.amount),0);
  const refunded = refunds.filter(x=>x.booking_id===booking.id).reduce((n,x)=>n+paise(x.amount),0);
  const total = room + extra - discounts;
  return Object.fromEntries(Object.entries({room,extra,discounts,received,refunded,total,netPaid:received-refunded,balance:Math.max(0,total-received+refunded)}).map(([k,v])=>[k,rupees(v)]));
}
export const indiaDate = value => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
