import { setMode, useMode } from '../theme';

// Sun and moon, with a knob resting on the current one.
export default function ModeToggle() {
  const dark = useMode() === 'dark';
  return (
    <button type="button" className="mode" role="switch" aria-checked={dark} aria-label="Dark mode"
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setMode(dark ? 'light' : 'dark')}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle className="solid" cx="10" cy="10" r="3.5" />
        <path d="M10 2.500v1.500M10 16v1.500M2.500 10H4M16 10h1.500M4.700 4.700l1 1M14.300 14.300l1 1M4.700 15.300l1-1M14.300 5.700l1-1" />
      </svg>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path className="solid" d="M16 11.800A6.500 6.500 0 0 1 8.200 4a6.500 6.500 0 1 0 7.800 7.800Z" /></svg>
    </button>
  );
}
