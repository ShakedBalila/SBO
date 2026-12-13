export default function LoadingWorkspace() {
  return <section className="workspace-skeleton" role="status" aria-label="טעינת המסך">
    <div className="workspace-skeleton-title" aria-hidden="true"/>
    <div className="workspace-skeleton-actions" aria-hidden="true"><div/><div/></div>
    <div className="workspace-skeleton-panel" aria-hidden="true"/>
  </section>;
}
