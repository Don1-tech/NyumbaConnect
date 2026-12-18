export default function LoadingDots({ label }) {
  return (
    <span className="auth-loading-dots" role="status" aria-label={label}>
      <i aria-hidden="true" />
      <i aria-hidden="true" />
      <i aria-hidden="true" />
    </span>
  );
}
