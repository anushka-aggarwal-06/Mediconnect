// Typing rukne ke baad hi value update hoti hai (har key par API call nahi).
import { useEffect, useState } from 'react';
export default function useDebounce(value, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => { const t = setTimeout(() => setDebounced(value), delay); return () => clearTimeout(t); }, [value, delay]);
  return debounced;
}
