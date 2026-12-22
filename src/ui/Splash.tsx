export function Splash({ error }: { error: string | null }) {
  return (
    <div className="splash" role={error ? 'alert' : 'status'}>
      <p className="splash-title">Universe ASCII</p>
      {error ? (
        <>
          <p>The solar system could not be loaded.</p>
          <p className="muted">{error}</p>
          <button type="button" className="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </>
      ) : (
        <p className="muted">Loading planet positions…</p>
      )}
    </div>
  );
}
