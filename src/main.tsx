import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const dispatchQuotaExceeded = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const win = window as unknown as Record<string, unknown>;
const prevAuthFailure =
  typeof win.gm_authFailure === 'function' ? (win.gm_authFailure as () => void) : null;
win.gm_authFailure = () => {
  dispatchQuotaExceeded();
  if (prevAuthFailure) prevAuthFailure();
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  if (
    args.some(
      (a) =>
        typeof a === 'string' &&
        (a.includes('OverQuotaMapError') || a.includes('QuotaExceededError'))
    )
  ) {
    dispatchQuotaExceeded();
  }
  origConsoleError.apply(console, args);
};

createRoot(document.getElementById('root')!).render(<App />);
