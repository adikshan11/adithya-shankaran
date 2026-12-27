import { useEffect, useState } from 'react';

/* Date-based text: the page is prerendered, so work it out again once it opens (the new key replaces the built text). */
export default function Fresh({ text }: { text: () => string }) {
  const [opened, setOpened] = useState(false);
  useEffect(() => setOpened(true), []);
  return <span key={String(opened)} suppressHydrationWarning>{text()}</span>;
}
