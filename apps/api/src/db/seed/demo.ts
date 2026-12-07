import type { Pool } from 'pg';

const CATEGORIES: Array<{ name: string; slug: string; skills: string[] }> = [
  {
    name: 'Programming & Software',
    slug: 'programming-software',
    skills: [
      'Python', 'TypeScript', 'JavaScript', 'Java', 'C++', 'Go', 'Rust',
      'React', 'Node.js', 'SQL', 'PostgreSQL', 'Git & GitHub', 'Docker',
    ],
  },
  {
    name: 'Data Science & AI',
    slug: 'data-science-ai',
    skills: [
      'Pandas', 'NumPy', 'Data Visualization', 'Statistics', 'R Programming',
      'Linear Algebra', 'Tableau', 'Power BI', 'Excel Modeling', 'Probability',
    ],
  },
  {
    name: 'Design & Creative',
    slug: 'design-creative',
    skills: [
      'UI/UX Design', 'Figma', 'Graphic Design', 'Adobe Illustrator',
      'Video Editing', 'Photography', 'Motion Graphics', 'Design Systems', 'Wireframing', '3D Modeling',
    ],
  },
  {
    name: 'Languages',
    slug: 'languages',
    skills: [
      'Spanish', 'French', 'German', 'Japanese', 'Mandarin',
      'Korean', 'Hindi', 'Academic English', 'IELTS Prep', 'Technical Writing',
    ],
  },
  {
    name: 'Mathematics & Science',
    slug: 'mathematics-science',
    skills: [
      'Calculus', 'Discrete Mathematics', 'Physics Mechanics', 'Organic Chemistry',
      'Linear Optimization', 'Differential Equations', 'Biology', 'Matlab', 'LaTeX', 'Econometrics',
    ],
  },
  {
    name: 'Business & Career',
    slug: 'business-career',
    skills: [
      'Public Speaking', 'Resume Review', 'Product Management', 'Financial Accounting',
      'Digital Marketing', 'SEO', 'Pitch Deck Design', 'Case Study Prep', 'Project Management', 'Leadership',
    ],
  },
  {
    name: 'Music & Arts',
    slug: 'music-arts',
    skills: [
      'Acoustic Guitar', 'Piano', 'Music Theory', 'Audio Production',
      'Digital Illustration', 'Sketching', 'Calligraphy', 'Creative Writing', 'Storytelling', 'Theater Acting',
    ],
  },
  {
    name: 'Productivity & Tools',
    slug: 'productivity-tools',
    skills: [
      'Notion', 'Obsidian', 'Linux CLI', 'Vim', 'Time Management',
      'Study Techniques', 'Presentation Skills', 'Spreadsheet Automation', 'Research Methods', 'Academic Citations',
    ],
  },
];

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export async function seedDemoData(pool: Pool): Promise<{
  institutions: number;
  skills: number;
  students: number;
}> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const instData = [
      { name: 'National Institute of Technology', domains: ['nit.edu', 'student.nit.edu'], country: 'IN' },
      { name: 'State Engineering University', domains: ['seu.edu'], country: 'US' },
      { name: 'Metropolitan Design College', domains: ['mdc.ac.uk'], country: 'UK' },
    ];

    const instIds: string[] = [];
    for (const inst of instData) {
      const existing = await client.query<{ id: string }>(
        'SELECT id FROM institutions WHERE name = $1 LIMIT 1',
        [inst.name],
      );
      if (existing.rows[0]) {
        instIds.push(existing.rows[0].id);
      } else {
        const ins = await client.query<{ id: string }>(
          'INSERT INTO institutions (name, email_domains, country) VALUES ($1, $2, $3) RETURNING id',
          [inst.name, inst.domains, inst.country],
        );
        instIds.push(ins.rows[0]!.id);
      }
    }

    const skillIds: string[] = [];
    for (const cat of CATEGORIES) {
      const catRes = await client.query<{ id: string }>(
        `INSERT INTO skill_categories (name, slug)
         VALUES ($1, $2)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [cat.name, cat.slug],
      );
      const categoryId = catRes.rows[0]!.id;

      for (const skillName of cat.skills) {
        const sSlug = slugify(skillName);
        const sRes = await client.query<{ id: string }>(
          `INSERT INTO skills (category_id, name, slug, aliases, status)
           VALUES ($1, $2, $3, $4, 'active')
           ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
           RETURNING id`,
          [categoryId, skillName, sSlug, [skillName.toLowerCase()]],
        );
        skillIds.push(sRes.rows[0]!.id);
      }
    }

    const timezones = ['Asia/Kolkata', 'America/New_York', 'Europe/London'];
    const formats = [['video', 'chat'], ['video', 'in_person'], ['video']];
    const departments = ['Computer Science', 'Interaction Design', 'Data Science', 'Business'];

    for (let i = 1; i <= 30; i += 1) {
      const email = `demo.student.${String(i).padStart(2, '0')}@demo.skillswap.edu`;
      const instId = instIds[(i - 1) % instIds.length]!;
      const tz = timezones[(i - 1) % timezones.length]!;

      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, role, status, email_verified_at, institution_id, timezone, is_demo)
         VALUES ($1, 'student', 'active', NOW(), $2, $3, true)
         ON CONFLICT (email) DO UPDATE SET timezone = EXCLUDED.timezone
         RETURNING id`,
        [email, instId, tz],
      );
      const userId = userRes.rows[0]!.id;

      await client.query(
        `INSERT INTO profiles (user_id, display_name, department, academic_year, bio, preferred_formats, languages, profile_completion, is_discoverable)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 85, true)
         ON CONFLICT (user_id) DO NOTHING`,
        [
          userId,
          `Demo Student ${String(i).padStart(2, '0')}`,
          departments[(i - 1) % departments.length]!,
          `${((i - 1) % 4) + 1}th Year`,
          `[DEMO ACCOUNT] Peer learner exploring reciprocal exchanges in ${departments[(i - 1) % departments.length]!}.`,
          formats[(i - 1) % formats.length]!,
          ['English'],
        ],
      );

      const teachIdx = (i * 3) % skillIds.length;
      const learnIdx = (i * 3 + 17) % skillIds.length;

      await client.query(
        `INSERT INTO user_skills (user_id, skill_id, kind, proficiency)
         VALUES ($1, $2, 'teach', $3), ($1, $4, 'learn', $5)
         ON CONFLICT (user_id, skill_id, kind) DO NOTHING`,
        [userId, skillIds[teachIdx]!, ((i % 3) + 3), skillIds[learnIdx]!, ((i % 3) + 1)],
      );

      await client.query(
        `INSERT INTO availability_slots (user_id, weekday, start_minute, end_minute)
         SELECT $1, $2, 1080, 1200
         WHERE NOT EXISTS (SELECT 1 FROM availability_slots WHERE user_id = $1)`,
        [userId, i % 7],
      );
    }

    await client.query('COMMIT');
    return {
      institutions: instIds.length,
      skills: skillIds.length,
      students: 30,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
