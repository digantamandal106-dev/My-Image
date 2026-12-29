import { Link } from 'react-router-dom';
import { isConfigured } from '../services/firebase';
import { useAuth } from '../hooks/useAuth';

export default function HomePage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="landing-page">
      <header className="top-nav">
        <div className="top-nav-inner">
          <Link to="/" className="nav-brand">
            <span className="nav-brand-mark" aria-hidden="true">M</span>
            <span>My_Image</span>
          </Link>

          <nav className="nav-actions" aria-label="Primary navigation">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn-primary btn-sm">
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm">
                  Sign in
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Get Started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="landing-main">
        <section className="hero-section">
          <span className="badge">Cloud Image Hosting Platform</span>
          <h1 className="hero-title">
            Host, organize, and share images with built-in ownership control.
          </h1>
          <p className="hero-subtitle">
            Upload JPG, PNG, and WebP assets through signed backend uploads,
            manage metadata in Cloud Firestore, and keep every account isolated
            with Firebase Authentication.
          </p>

          <div className="hero-cta">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn-primary btn-inline">
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link to="/register" className="btn btn-primary btn-inline">
                  Create Free Account
                </Link>
                <Link to="/login" className="btn btn-secondary btn-inline">
                  Sign in
                </Link>
              </>
            )}
          </div>

          {!isConfigured && (
            <div className="alert alert-warning hero-notice" role="status">
              Firebase client config is not loaded yet. Copy{' '}
              <code>frontend/.env.example</code> to <code>frontend/.env</code>{' '}
              to enable authentication and gallery features.
            </div>
          )}
        </section>

        <section className="features-grid" aria-label="Platform features">
          <article className="feature-card">
            <h3>Secure Authentication</h3>
            <p>
              Email/Password and Google OAuth powered by Firebase Auth with
              owner-scoped Firestore profile protection.
            </p>
          </article>
          <article className="feature-card">
            <h3>Signed Cloud Uploads</h3>
            <p>
              Direct-to-Cloudinary uploads authorized by a backend signing API
              with format checks, progress tracking, cancellation, and retry.
            </p>
          </article>
          <article className="feature-card">
            <h3>Fast Image Management</h3>
            <p>
              Paginated gallery with optimized thumbnails, instant URL copying,
              inline renaming, preview modal, and coordinated deletion.
            </p>
          </article>
        </section>

        <section className="stack-strip" aria-label="Core stack">
          <span>React + Vite</span>
          <span>Firebase Authentication</span>
          <span>Cloud Firestore</span>
          <span>Cloud Functions Gen 2</span>
          <span>Cloudinary</span>
        </section>
      </main>

      <footer className="landing-footer">
        <p>My_Image · Open-source SaaS Image Hosting Architecture</p>
      </footer>
    </div>
  );
}
