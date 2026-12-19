import Link from 'next/link';

export default function NotFound() {
  return (
    <main style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', padding: '2rem', textAlign: 'center' }}>
      <div style={{ display: 'grid', gap: '1rem', justifyItems: 'center' }}>
        <img src="/brand/logo-lockup.webp" alt="Stride Physical Therapy" width={200} height={63} />
        <h1>Page not found</h1>
        <p>This admin page doesn’t exist.</p>
        <Link href="/overview">Go to the overview</Link>
      </div>
    </main>
  );
}
