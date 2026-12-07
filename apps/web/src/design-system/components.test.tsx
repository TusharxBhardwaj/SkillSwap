import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  Input,
  MatchRing,
  RatingStars,
  Switch,
  Tabs,
  TagInput,
  ToastProvider,
} from './index';
import { LandingPage } from '../features/landing/LandingPage';
import { DesignGalleryPage } from '../features/design/DesignGalleryPage';

describe('Design system components', () => {
  it('Button supports variants, loading, and click', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <>
        <Button onClick={onClick}>Save</Button>
        <Button loading>Saving</Button>
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Saving' })).toBeDisabled();
  });

  it('Input links label and error alert accessibly', () => {
    render(<Input label="University Email" error="Required field" />);
    const input = screen.getByLabelText('University Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Required field');
  });

  it('Checkbox and Switch toggle via keyboard/click', async () => {
    const user = userEvent.setup();
    const onCheck = vi.fn();
    const onSwitch = vi.fn();
    render(
      <>
        <Checkbox label="Accept terms" checked={false} onCheckedChange={onCheck} />
        <Switch label="Discoverable" checked={false} onCheckedChange={onSwitch} />
      </>,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Accept terms' }));
    await user.click(screen.getByRole('switch', { name: 'Discoverable' }));
    expect(onCheck).toHaveBeenCalledWith(true);
    expect(onSwitch).toHaveBeenCalledWith(true);
  });

  it('TagInput adds and removes tags', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    const onRemove = vi.fn();
    render(
      <TagInput
        label="Skills"
        tags={[{ id: '1', label: 'Python' }]}
        suggestions={[{ id: '2', label: 'React' }]}
        onAdd={onAdd}
        onRemove={onRemove}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Remove Python' }));
    expect(onRemove).toHaveBeenCalledWith('1');
  });

  it('Tabs, DataTable, MatchRing, Badge, and RatingStars render cleanly', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Badge variant="primary">Verified</Badge>
        <MatchRing score={85} />
        <RatingStars rating={4} showValue />
        <Tabs
          items={[
            { value: 'a', label: 'Tab A', content: <p>Panel A</p> },
            { value: 'b', label: 'Tab B', content: <p>Panel B</p> },
          ]}
        />
        <DataTable
          data={[{ id: '1', name: 'Python' }]}
          keyExtractor={(r) => r.id}
          columns={[{ key: 'name', header: 'Skill', render: (r) => r.name }]}
        />
      </>,
    );
    expect(screen.getByText('85%')).toBeInTheDocument();
    expect(screen.getByText('Panel A')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Tab B' }));
    expect(screen.getByText('Panel B')).toBeInTheDocument();
  });

  it('LandingPage has zero axe accessibility violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });

  it('DesignGalleryPage has zero axe accessibility violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <ToastProvider>
          <DesignGalleryPage />
        </ToastProvider>
      </MemoryRouter>,
    );
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});
