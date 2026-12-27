import { Analytics } from '@vercel/analytics/react';
import { AttuneShell } from './components/AttuneShell.tsx';

export function App() {
  return (
    <>
      <AttuneShell />
      <Analytics />
    </>
  );
}

export default App;
