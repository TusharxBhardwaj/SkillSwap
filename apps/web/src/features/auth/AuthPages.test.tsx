import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '../../design-system';
import { LoginPage, RegisterPage } from './AuthPages';

describe('AuthPages', () => {
  it('shows inline validation errors on empty Login submit', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => {
      expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
      expect(screen.getByText('Password is required')).toBeInTheDocument();
    });
  });

  it('renders password strength meter on RegisterPage', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <RegisterPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText('Password'), 'StrongPass123!');
    expect(screen.getByText(/Strength: Strong/i)).toBeInTheDocument();
  });

  it('displays Google OAuth error banner from query parameter on LoginPage', () => {
    render(
      <MemoryRouter initialEntries={['/login?oauth_error=cancelled']}>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/Google sign-in was cancelled/i);
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
  });
});
