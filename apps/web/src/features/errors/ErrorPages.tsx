import { Link } from 'react-router-dom';
import { BrandLogo, Button, Card } from '../../design-system';

export function NotFoundPage() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center p-6">
      <Card className="max-w-md text-center">
        <div className="mb-3 flex justify-center">
          <BrandLogo size="md" />
        </div>
        <p className="font-mono text-xs font-semibold text-primary">404</p>
        <h1 className="mt-2 text-2xl font-semibold text-text">Page not found</h1>
        <p className="mt-2 text-sm text-muted">
          The page you are looking for does not exist or has been moved.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to="/">
            <Button>Back to home</Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}

export function ForbiddenPage() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center p-6">
      <Card className="max-w-md text-center">
        <div className="mb-3 flex justify-center">
          <BrandLogo size="md" />
        </div>
        <p className="font-mono text-xs font-semibold text-danger">403</p>
        <h1 className="mt-2 text-2xl font-semibold text-text">Access restricted</h1>
        <p className="mt-2 text-sm text-muted">
          You do not have permission to view this page.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to="/">
            <Button variant="secondary">Return home</Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}
