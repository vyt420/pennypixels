import PixelGrid from '../components/PixelGrid';

export default function HomePage() {
  return (
    <section className="h-full">
      <div className="mx-auto max-w-7xl h-full px-3 sm:px-4 py-3 sm:py-4">
        <div className="mx-auto w-full max-w-[1200px] border rounded-xl2 bg-white shadow-soft overflow-hidden" style={{ height: 'calc(100svh - 64px - 24px)' }}>
          <PixelGrid />
        </div>
      </div>
    </section>
  );
}