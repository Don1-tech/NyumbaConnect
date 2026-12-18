import '../../../../js/password-strength.js';

export default function PasswordStrengthIndicator({ password, visible }) {
  if (!visible) return null;

  const result = globalThis.PasswordStrength.evaluate(password);

  return (
    <div className="auth-password-strength">
      <div className="auth-password-strength__track" aria-hidden="true">
        <span
          className={`auth-password-strength__fill auth-password-strength__fill--${result.color}`}
          style={{ width: `${result.score}%` }}
        />
      </div>
      <ul className="auth-password-strength__requirements" aria-label="Password requirements">
        {result.requirements.map(requirement => (
          <li
            className={requirement.met ? 'is-met' : ''}
            key={requirement.id}
            aria-live="polite"
            aria-atomic="true"
          >
            <span className="auth-password-strength__check" aria-hidden="true">
              {requirement.met ? '✓' : ''}
            </span>
            <span className="auth-password-strength__label">{requirement.label}</span>
            <span className="auth-sr-only">
              {requirement.met ? 'Satisfied' : 'Not yet satisfied'}
            </span>
          </li>
        ))}
      </ul>
      {!result.withinByteLimit && (
        <p className="auth-password-strength__limit" role="alert">
          Password cannot exceed 72 UTF-8 bytes.
        </p>
      )}
    </div>
  );
}
