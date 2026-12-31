import Link from "next/link";

export function SiteHeader({ viewer }: { viewer: string }) {
  return (
    <header className="site">
      <div className="wrap bar">
        <Link className="brand" href="/">
          <img src="/favicon.svg" alt="" />
          Modularium Academy
        </Link>
        <nav className="main" aria-label="Academy">
          <Link href="/kurse">Kurse</Link>
          <Link href="/assistent">Assistent</Link>
          <Link href="/inhalte">Inhalte</Link>
          <a href="https://www.modularium.io/">modularium.io</a>
        </nav>
        <p className="who">{viewer}</p>
      </div>
    </header>
  );
}
