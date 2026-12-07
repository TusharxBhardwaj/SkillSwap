import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Slider, TagInput, useToast, type TagOption } from '../../design-system';
import { apiFetch } from '../../lib/api';

interface TaxonomySkill {
  id: string;
  name: string;
  category_name: string;
}

interface UserSkill {
  skill_id: string;
  skill_name: string;
  kind: 'teach' | 'learn';
  proficiency: number;
}

export function SkillsEditor() {
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const { data: taxonomy } = useQuery({
    queryKey: ['skills-taxonomy'],
    queryFn: () => apiFetch<{ skills: TaxonomySkill[] }>('/api/v1/skills'),
  });

  const { data: mySkillsData } = useQuery({
    queryKey: ['me-skills'],
    queryFn: () => apiFetch<{ skills: UserSkill[] }>('/api/v1/me/skills'),
  });

  const [teachItems, setTeachItems] = React.useState<Array<{ id: string; label: string; proficiency: number }>>([]);
  const [learnItems, setLearnItems] = React.useState<Array<{ id: string; label: string; proficiency: number }>>([]);

  React.useEffect(() => {
    if (!mySkillsData) return;
    setTeachItems(
      mySkillsData.skills
        .filter((s) => s.kind === 'teach')
        .map((s) => ({ id: s.skill_id, label: s.skill_name, proficiency: s.proficiency })),
    );
    setLearnItems(
      mySkillsData.skills
        .filter((s) => s.kind === 'learn')
        .map((s) => ({ id: s.skill_id, label: s.skill_name, proficiency: s.proficiency })),
    );
  }, [mySkillsData]);

  const suggestions: TagOption[] = (taxonomy?.skills ?? []).map((s) => ({
    id: s.id,
    label: s.name,
  }));

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/me/skills', {
        method: 'PUT',
        body: JSON.stringify({
          skills: [
            ...teachItems.map((s) => ({ skillId: s.id, kind: 'teach', proficiency: s.proficiency })),
            ...learnItems.map((s) => ({ skillId: s.id, kind: 'learn', proficiency: s.proficiency })),
          ],
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me-skills'] });
      queryClient.invalidateQueries({ queryKey: ['me-profile'] });
      notify({ title: 'Skills saved', variant: 'success' });
    },
  });

  return (
    <Card className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-text">Skills I Teach &amp; Learn</h2>
        <p className="text-xs text-muted">Pick up to 15 canonical skills per side and rate your level (1–5).</p>
      </div>

      <div className="space-y-4">
        <TagInput
          label="Skills I can teach"
          tags={teachItems.map((t) => ({ id: t.id, label: t.label }))}
          suggestions={suggestions}
          onAdd={(t) => setTeachItems((prev) => [...prev, { ...t, proficiency: 4 }])}
          onRemove={(id) => setTeachItems((prev) => prev.filter((t) => t.id !== id))}
        />
        {teachItems.map((item) => (
          <Slider
            key={`teach-${item.id}`}
            label={`${item.label} (teach ability)`}
            value={item.proficiency}
            onValueChange={(val) =>
              setTeachItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, proficiency: val } : x)))
            }
            valueLabel={`Level ${item.proficiency}/5`}
          />
        ))}
      </div>

      <div className="space-y-4 border-t border-border pt-4">
        <TagInput
          label="Skills I want to learn"
          tags={learnItems.map((t) => ({ id: t.id, label: t.label }))}
          suggestions={suggestions}
          onAdd={(t) => setLearnItems((prev) => [...prev, { ...t, proficiency: 2 }])}
          onRemove={(id) => setLearnItems((prev) => prev.filter((t) => t.id !== id))}
        />
        {learnItems.map((item) => (
          <Slider
            key={`learn-${item.id}`}
            label={`${item.label} (target level)`}
            value={item.proficiency}
            onValueChange={(val) =>
              setLearnItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, proficiency: val } : x)))
            }
            valueLabel={`Level ${item.proficiency}/5`}
          />
        ))}
      </div>

      <Button onClick={() => saveMutation.mutate()} loading={saveMutation.isPending}>
        Save skills
      </Button>
    </Card>
  );
}
