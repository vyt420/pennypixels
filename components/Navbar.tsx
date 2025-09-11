"use client";
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

const tabs = [
  { href: '/', label: 'Grid' },
  { href: '/buy', label: 'Buy' },
  { href: '/marketplace', label: 'Marketplace' },
  { href: '/community', label: 'Community' },
  { href: '/account', label: 'My Account' },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="h-16 border-b bg-white/80 backdrop-blur sticky top-0 z-50">
      <div className="mx-auto max-w-7xl h-full px-3 sm:px-4 flex items-center justify-between">
        <Link href="/" className="text-xl font-semibold">PennyPixels</Link>

        {/* desktop nav */}
        <nav className="hidden md:flex gap-2">
          {tabs.map(t => {
            const active = pathname === t.href;
            return (
              <Link key={t.href} href={t.href}
                className={`px-3 py-1.5 rounded-xl2 border transition shadow-sm ${active ? 'bg-brand text-white border-brand' : 'bg-white hover:bg-neutral-50 border-neutral-200'}`}>
                {t.label}
              </Link>
            );
          })}
        </nav>

        {/* mobile hamburger */}
        <button aria-label="Menu" className="md:hidden px-3 py-2 rounded-xl2 border shadow-sm"
                onClick={() => setOpen(v => !v)}>☰</button>
      </div>

      {/* mobile menu panel */}
      {open && (
        <div className="md:hidden border-t bg-white">
          <nav className="mx-auto max-w-7xl px-3 py-2 grid grid-cols-2 gap-2">
            {tabs.map(t => {
              const active = pathname === t.href;
              return (
                <Link key={t.href} href={t.href}
                  className={`px-3 py-2 rounded-xl2 border text-sm shadow-sm ${active ? 'bg-brand text-white border-brand' : 'bg-white hover:bg-neutral-50 border-neutral-200'}`}
                  onClick={() => setOpen(false)}>
                  {t.label}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}