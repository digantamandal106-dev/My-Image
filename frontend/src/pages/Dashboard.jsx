import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { logoutUser } from '../services/authService';

export default function Dashboard() {
  const {
    currentUser,
    userProfile,
    profileLoading,
    profileError,
    refreshProfile,
  } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');

  async function handleLogout() {
    setError('');
    setLoggingOut(true);
    try {
      await logoutUser();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message);
      setLoggingOut(false);
    }
  }

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <div>
          <span className="badge">Phase 2 Verified Session</span>
          <h1>Account Dashboard</h1>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-inline"
          onClick={handleLogout}
          disabled={loggingOut}
        >
          {loggingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </header>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {profileError && (
        <div className="alert alert-error" role="alert">
          <strong>Firestore Profile Error:</strong> {profileError}{' '}
          <button
            type="button"
            className="btn btn-secondary btn-inline"
            onClick={refreshProfile}
            disabled={profileLoading}
          >
            {profileLoading ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      )}

      <section className="dashboard-grid">
        <article className="foundation-card">
          <h2>Firestore User Profile</h2>
          {profileLoading ? (
            <div className="auth-loading" role="status" aria-live="polite">
              <div className="spinner" aria-hidden="true" />
              <p>Loading Firestore profile...</p>
            </div>
          ) : userProfile ? (
            <dl className="profile-list">
              <div>
                <dt>Display Name</dt>
                <dd>{userProfile.displayName ?? '—'}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{userProfile.email || '—'}</dd>
              </div>
              <div>
                <dt>Firebase UID</dt>
                <dd className="mono">{userProfile.uid}</dd>
              </div>
              <div>
                <dt>Plan</dt>
                <dd>{userProfile.plan}</dd>
              </div>
              <div>
                <dt>Role</dt>
                <dd>{userProfile.role}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{userProfile.status}</dd>
              </div>
            </dl>
          ) : (
            <div className="alert alert-error" role="alert">
              No Firestore profile document found for UID{' '}
              <span className="mono">{currentUser?.uid || 'unknown'}</span>.
            </div>
          )}
        </article>

        <article className="foundation-card">
          <h2>Next Phase</h2>
          <p>
            Authentication and Firestore user profile management are active.
            Image upload and management features will be implemented in Phase 3.
          </p>
        </article>
      </section>
    </main>
  );
}
