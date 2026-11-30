// useReducer + Context: poori app me notifications (success / error) dikhane ke liye.
import { createContext, useCallback, useContext, useMemo, useReducer } from 'react';

const ToastContext = createContext(null);
let nextId = 1;

function reducer(state, action) {
  switch (action.type) {
    case 'ADD': return [...state, action.toast];
    case 'REMOVE': return state.filter((t) => t.id !== action.id);
    default: return state;
  }
}

export function ToastProvider({ children }) {
  const [toasts, dispatch] = useReducer(reducer, []);
  const remove = useCallback((id) => dispatch({ type: 'REMOVE', id }), []);
  const push = useCallback((type, message) => {
    const id = nextId++;
    dispatch({ type: 'ADD', toast: { id, type, message } });
    setTimeout(() => dispatch({ type: 'REMOVE', id }), 4500);
  }, []);
  const api = useMemo(() => ({ toasts, remove, success: (m) => push('success', m), error: (m) => push('danger', m), info: (m) => push('info', m) }), [toasts, remove, push]);
  return <ToastContext.Provider value={api}>{children}</ToastContext.Provider>;
}
export const useToast = () => useContext(ToastContext);
