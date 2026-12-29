import { Link } from 'react-router-dom';
import { isConfigured } from '../services/firebase';
import { useAuth } from '../hooks/useAuth';

export default function HomePage() {
  const { isAuthenticated } = useAuth();

  return (
    <main className="foundation-shell">
      <section className="foundation-card">
        <span className="badge">Phase 2 Authentication</span>
        <h1>Multi-User Image Hosting SaaS Platform</h1>
        <p>
          Firebase Authentication and protected user profile management are
          ready.
        </p>
        <div className="status-box">
          <strong>Firebase Client Config:</strong>{' '}
          {isConfigured
            ? 'Loaded from environment variables'
            : 'Pending .env configuration (copy frontend/.env.example to frontend/.env)'}
        </div>
        <div className="home-actions">
          {isAuthenticated ? (
            <Link to="/dashboard" className="btn btn-primary btn-inline">
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-primary btn-inline">
                Sign in
              </Link>
              <Link to="/register" className="btn btn-secondary btn-inline">
                Create account
              </Link>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
