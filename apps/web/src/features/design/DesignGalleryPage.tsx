import * as React from 'react';
import { Calendar, Plus, Users } from 'lucide-react';
import {
  Avatar,
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Checkbox,
  Chip,
  Combobox,
  CommandPalette,
  DataTable,
  DateTimePicker,
  Dialog,
  Dropdown,
  EmptyState,
  ErrorState,
  IconButton,
  InfiniteList,
  Input,
  MatchRing,
  Pagination,
  Popover,
  ProgressBar,
  RadioGroup,
  RatingStars,
  Select,
  Sheet,
  Skeleton,
  Slider,
  StatCard,
  Stepper,
  Switch,
  Tabs,
  TagInput,
  Textarea,
  Tooltip,
  WeekCalendar,
  useToast,
  type TagOption,
} from '../../design-system';
import { ThemeToggle } from '../../routes/ThemeToggle';

const SKILL_SUGGESTIONS: TagOption[] = [
  { id: 'py', label: 'Python' },
  { id: 'ux', label: 'UI/UX Design' },
  { id: 'ts', label: 'TypeScript' },
  { id: 'sql', label: 'PostgreSQL' },
];

export function DesignGalleryPage() {
  const { notify } = useToast();
  const [text, setText] = React.useState('');
  const [selectVal, setSelectVal] = React.useState('video');
  const [comboVal, setComboVal] = React.useState('py');
  const [tags, setTags] = React.useState<TagOption[]>([SKILL_SUGGESTIONS[0]!]);
  const [checked, setChecked] = React.useState(true);
  const [switched, setSwitched] = React.useState(true);
  const [radioVal, setRadioVal] = React.useState('one_to_one');
  const [sliderVal, setSliderVal] = React.useState(4);
  const [date, setDate] = React.useState('2026-12-01');
  const [time, setTime] = React.useState('18:00');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [rating, setRating] = React.useState(4);
  const [page, setPage] = React.useState(1);
  const [chipSelected, setChipSelected] = React.useState(true);

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Design Gallery' }]} />
          <h1 className="text-2xl font-semibold text-text">The Exchange — Component Gallery</h1>
          <p className="text-sm text-muted">
            Development-only verification route for tokens, states, keyboard focus, and dark mode.
          </p>
        </div>
        <ThemeToggle />
      </div>

      {/* Buttons */}
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-text">Buttons &amp; IconButtons</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
          <IconButton label="Add item" variant="secondary">
            <Plus className="h-4 w-4" strokeWidth={1.5} />
          </IconButton>
          <Tooltip content="Trigger toast notification">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => notify({ title: 'Saved', description: 'Preferences updated.', variant: 'success' })}
            >
              Show Toast
            </Button>
          </Tooltip>
        </div>
      </Card>

      {/* Form Controls */}
      <Card className="space-y-6">
        <h2 className="text-lg font-semibold text-text">Form Controls</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Input
            label="Display name"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. Aisha Khan"
            helperText="Visible on your public profile"
          />
          <Input
            label="Email with error"
            defaultValue="invalid-email"
            error="Enter a valid university email address"
          />
          <Textarea label="Bio" placeholder="Tell peers what you enjoy teaching..." />
          <div className="space-y-4">
            <Select
              label="Preferred format"
              value={selectVal}
              onValueChange={setSelectVal}
              options={[
                { value: 'video', label: 'Video call' },
                { value: 'in_person', label: 'In person on campus' },
                { value: 'chat', label: 'Async chat' },
              ]}
            />
            <Combobox
              label="Primary skill (Combobox)"
              value={comboVal}
              onChange={setComboVal}
              options={SKILL_SUGGESTIONS.map((s) => ({ value: s.id, label: s.label }))}
            />
          </div>
          <TagInput
            label="Skills you teach"
            tags={tags}
            suggestions={SKILL_SUGGESTIONS}
            onAdd={(t) => setTags((prev) => [...prev, t])}
            onRemove={(id) => setTags((prev) => prev.filter((t) => t.id !== id))}
          />
          <DateTimePicker
            label="Session start"
            date={date}
            time={time}
            onDateChange={setDate}
            onTimeChange={setTime}
          />
        </div>

        <div className="grid gap-6 border-t border-border pt-4 md:grid-cols-3">
          <Checkbox
            label="I am 18+ or institution-verified"
            checked={checked}
            onCheckedChange={setChecked}
          />
          <Switch
            label="Discoverable profile"
            description="Allow peers to find you in search"
            checked={switched}
            onCheckedChange={setSwitched}
          />
          <Slider
            label="Proficiency level"
            value={sliderVal}
            onValueChange={setSliderVal}
            valueLabel={`Level ${sliderVal} / 5`}
          />
        </div>

        <RadioGroup
          label="Session type"
          value={radioVal}
          onValueChange={setRadioVal}
          options={[
            { value: 'one_to_one', label: '1-on-1 Exchange', description: 'Direct mutual session' },
            { value: 'group', label: 'Group Workshop', description: 'Up to 10 participants' },
          ]}
        />
      </Card>

      {/* Data Display */}
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Active Peers"
          value={128}
          helper="Example stat card"
          icon={<Users className="h-5 w-5" strokeWidth={1.5} />}
        />
        <Card className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Avatar name="Aisha Khan" size="lg" presence="online" />
            <div>
              <p className="font-semibold text-text">Aisha Khan</p>
              <div className="mt-1 flex flex-wrap gap-1">
                <Badge variant="primary">Verified Student</Badge>
                <Badge variant="accent">Swap Ready</Badge>
              </div>
            </div>
          </div>
          <MatchRing score={92} />
        </Card>
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <RatingStars rating={rating} interactive onChange={setRating} showValue />
            <Chip selected={chipSelected} onClick={() => setChipSelected((s) => !s)}>
              Python
            </Chip>
          </div>
          <ProgressBar value={75} label="Profile completion" />
          <Stepper
            currentIndex={1}
            steps={[
              { id: '1', label: 'Basics' },
              { id: '2', label: 'Skills' },
              { id: '3', label: 'Schedule' },
            ]}
          />
        </Card>
      </div>

      {/* Overlays & Navigation */}
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-text">Overlays, Tabs &amp; Menus</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setDialogOpen(true)}>
            Open Dialog
          </Button>
          <Button variant="secondary" onClick={() => setSheetOpen(true)}>
            Open Sheet
          </Button>
          <Button variant="secondary" onClick={() => setPaletteOpen(true)}>
            Open Command Palette
          </Button>
          <Popover trigger={<Button variant="secondary">Open Popover</Button>}>
            <p className="font-medium text-text">Match Breakdown</p>
            <p className="mt-1 text-xs text-muted">40 pts reciprocal skill fit + 17 pts overlap.</p>
          </Popover>
          <Dropdown
            trigger={<Button variant="secondary">Open Dropdown</Button>}
            items={[
              { label: 'View profile', onSelect: () => notify({ title: 'Profile clicked' }) },
              { label: 'Block user', danger: true, onSelect: () => notify({ title: 'Block clicked', variant: 'danger' }) },
            ]}
          />
        </div>

        <Tabs
          items={[
            {
              value: 'table',
              label: 'DataTable & Pagination',
              content: (
                <div className="space-y-4">
                  <DataTable
                    caption="Sample skills"
                    data={[
                      { id: '1', name: 'Python', category: 'Programming', learners: 42 },
                      { id: '2', name: 'UI/UX Design', category: 'Design', learners: 35 },
                    ]}
                    keyExtractor={(r) => r.id}
                    columns={[
                      { key: 'name', header: 'Skill', sortable: true, sortValue: (r) => r.name, render: (r) => r.name },
                      { key: 'category', header: 'Category', render: (r) => r.category },
                      { key: 'learners', header: 'Learners', align: 'right', sortable: true, sortValue: (r) => r.learners, render: (r) => r.learners },
                    ]}
                  />
                  <Pagination page={page} totalPages={3} onPageChange={setPage} />
                </div>
              ),
            },
            {
              value: 'calendar',
              label: 'WeekCalendar',
              content: (
                <WeekCalendar
                  events={[
                    { id: 'e1', weekday: 1, timeLabel: '18:00', title: 'Python ↔ UI/UX', status: 'confirmed' },
                    { id: 'e2', weekday: 3, timeLabel: '15:30', title: 'SQL Basics', status: 'requested' },
                  ]}
                />
              ),
            },
            {
              value: 'states',
              label: 'Feedback States',
              content: (
                <div className="grid gap-4 md:grid-cols-2">
                  <EmptyState
                    title="No sessions scheduled"
                    description="Connect with a match to schedule your first exchange."
                    actionLabel="Browse matches"
                    onAction={() => notify({ title: 'Navigating to matches' })}
                    icon={<Calendar className="h-5 w-5" strokeWidth={1.5} />}
                  />
                  <ErrorState
                    message="Unable to load recommendations right now."
                    onRetry={() => notify({ title: 'Retrying...' })}
                  />
                  <div className="space-y-2 md:col-span-2">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                  <div className="md:col-span-2">
                    <InfiniteList
                      items={[{ id: '1', text: 'InfiniteList item 1' }]}
                      keyExtractor={(i) => i.id}
                      renderItem={(i) => (
                        <div className="rounded-control border border-border p-3 text-sm">{i.text}</div>
                      )}
                      hasMore={false}
                      onLoadMore={() => undefined}
                    />
                  </div>
                </div>
              ),
            },
          ]}
        />
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Schedule Session"
        description="Confirm your exchange time in your local time zone."
      >
        <p className="text-sm text-muted">Dialog content renders accessibly with Radix FocusScope.</p>
      </Dialog>

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Filter Matches"
        description="Narrow down peers by skill, format, and availability."
      >
        <p className="text-sm text-muted">Mobile-friendly sheet drawer.</p>
      </Sheet>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        items={[
          { id: 'home', label: 'Landing Page', category: 'Page', onSelect: () => undefined },
          { id: 'py', label: 'Python', category: 'Skill', onSelect: () => undefined },
        ]}
      />
    </div>
  );
}
