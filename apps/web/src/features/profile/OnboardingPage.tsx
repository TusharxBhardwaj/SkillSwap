import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  Card,
  Checkbox,
  Input,
  Select,
  Stepper,
  Textarea,
  useToast,
} from '../../design-system';
import { apiFetch } from '../../lib/api';

const STEPS = [
  { id: 'basics', label: 'Basics' },
  { id: 'availability', label: 'Availability' },
  { id: 'preferences', label: 'Preferences' },
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const [step, setStep] = React.useState(0);
  const [saving, setSaving] = React.useState(false);

  const [displayName, setDisplayName] = React.useState('');
  const [department, setDepartment] = React.useState('');
  const [academicYear, setAcademicYear] = React.useState('');
  const [bio, setBio] = React.useState('');

  const [weekday, setWeekday] = React.useState('1');
  const [startHour, setStartHour] = React.useState('18');
  const [endHour, setEndHour] = React.useState('20');

  const [video, setVideo] = React.useState(true);
  const [inPerson, setInPerson] = React.useState(false);
  const [isDiscoverable, setIsDiscoverable] = React.useState(true);

  const saveStep = async () => {
    setSaving(true);
    try {
      if (step === 0) {
        await apiFetch('/api/v1/me/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            ...(displayName ? { displayName } : {}),
            department: department || null,
            academicYear: academicYear || null,
            bio,
          }),
        });
        setStep(1);
      } else if (step === 1) {
        await apiFetch('/api/v1/me/availability', {
          method: 'PUT',
          body: JSON.stringify({
            slots: [
              {
                weekday: Number(weekday),
                startMinute: Number(startHour) * 60,
                endMinute: Number(endHour) * 60,
              },
            ],
          }),
        });
        setStep(2);
      } else {
        const preferredFormats = [
          ...(video ? ['video'] : []),
          ...(inPerson ? ['in_person'] : []),
        ];
        await apiFetch('/api/v1/me/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            preferredFormats,
            isDiscoverable,
          }),
        });
        notify({ title: 'Onboarding complete', variant: 'success' });
        navigate('/app/profile');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Complete your profile</h1>
        <p className="mt-1 text-sm text-muted">
          Progress is saved at each step. Skill selection will be added in Phase 5.
        </p>
      </div>

      <Stepper steps={STEPS} currentIndex={step} />

      <Card className="space-y-4">
        {step === 0 && (
          <>
            <Input
              label="Display name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Computer Science"
              />
              <Input
                label="Academic year"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="3rd Year"
              />
            </div>
            <Textarea
              label="Short bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share what you enjoy teaching and learning..."
            />
          </>
        )}

        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Select
              label="Day of week"
              value={weekday}
              onValueChange={setWeekday}
              options={[
                { value: '1', label: 'Monday' },
                { value: '2', label: 'Tuesday' },
                { value: '3', label: 'Wednesday' },
                { value: '4', label: 'Thursday' },
                { value: '5', label: 'Friday' },
                { value: '6', label: 'Saturday' },
                { value: '0', label: 'Sunday' },
              ]}
            />
            <Input
              label="Start hour (0-23)"
              type="number"
              min={0}
              max={22}
              value={startHour}
              onChange={(e) => setStartHour(e.target.value)}
            />
            <Input
              label="End hour (1-24)"
              type="number"
              min={1}
              max={24}
              value={endHour}
              onChange={(e) => setEndHour(e.target.value)}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <Checkbox label="Video sessions" checked={video} onCheckedChange={setVideo} />
            <Checkbox label="In-person campus sessions" checked={inPerson} onCheckedChange={setInPerson} />
            <Checkbox
              label="Allow peers to discover my profile"
              checked={isDiscoverable}
              onCheckedChange={setIsDiscoverable}
            />
          </div>
        )}

        <div className="flex justify-between pt-2">
          <Button
            variant="secondary"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            Back
          </Button>
          <Button onClick={saveStep} loading={saving}>
            {step === 2 ? 'Finish' : 'Save & Continue'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
