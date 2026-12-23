import React from 'react';

const dayLabel = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const WD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

// 14-day room tape chart: rows are rooms, columns are days, cells are active bookings.
export function TapeChart({ bookings, rooms, onSelect }) {
  const days = Array.from({ length: 14 }, (_, i) => dayLabel(i));
  const active = bookings.filter(b => ['confirmed', 'checked_in'].includes(b.status));
  const cellBooking = (roomId, dayIso) => active.find(b => b.room_id === roomId && b.check_in <= dayIso && dayIso < b.check_out);
  if (!rooms.length) return <p>No rooms yet. Add rooms to see the calendar.</p>;
  return <div className="tape-wrap">
    <div className="tape-legend"><span className="dot reserved" /> Confirmed <span className="dot occupied" /> In-house <span className="tape-hint">Click a bar for the booking statement.</span></div>
    <div className="tape-scroll">
      <table className="tape-table">
        <thead><tr><th className="tape-room-col">ROOM</th>{days.map((d, i) => <th key={i} className={i === 0 ? 'tape-today' : ''}>{WD[d.getDay()]}<small>{d.getDate()}/{d.getMonth() + 1}</small></th>)}</tr></thead>
        <tbody>{rooms.map(r => <tr key={r.id}>
          <td className="tape-room-col"><strong>{r.number}</strong><small>{r.room_type}</small></td>
          {days.map((d, i) => { const isoDay = iso(d); const b = cellBooking(r.id, isoDay); return <td key={i} className={i === 0 ? 'tape-today' : ''}>
            {b ? <button className={'tape-bar ' + (b.status === 'checked_in' ? 'occupied' : 'reserved')} title={`${b.guest_name} · ${b.check_in} → ${b.check_out}`} onClick={() => onSelect?.(b)}>
              {(isoDay === b.check_in || i === 0) ? b.guest_name : '·'}
            </button> : (r.housekeeping === 'out_of_order' ? <span className="tape-block" title="Out of order" /> : null)}
          </td>; })}</tr>)}</tbody>
      </table>
    </div>
  </div>;
}
