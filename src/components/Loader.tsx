export default function Loader() {
  return (
    <div className="loader" data-loader role="status" aria-label="Loading">
      <p className="label">Loading</p>
      <div className="loader-bar">
        <div className="loader-fill" data-loader-fill />
      </div>
      {/* Without JavaScript nothing would ever hide the loader. */}
      <noscript>
        <style>{".loader{display:none}"}</style>
      </noscript>
    </div>
  );
}
