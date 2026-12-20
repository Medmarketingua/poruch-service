export default async function Flash({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; denied?: string; msg?: string; warn?: string }> }) {
  const sp = await searchParams;
  if (sp.error) return <div className="flash bad" role="alert">{sp.error}</div>;
  if (sp.denied) return <div className="flash bad" role="alert">Недостатньо прав для цього розділу</div>;
  return (
    <>
      {sp.warn && <div className="flash warn" role="alert">{sp.warn}</div>}
      {sp.msg ? <div className="flash ok" role="status">{sp.msg}</div> : sp.saved ? <div className="flash ok" role="status">Збережено</div> : null}
    </>
  );
}
