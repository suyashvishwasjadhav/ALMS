import { useEffect, useRef, useState } from 'react';

import { testsService } from '../services/testsService';

/**
 * Polls test generation status. Uses a ref for onComplete so the interval is not
 * reset on every parent re-render (which caused flaky polling and controlled-input churn).
 */
export function useTestGenerationPolling(taskId, onComplete) {
  const [status, setStatus] = useState(taskId ? 'generating' : null);
  const timer = useRef(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!taskId) return undefined;

    const poll = () => {
      testsService.getGenerationStatus(taskId)
        .then((res) => {
          const data = res.data?.data ?? res.data;
          setStatus(data?.status);
          if (data?.status === 'complete' || data?.status === 'failed') {
            clearInterval(timer.current);
            timer.current = null;
            const cb = onCompleteRef.current;
            if (cb) cb(data.status, data);
          }
        })
        .catch(() => {
          clearInterval(timer.current);
          timer.current = null;
          setStatus('failed');
          const cb = onCompleteRef.current;
          if (cb) cb('failed', { status: 'failed', error: 'Could not reach the server.' });
        });
    };

    poll();
    timer.current = setInterval(poll, 3000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [taskId]);

  return status;
}
