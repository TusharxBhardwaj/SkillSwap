import { ArrowLeftRight, CalendarCheck, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, BrandLogo, Button, Card, MatchRing } from '../../design-system';

export function LandingPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-16 px-4 py-12 sm:px-6 sm:py-16">
      {/* Hero with glacier glow over pale mountain ridge */}
      <section className="relative overflow-hidden rounded-card border border-border bg-surface p-6 shadow-md sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-50 blur-3xl"
          style={{ background: 'radial-gradient(circle, #7CC4FF 0%, transparent 70%)' }}
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 180"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 left-0 h-32 w-full opacity-60 dark:opacity-15"
        >
          <path
            d="M0,180 L0,126 L180,58 L370,112 L590,34 L810,104 L1030,48 L1200,92 L1200,180 Z"
            fill="#E8F3FE"
          />
          <path
            d="M0,180 L0,144 L250,92 L480,136 L720,76 L960,126 L1200,96 L1200,180 Z"
            fill="#F7FAFD"
          />
        </svg>

        <div className="relative z-10 grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="absolute -inset-2 rounded-card opacity-50 blur-md"
                  style={{ background: '#7CC4FF' }}
                />
                <BrandLogo size="lg" className="relative shadow-sm" />
              </div>
              <Badge variant="primary">Peer-to-Peer Campus Learning</Badge>
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-text sm:text-[44px] sm:leading-[1.12]">
              Teach what you know. Learn what you need. No money involved.
            </h1>
          <p className="max-w-xl text-base text-muted">
            SkillSwap connects university students for reciprocal 1-on-1 and group skill exchanges.
            List what you can teach, pick what you want to learn, and match with peers using
            transparent, rule-based compatibility scoring.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/app/discover">
              <Button size="lg">Explore the App Shell</Button>
            </Link>
            {import.meta.env.DEV && (
              <Link to="/design">
                <Button variant="secondary" size="lg">
                  View Design System
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Worked Swap Example */}
        <Card className="space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <Badge variant="accent">Worked Swap Example</Badge>
            <MatchRing score={88} size="sm" />
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-control border border-border bg-surface-2 p-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Avatar name="Aisha Khan" size="sm" presence="online" />
                <div>
                  <p className="text-xs font-semibold text-text">Aisha</p>
                  <p className="text-[11px] text-muted">CS Junior</p>
                </div>
              </div>
              <p className="text-xs text-muted">
                Teaches <span className="font-medium text-text">Python</span>
              </p>
              <p className="text-xs text-muted">
                Wants <span className="font-medium text-primary">UI/UX</span>
              </p>
            </div>

            <div className="flex h-8 w-8 items-center justify-center rounded-pill bg-accent-soft text-accent-foreground dark:text-accent">
              <ArrowLeftRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Avatar name="Rohan Mehta" size="sm" presence="online" />
                <div>
                  <p className="text-xs font-semibold text-text">Rohan</p>
                  <p className="text-[11px] text-muted">Design Senior</p>
                </div>
              </div>
              <p className="text-xs text-muted">
                Teaches <span className="font-medium text-text">UI/UX</span>
              </p>
              <p className="text-xs text-muted">
                Wants <span className="font-medium text-primary">Python</span>
              </p>
            </div>
          </div>

          <ul className="space-y-1.5 text-xs text-muted">
            <li className="flex justify-between">
              <span>Reciprocal skill fit</span>
              <span className="font-mono tabular-nums text-text">40 / 40</span>
            </li>
            <li className="flex justify-between">
              <span>Availability overlap (3h 20m / wk)</span>
              <span className="font-mono tabular-nums text-text">17 / 20</span>
            </li>
            <li className="flex justify-between">
              <span>Proficiency, format &amp; category alignment</span>
              <span className="font-mono tabular-nums text-text">31 / 35</span>
            </li>
          </ul>
        </Card>
        </div>
      </section>

      {/* How It Works */}
      <section className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-text">How SkillSwap works</h2>
          <p className="text-sm text-muted">
            Built around reciprocity, time-zone correctness, and verified campus trust.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card className="space-y-2">
            <div className="inline-flex rounded-control bg-primary-soft p-2 text-primary">
              <Sparkles className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-text">1. List skills &amp; availability</h3>
            <p className="text-sm text-muted">
              Pick canonical skills you can teach and want to learn, set proficiency levels, and
              mark weekly availability in your own time zone.
            </p>
          </Card>

          <Card className="space-y-2">
            <div className="inline-flex rounded-control bg-accent-soft p-2 text-accent-foreground dark:text-accent">
              <ArrowLeftRight className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-text">2. Inspect explained matches</h3>
            <p className="text-sm text-muted">
              Every match score shows a deterministic component breakdown so you know exactly why
              two schedules and skill sets fit.
            </p>
          </Card>

          <Card className="space-y-2">
            <div className="inline-flex rounded-control bg-primary-soft p-2 text-primary">
              <CalendarCheck className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-text">3. Connect, schedule &amp; review</h3>
            <p className="text-sm text-muted">
              Send a connection request, book conflict-free sessions with `.ics` export, chat in
              real time, and leave verified post-session reviews.
            </p>
          </Card>
        </div>
      </section>

      {/* Trust */}
      <section className="rounded-card border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-primary" strokeWidth={1.5} />
            <div>
              <h2 className="text-lg font-semibold text-text">Campus-verified trust</h2>
              <p className="text-sm text-muted">
                Institution email verification, consent-based connections, user blocking, and
                completed-session-only reviews keep exchanges safe.
              </p>
            </div>
          </div>
          <Link to="/app/discover">
            <Button variant="secondary">Open App Preview</Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
