import type { ReactNode } from 'react';
import {
  Apple,
  BookOpen,
  CalendarDays,
  CalendarRange,
  Camera,
  CircleCheck,
  ClipboardList,
  Coffee,
  Cookie,
  Droplet,
  FileText,
  HeartPulse,
  House,
  Moon,
  NotebookPen,
  PlayCircle,
  Salad,
  Scale,
  Settings,
  Users,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { mealMoment, tones, type MealMoment, type Tone } from '@/lib/tones';

export const areas = {
  '/': { icon: House, tone: 'green' },
  '/agenda': { icon: CalendarDays, tone: 'blue' },
  '/clinica': { icon: Users, tone: 'lilac' },
  '/dietas': { icon: Utensils, tone: 'amber' },
  '/alimentos': { icon: BookOpen, tone: 'green' },
  '/planejamento': { icon: CalendarRange, tone: 'aqua' },
  '/apoio': { icon: ClipboardList, tone: 'berry' },
  '/documentos': { icon: FileText, tone: 'blue' },
  '/config': { icon: Settings, tone: 'neutral' },
  '/demo': { icon: PlayCircle, tone: 'neutral' },
} satisfies Record<string, { icon: LucideIcon; tone: Tone }>;
export type Area = keyof typeof areas;

export function ToneIcon({
  icon: Icon,
  tone,
  size = 'md',
  solid = false,
  className,
}: {
  icon: LucideIcon;
  tone: Tone;
  size?: 'sm' | 'md' | 'lg';
  /** Cor cheia, para o destaque principal da área. */
  solid?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-grid shrink-0 place-items-center',
        { sm: 'size-7 rounded-lg', md: 'size-9 rounded-xl', lg: 'size-11 rounded-xl' }[size],
        tones[tone],
        solid && tone !== 'neutral' && 'nw-solid',
        className,
      )}
    >
      <Icon size={{ sm: 15, md: 18, lg: 22 }[size]} />
    </span>
  );
}

export function PageTitle({ area, children }: { area: Area; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <ToneIcon {...areas[area]} size="lg" solid />
      <h1 className="nw-page-title min-w-0">{children}</h1>
    </div>
  );
}

const moments: Record<MealMoment, { icon: LucideIcon; tone: Tone }> = {
  breakfast: { icon: Coffee, tone: 'amber' },
  snack: { icon: Apple, tone: 'berry' },
  lunch: { icon: Salad, tone: 'green' },
  afternoon: { icon: Cookie, tone: 'aqua' },
  dinner: { icon: Moon, tone: 'lilac' },
  unknown: { icon: Utensils, tone: 'neutral' },
};
export const MealIcon = ({ time, size }: { time: string; size?: 'sm' | 'md' }) => (
  <ToneIcon {...moments[mealMoment(time)]} size={size} solid />
);

const records: Record<string, { icon: LucideIcon; tone: Tone }> = {
  water: { icon: Droplet, tone: 'blue' },
  weight: { icon: Scale, tone: 'lilac' },
  adherence: { icon: CircleCheck, tone: 'green' },
  meal: { icon: Utensils, tone: 'amber' },
  symptom: { icon: HeartPulse, tone: 'berry' },
  photo: { icon: Camera, tone: 'aqua' },
};
export const JournalIcon = ({ kind }: { kind: string }) => (
  <ToneIcon {...(records[kind] ?? { icon: NotebookPen, tone: 'neutral' })} size="sm" />
);
