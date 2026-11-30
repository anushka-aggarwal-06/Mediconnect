// CUSTOM HOOK: data fetch + loading + error ek jagah. deps badlte hi dobara fetch hota hai.
import { useEffect, useState } from 'react';
import { getErrorMessage } from '../services/api';

export default function useFetch(fetcher, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;                         // component hat gaya ho to state update mat karo
    setState((s) => ({ ...s, loading: true, error: '' }));
    fetcher()
      .then((data) => !cancelled && setState({ data, loading: false, error: '' }))
      .catch((err) => !cancelled && setState({ data: null, loading: false, error: getErrorMessage(err) }));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { ...state, reload: () => setTick((t) => t + 1) };
}
