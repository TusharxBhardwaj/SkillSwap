import { Linkedin, Mail, Phone } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import { BrandLogo } from '../design-system';
import { ThemeToggle } from './ThemeToggle';

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            to="/"
            aria-label="SkillSwap home"
            className="inline-flex items-center rounded-control focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <BrandLogo size="sm" alt="SkillSwap" />
          </Link>

          <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-3">
            {import.meta.env.DEV && (
              <Link
                to="/design"
                className="hidden rounded-control px-3 py-1.5 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text sm:inline-block"
              >
                Design Gallery
              </Link>
            )}
            <Link
              to="/login"
              className="rounded-control px-3 py-1.5 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="rounded-control bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
            >
              Get started
            </Link>
            <ThemeToggle />
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-surface py-8 text-xs text-muted">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <BrandLogo size="sm" alt="SkillSwap" />
              <div>
                <p className="font-semibold text-text">SkillSwap — Peer Learning Redefined</p>
                <p>Non-monetary peer exchange • Time-zone safe • Explainable matching</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/login" className="hover:text-primary hover:underline">
                Sign in
              </Link>
              <Link to="/register" className="hover:text-primary hover:underline">
                Create account
              </Link>
              <a href="#contact" className="hover:text-primary hover:underline">
                Contact us
              </a>
            </div>
          </div>

          <div
            id="contact"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"
          >
            <span className="font-medium text-text">Contact us</span>
            <div className="flex flex-wrap items-center gap-4">
              <a
                href="mailto:bhardwajtusharbworks@gmail.com"
                className="inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                <Mail className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>bhardwajtusharbworks@gmail.com</span>
              </a>
              <a
                href="tel:+917305593931"
                className="inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                <Phone className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>+91 7305593931</span>
              </a>
              <a
                href="https://www.linkedin.com/in/tushar-bhardwaj-55a240318"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                <Linkedin className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>linkedin.com/in/tushar-bhardwaj-55a240318</span>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
