export default async function Flash({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; denied?: string }> }) {
  const sp = await searchParams;
  if (sp.error) return <div className="flash bad" role="alert">{sp.error}</div>;
  if (sp.denied) return <div className="flash bad" role="alert">Недостатньо прав для цього розділу</div>;
  if (sp.saved) return <div className="flash ok" role="status">Збережено</div>;
  return null;
}
