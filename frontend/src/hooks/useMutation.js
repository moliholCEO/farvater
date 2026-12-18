import { useState } from 'react';

export function useMutation() {
  const [status, setStatus] = useState({});
  async function run(action, message) {
    setStatus({ busy: true });
    try {
      await action();
      setStatus({ message });
    } catch (error) {
      setStatus({ error: error.message });
    }
  }
  return { ...status, run };
}

export function fields(form) {
  return Object.fromEntries(new FormData(form));
}
