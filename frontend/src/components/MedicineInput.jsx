import { useEffect, useState } from 'react';
import useDebounce from '../hooks/useDebounce';
import * as medicineService from '../services/medicineService';

// Autocomplete from the medicine database (HTML <datalist>). onPick gives the doctor a default dosage suggestion.
export default function MedicineInput({ value, onChange, onPick, id, ...rest }) {
  const [options, setOptions] = useState([]);
  const q = useDebounce(value, 250);
  useEffect(() => {
    let off = false;
    if (q && q.length >= 2) medicineService.search(q).then((m) => !off && setOptions(m)).catch(() => {});
    return () => { off = true; };
  }, [q]);
  const handle = (e) => {
    onChange(e.target.value);
    const hit = options.find((o) => o.name === e.target.value);
    if (hit) onPick?.(hit);
  };
  return (<><input className="form-control" list={`${id}-list`} value={value} onChange={handle} autoComplete="off" {...rest} />
    <datalist id={`${id}-list`}>{options.map((o) => <option key={o.id} value={o.name}>{o.generic} · {o.category}</option>)}</datalist></>);
}
